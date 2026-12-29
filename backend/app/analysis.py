"""Scope intelligence: build requirements, find gaps and conflicts, rank questions."""

from __future__ import annotations

import hashlib
import re

from . import rules, verifier
from .llm import AIResult
from .schemas import (FIELD_LABELS, Analysis, Dimension, Evidence, Issue, Question,
                      Readiness, Requirement, TraceRow)

REQUIRED = ["deliverable", "feature", "page_count", "content_ownership",
            "constraint", "deadline", "acceptance", "hosting"]
CRITICAL = {"deliverable", "page_count", "deadline", "acceptance"}

MISSING_QUESTIONS = {
    "deliverable": "What exactly should be handed over at the end?",
    "feature": "Which features must it have? Please list them.",
    "page_count": "How many pages, screens or items are included?",
    "content_ownership": "Who supplies the text, images and other material?",
    "constraint": "Are there limits or dependencies (technology, budget, brand rules, devices, approvals)?",
    "deadline": "What date or milestone must delivery meet?",
    "acceptance": "What must be true for you to accept the work as done?",
    "hosting": "Who provides and pays for hosting and the domain name?",
}

# Impact of leaving a field open, on a 1-3 scale: (cost, timing, complexity).
IMPACT = {
    "deliverable": (3, 3, 3), "feature": (3, 2, 3), "page_count": (3, 2, 2),
    "content_ownership": (2, 3, 1), "design": (2, 2, 1), "constraint": (2, 2, 2),
    "dependency": (1, 3, 2), "deadline": (2, 3, 1), "acceptance": (2, 2, 2),
    "hosting": (1, 1, 1), "responsibility": (2, 1, 1), "budget": (3, 1, 1),
    "quality": (1, 1, 2), "other": (1, 1, 1),
}
WEIGHTS = (3, 2, 1)  # cost, timing, complexity. Fixed in code so ranking is transparent.


def _id(*parts: object) -> str:
    return hashlib.sha1("|".join(map(str, parts)).encode("utf-8")).hexdigest()[:12]


def _key(requirement: str) -> str:
    return " ".join(re.findall(r"\w+", requirement.lower()))


def _strictest(a: str, b: str) -> str:
    return "unclear" if "unclear" in (a, b) else "confirmed"


def _overlaps(a: Evidence, b: Evidence) -> bool:
    return a.start < b.end and b.start < a.end


def _evaluate(text: str, field: str, requirement: str, evidence: Evidence, excluded: bool) -> tuple[str, str, bool]:
    """Status, explanation and excluded flag, derived only from the request itself."""
    excluded = excluded or verifier.is_negated(text, evidence.start)
    clause = verifier.clause_of(text, evidence.start, evidence.end)
    status, why = verifier.classify(field, requirement, evidence.text, clause, excluded)
    return status, why, excluded


def _from_rules(text: str) -> tuple[list[Requirement], list[Issue]]:
    items: dict[tuple, Requirement] = {}
    sentences: dict[tuple, set[str]] = {}
    for cand in rules.extract(text):
        evidence = Evidence(text=text[cand.start : cand.end], start=cand.start, end=cand.end)
        status, why, excluded = _evaluate(text, cand.field, cand.requirement, evidence, cand.excluded)
        requirement = f"Excluded: {cand.requirement}" if excluded else cand.requirement
        key = (cand.field, _key(cand.requirement), excluded)
        sentences.setdefault(key, set()).add(verifier.sentence_of(text, cand.start, cand.end).lower())
        if key in items:
            existing = items[key]
            # A later firm statement settles an earlier tentative one, and the reverse is not true.
            if existing.status == "unclear" and status == "confirmed":
                existing.status, existing.evidence, existing.explanation = status, evidence, why
            continue
        items[key] = Requirement(id=_id(cand.field, key[1], excluded), field=cand.field,
                                 requirement=requirement[:300], status=status, evidence=evidence,
                                 explanation=why, excluded=excluded)

    values = list(items.values())
    # "app" adds nothing when "mobile app" or "web app" is already listed.
    names = {_key(i.requirement) for i in values if i.field == "deliverable"}
    if names & {"mobile app", "android app", "ios app", "web app"}:
        values = [i for i in values if not (i.field == "deliverable" and _key(i.requirement) == "app")]

    issues = [
        Issue(id=_id("duplicate", key), type="duplicate", item_ids=[items[key].id],
              message=f"\"{items[key].requirement}\" appears more than once. It is listed once; check both mentions mean the same thing.")
        for key, found in sentences.items()
        if key[0] == "feature" and len(found) > 1 and key in items
    ]
    return values, issues


def _merge_ai(text: str, items: list[Requirement], ai: AIResult) -> list[Issue]:
    """Pass every model suggestion through the evidence gate, then merge it."""
    issues: list[Issue] = []

    def unsupported(claim: str, reason: str, quote: str = "") -> None:
        issues.append(Issue(id=_id("unsupported", claim), type="unsupported", source="ai",
                            message=f"Unsupported AI suggestion \"{claim[:200]}\": {reason} It was not added as a requirement.",
                            quotes=[quote[:300]] if quote else []))

    for cand in ai.candidates:
        field = cand.field if cand.field in FIELD_LABELS else "other"
        evidence = verifier.locate_quote(text, cand.source_quote)
        if evidence is None:
            unsupported(cand.requirement, "its quotation does not occur in the request.", cand.source_quote)
            continue
        extra = verifier.unsupported_numbers(cand.requirement, evidence.text)
        if extra:
            unsupported(cand.requirement, f"the quotation does not contain the number(s) {', '.join(sorted(extra))}.", evidence.text)
            continue

        status, why, excluded = _evaluate(text, field, cand.requirement, evidence, False)
        if not verifier.shares_meaning(cand.requirement, evidence.text):
            status, why = "unclear", "The quotation is real but does not clearly say this. Please check it."
        elif cand.clarity == "unclear" and status == "confirmed" and not excluded:
            status, why = "unclear", cand.explanation or "The AI found this open to interpretation."
        requirement = cand.requirement
        if excluded and not re.match(r"(?i)\s*(no|not|exclud|without)\b", requirement):
            requirement = f"Excluded: {requirement}"

        match = next((i for i in items if i.field == field and i.evidence and (
            _key(i.requirement) == _key(requirement) or (
                _overlaps(i.evidence, evidence) and verifier.shares_meaning(i.requirement, cand.requirement)))), None)
        if match:
            if match.status == "confirmed" and status == "unclear":
                match.status, match.explanation = status, why
            match.question = match.question or cand.question
            match.source = "ai"
            continue
        items.append(Requirement(
            id=_id(field, _key(requirement), evidence.start), field=field, requirement=requirement[:300],
            status=status, evidence=evidence, excluded=excluded, source="ai",
            explanation=(why if status == "confirmed" or not cand.explanation else f"{why} {cand.explanation}")[:600],
            question=cand.question))

    for conflict in ai.conflicts:
        a, b = verifier.locate_quote(text, conflict.quote_a), verifier.locate_quote(text, conflict.quote_b)
        if a and b and (a.start, a.end) != (b.start, b.end):
            issues.append(Issue(id=_id("conflict", a.start, b.start), type="conflict", source="ai",
                                message=(conflict.explanation or "These two statements may contradict each other.")[:800],
                                quotes=[a.text, b.text]))
        else:
            unsupported(conflict.explanation or "a contradiction", "both statements could not be found in the request.")
    return issues


def _add_missing(items: list[Requirement]) -> list[Requirement]:
    """A required decision is Missing only when no active requirement covers it."""
    active = [i for i in items if i.decision.state != "removed" and i.status != "missing"]
    present = {i.field for i in active}
    if "dependency" in present or "budget" in present:
        present.add("constraint")
    if any(i.field == "page_count" and i.requirement.startswith("Named pages") for i in active):
        present.add("feature")

    digital = re.compile(r"web|site|app|portal|software|platform|store|shop|dashboard|system|landing", re.IGNORECASE)
    deliverables = [i for i in active if i.field == "deliverable" and not i.excluded]
    needs_hosting = not deliverables or any(digital.search(i.requirement) for i in deliverables)

    wanted = [f for f in REQUIRED if f not in present and (needs_hosting or f not in ("hosting", "feature"))]
    old = {i.field: i for i in items if i.status == "missing"}
    result = [i for i in items if i.status != "missing"]
    for field in wanted:
        result.append(old.get(field) or Requirement(
            id=f"missing-{field}", field=field, status="missing", source="system",
            requirement=f"{FIELD_LABELS[field]}: not provided",
            explanation="The request does not specify this.", question=MISSING_QUESTIONS[field]))
    order = {name: n for n, name in enumerate(FIELD_LABELS)}
    return sorted(result, key=lambda i: (order[i.field], i.evidence.start if i.evidence else 10**9))


def _conflicts(text: str, items: list[Requirement]) -> list[Issue]:
    active = [i for i in items if i.evidence and i.decision.state != "removed"]
    issues: list[Issue] = []

    def flag(a: Requirement, b: Requirement, message: str) -> None:
        issues.append(Issue(id=_id("conflict", a.id, b.id), type="conflict", message=message,
                            quotes=[verifier.sentence_of(text, a.evidence.start, a.evidence.end)[:300],
                                    verifier.sentence_of(text, b.evidence.start, b.evidence.end)[:300]],
                            item_ids=[a.id, b.id]))

    def pairs(group: list[Requirement]):
        for n, a in enumerate(group):
            for b in group[n + 1 :]:
                yield a, b

    counts: dict[str, list] = {}
    for item in (i for i in active if i.field == "page_count" and not i.excluded):
        unit = re.search(r"(page|screen|section|feature|product|design|concept|slide)s?\b", item.evidence.text, re.IGNORECASE)
        numbers = verifier._numbers(item.evidence.text)
        if unit and len(numbers) == 1:
            counts.setdefault(unit.group(1).lower(), []).append((next(iter(numbers)), item))
    for unit, found in counts.items():
        first_number, first = found[0]
        for number, other in found[1:]:
            if number != first_number:
                flag(first, other, f"Two different {unit} counts: {first_number} and {number}. Which one is right?")

    dated = [i for i in active if i.field == "deadline" and verifier.CONCRETE_DATE.search(i.evidence.text)]
    for a, b in pairs(dated):
        da = verifier.CONCRETE_DATE.search(a.evidence.text).group().lower()
        db = verifier.CONCRETE_DATE.search(b.evidence.text).group().lower()
        if da != db:
            flag(a, b, f"Two different delivery dates or durations: \"{da}\" and \"{db}\". Confirm which binds delivery.")

    for field in ("feature", "deliverable"):
        for a, b in pairs([i for i in active if i.field == field]):
            strip = lambda s: _key(s.removeprefix("Excluded: "))
            if a.excluded != b.excluded and strip(a.requirement) == strip(b.requirement):
                flag(a, b, f"\"{strip(a.requirement)}\" is both requested and ruled out.")

    wanted = [i for i in active if not i.excluded]
    static = re.search(r"\bstatic (?:web)?site\b", text, re.IGNORECASE)
    dynamic = [i for i in wanted if i.requirement in ("User login and accounts", "Online payments", "Shopping cart", "Admin panel")]
    if static and dynamic:
        evidence = Evidence(text=static.group(), start=static.start(), end=static.end())
        flag(Requirement(id="static", field="constraint", requirement="Static site", status="confirmed", evidence=evidence),
             dynamic[0], f"A static site is requested, but \"{dynamic[0].requirement}\" normally needs a backend.")

    single = [i for i in wanted if i.field == "page_count" and verifier._numbers(i.evidence.text) == {"1"}]
    named = [i for i in wanted if i.field == "page_count" and i.requirement.startswith("Named pages")]
    if single and named:
        flag(single[0], named[0], "A single page is requested, but several pages are named.")

    owners = [i for i in wanted if i.field == "content_ownership"]
    theirs = [i for i in owners if re.search(r"\b(you|your)\b", i.evidence.text, re.IGNORECASE)]
    ours = [i for i in owners if re.search(r"\b(we|i|our|client)\b", i.evidence.text, re.IGNORECASE)]
    kinds = {"text": r"content|text|copy|descriptions|details", "images": r"content|images|photo|pictures|material",
             "video": r"content|video|material", "logo": r"logo"}
    for kind, pattern in kinds.items():
        mine = next((i for i in ours if re.search(pattern, i.evidence.text, re.IGNORECASE)), None)
        yours = next((i for i in theirs if re.search(pattern, i.evidence.text, re.IGNORECASE)), None)
        if mine and yours and mine.id != yours.id:
            flag(mine, yours, f"Both sides are described as supplying the {kind}. Confirm who supplies it.")
            break
    return issues


def _warnings(items: list[Requirement]) -> list[Issue]:
    """Feasibility and dependency notes. They are guidance, never requirements."""
    wanted = {i.requirement for i in items if i.status != "missing" and not i.excluded and i.decision.state != "removed"}
    active = [i for i in items if i.status != "missing" and not i.excluded and i.decision.state != "removed"]
    notes = []
    if "Online payments" in wanted:
        notes.append("Payments usually need a gateway account, business verification and test time.")
    if "User login and accounts" in wanted:
        notes.append("Accounts add personal data: agree password reset, privacy and data storage.")
    if any(re.search(r"mobile app|android app|ios app", i.requirement, re.IGNORECASE) for i in active):
        notes.append("App store accounts and review time can affect the delivery date.")
    for item in active:
        if item.field != "deadline" or not item.evidence:
            continue
        match = re.search(rf"({verifier.NUM})[\s-]+(?:working\s+|business\s+)?(day|week|hour)", item.evidence.text, re.IGNORECASE)
        if match:
            amount = int(verifier.NUMBER_WORDS.get(match.group(1).lower(), match.group(1)))
            days = amount * {"hour": 0, "day": 1, "week": 7}[match.group(2).lower()]
            if days <= 7 and sum(i.field == "feature" for i in active) >= 3:
                notes.append("Several features are requested within a week or less. Check that this is feasible.")
    return [Issue(id=_id("warning", note), type="warning", message=note) for note in dict.fromkeys(notes)]


def _questions(items: list[Requirement], issues: list[Issue]) -> list[Question]:
    ranked: list[Question] = []
    for item in items:
        if item.decision.state in ("agreed", "removed") or item.status == "confirmed":
            continue
        cost, timing, complexity = IMPACT[item.field]
        score = WEIGHTS[0] * cost + WEIGHTS[1] * timing + WEIGHTS[2] * complexity
        question = item.question
        if not question and item.evidence:
            vague = verifier.vague_terms_in(f"{item.requirement} {item.evidence.text if item.field == 'deadline' else ''}")
            question = (verifier.VAGUE_TERMS[vague[0]][2] if vague
                        else f"You wrote \"{item.evidence.text[:150]}\". Can you make this specific?")
        areas = [name for name, value in (("cost", cost), ("timing", timing), ("complexity", complexity)) if value == 3]
        reason = f"{item.explanation} Affects {FIELD_LABELS[item.field].lower()}"
        reason += f"; high impact on {' and '.join(areas)}." if areas else "."
        ranked.append(Question(item_id=item.id, field=item.field, question=question or MISSING_QUESTIONS.get(item.field, "Can you clarify this?"),
                               reason=reason, score=score, status=item.status))
    by_id = {i.id: i for i in items}
    for issue in issues:
        if issue.type != "conflict":
            continue
        fields = [by_id[x].field for x in issue.item_ids if x in by_id]
        field = fields[0] if fields else "other"
        cost, timing, complexity = IMPACT["deliverable"]
        ranked.append(Question(item_id=issue.id, field=field, status="conflict",
                               question=f"Please resolve: {issue.message}",
                               reason="Contradictory statements can change the whole scope.",
                               score=WEIGHTS[0] * cost + WEIGHTS[1] * timing + WEIGHTS[2] * complexity + 1))
    return sorted(ranked, key=lambda q: (-q.score, q.status != "missing", q.field))


def _readiness(items: list[Requirement], issues: list[Issue]) -> Readiness:
    conflicted = {x for issue in issues if issue.type == "conflict" for x in issue.item_ids}
    active = [i for i in items if i.decision.state != "removed"]
    fields = [f for f in FIELD_LABELS if f in REQUIRED or any(i.field == f for i in active)]
    dimensions = []
    for field in fields:
        group = [i for i in active if i.field == field]
        if not group:
            continue  # not applicable, or covered by a related field
        if any(i.id in conflicted for i in group):
            state = "open"
        elif all(i.decision.state == "agreed" for i in group):
            state = "agreed"
        elif all(i.decision.state != "deferred" and (i.status == "confirmed" or i.decision.state == "agreed") for i in group):
            state = "stated"
        else:
            state = "open"
        dimensions.append(Dimension(field=field, label=FIELD_LABELS[field], state=state, critical=field in CRITICAL))
    return Readiness(
        dimensions=dimensions, total=len(dimensions),
        agreed=sum(d.state == "agreed" for d in dimensions),
        stated=sum(d.state == "stated" for d in dimensions),
        open=sum(d.state == "open" for d in dimensions),
        critical_open=sum(d.state == "open" and d.critical for d in dimensions))


def decision_text(item: Requirement) -> str:
    state, value = item.decision.state, item.decision.value.strip()
    if state == "agreed":
        return value or item.requirement
    if state == "deferred":
        return "Deferred" + (f": {value}" if value else "")
    return "To be confirmed"


def _finish(text: str, items: list[Requirement], carried: list[Issue], engine: str, notice: str) -> Analysis:
    items = _add_missing(items)
    active_ids = {i.id for i in items if i.decision.state != "removed"}
    carried = [i for i in carried if all(x in active_ids for x in i.item_ids)]
    issues = list({i.id: i for i in _conflicts(text, items) + carried + _warnings(items)}.values())
    trace = [TraceRow(item_id=i.id, source_phrase=i.evidence.text if i.evidence else "(not in request)",
                      requirement=i.requirement, decision=decision_text(i),
                      acceptance_check=i.decision.acceptance_check.strip() or "Not defined")
             for i in items if i.decision.state != "removed"]
    return Analysis(items=items, issues=issues, questions=_questions(items, issues),
                    readiness=_readiness(items, issues), traceability=trace, engine=engine, notice=notice)


def analyse(text: str, ai: AIResult | None = None, notice: str = "") -> Analysis:
    items, issues = _from_rules(text)
    if ai is not None:
        issues += _merge_ai(text, items, ai)
        if ai.skipped:
            notice = f"{notice} {ai.skipped} malformed AI suggestion(s) were ignored.".strip()
    return _finish(text, items, issues, "ai+rules" if ai is not None else "rules", notice)


def review(text: str, items: list[Requirement], ai_issues: list[Issue]) -> Analysis:
    """Recompute everything after human edits.

    Items come back from the browser, so evidence and status are checked again here.
    A client cannot turn an unsupported or vague item into "Confirmed".
    """
    checked: list[Requirement] = []
    extra: list[Issue] = []
    seen: set[str] = set()
    for item in items:
        if item.id in seen:
            continue
        seen.add(item.id)
        item = item.model_copy(deep=True)
        if item.status != "missing":
            evidence = verifier.locate_quote(text, item.evidence.text) if item.evidence else None
            if evidence is None or verifier.unsupported_numbers(item.requirement.removeprefix("Excluded: "), evidence.text):
                extra.append(Issue(id=_id("unsupported", item.id), type="unsupported",
                                   message=f"\"{item.requirement[:200]}\" has no matching evidence in the request and was removed."))
                continue
            # Keep the exact position the client had if it is still valid (repeated phrases).
            old = item.evidence
            if old and text[old.start : old.end] == old.text == evidence.text:
                evidence = old
            status, why, item.excluded = _evaluate(text, item.field, item.requirement.removeprefix("Excluded: "), evidence, item.excluded)
            if not item.excluded and not verifier.shares_meaning(item.requirement, evidence.text) and item.source == "ai":
                status = "unclear"
            final = _strictest(item.status, status)
            if final != item.status:
                item.explanation = why
            item.status, item.evidence = final, evidence
        else:
            item.evidence = None
        # Agreeing something open requires writing down what was actually decided.
        if item.decision.state == "agreed" and item.status != "confirmed" and not item.decision.value.strip():
            item.decision.state = "pending"
        checked.append(item)

    # Conflicts and warnings are recomputed. AI and duplicate flags are carried over once re-verified.
    carried = [i for i in ai_issues
               if i.type == "duplicate" or (i.type == "unsupported")
               or (i.type == "conflict" and i.source == "ai" and len(i.quotes) == 2
                   and all(verifier.locate_quote(text, q) for q in i.quotes))]
    return _finish(text, checked, carried + extra, "ai+rules" if any(i.source == "ai" for i in checked) else "rules", "")
