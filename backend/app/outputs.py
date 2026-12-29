"""Editable brief, checklist, client message and the grounded Scope Copilot."""

from __future__ import annotations

import re

from . import llm, verifier
from .analysis import decision_text
from .config import Settings
from .schemas import FIELD_LABELS, Analysis, BriefResponse, CopilotResponse, Requirement


def _line(value: str) -> str:
    """Keep user text on one line and stop it from breaking Markdown tables."""
    return " ".join(value.split()).replace("|", "\\|")


def client_message(analysis: Analysis) -> str:
    if not analysis.questions:
        return "Hello, please review the attached scope draft and tell us if anything is wrong or missing."
    lines = ["Hello, before we commit to the work we need to settle a few points:", ""]
    lines += [f"{n}. {_line(q.question)}" for n, q in enumerate(analysis.questions, 1)]
    lines += ["", "Short answers are fine. Thank you."]
    return "\n".join(lines)


def build_brief(title: str, text: str, analysis: Analysis) -> BriefResponse:
    active = [i for i in analysis.items if i.decision.state != "removed"]
    agreed = [i for i in active if i.decision.state == "agreed"]
    stated = [i for i in active if i.decision.state == "pending" and i.status == "confirmed"]
    open_items = [i for i in active if i not in agreed and i not in stated]

    def bullet(item: Requirement) -> str:
        label = FIELD_LABELS[item.field]
        source = f" (source: \"{_line(item.evidence.text)}\")" if item.evidence else " (not in the request)"
        if item.decision.state == "agreed":
            return f"- **{label}:** {_line(decision_text(item))}{source}"
        if item in stated:
            return f"- **{label}:** {_line(item.requirement)}{source}"
        note = f" Deferred: {_line(item.decision.value)}" if item.decision.state == "deferred" else ""
        return f"- **{label}:** {_line(item.requirement)}{source} **To be confirmed.**{note}"

    def section(heading: str, rows: list[str], empty: str = "None.") -> list[str]:
        return [f"## {heading}", ""] + (rows or [empty]) + [""]

    fence = "`" * (max([2] + [len(m) for m in re.findall(r"`+", text)]) + 1)
    r = analysis.readiness
    out = [f"# {_line(title) or 'Project scope draft'}", "",
           "Draft for human review. It is not a contract, quote or project plan.", ""]
    out += section("Original request (unchanged)", [fence, text, fence])
    out += section("Agreed by reviewer", [bullet(i) for i in agreed], "Nothing has been agreed yet.")
    out += section("Stated in the request, not yet approved", [bullet(i) for i in stated])
    out += section("To be confirmed", [bullet(i) for i in open_items])
    out += section("Conflicts and flags", [
        f"- **{i.type.capitalize()}:** {_line(i.message)}" + "".join(f" [\"{_line(q)}\"]" for q in i.quotes)
        for i in analysis.issues])
    out += section("Questions for the client", [f"{n}. {_line(q.question)}" for n, q in enumerate(analysis.questions, 1)])

    checklist = [f"{FIELD_LABELS[i.field]}: {_line(decision_text(i) if i.decision.state == 'agreed' else i.requirement)}"
                 + ("" if i in agreed else " (to be confirmed)")
                 for i in active if i.field in ("deliverable", "feature", "page_count") and not i.excluded and i.status != "missing"]
    out += section("Deliverables checklist", [f"- [ ] {c}" for c in checklist])
    out += section("Traceability", ["| Source phrase | Requirement | Decision | Acceptance check |", "|---|---|---|---|"] + [
        f"| {_line(t.source_phrase)} | {_line(t.requirement)} | {_line(t.decision)} | {_line(t.acceptance_check)} |"
        for t in analysis.traceability])
    out += section("Readiness", [f"{r.agreed} of {r.total} scope areas agreed, {r.stated} stated but not approved, "
                                 f"{r.open} open ({r.critical_open} critical)."])
    return BriefResponse(markdown="\n".join(out), client_message=client_message(analysis), checklist=checklist)


# ---------------------------------------------------------------- Scope Copilot

_TOPICS = {
    "deadline": r"deadline|date|when|timeline|how long|delivery",
    "feature": r"feature|functionality|function",
    "page_count": r"how many|page|screen|count",
    "content_ownership": r"content|text|images?|photos?|who (?:supplies|provides|writes)",
    "design": r"design|look|style|colou?r|modern",
    "hosting": r"host|domain|deploy|server",
    "acceptance": r"done|accept|complete|finish",
    "budget": r"budget|cost|price|pay",
    "deliverable": r"deliver(?:able)?s?|hand(?:ed)? over|building|what is the project",
    "constraint": r"constraint|limit|depend",
}


def _describe(item: Requirement) -> str:
    if item.status == "missing":
        base = f"{FIELD_LABELS[item.field]} is Missing: the request does not say."
    else:
        base = f"{item.requirement} is {item.status.capitalize()} (source: \"{item.evidence.text}\"). {item.explanation}"
    if item.decision.state == "agreed":
        base += f" Reviewer decision: {decision_text(item)}."
    elif item.decision.state == "deferred":
        base += " The reviewer deferred this."
    return base


def rule_answer(question: str, analysis: Analysis) -> tuple[str, list[str]]:
    q = question.lower()
    active = [i for i in analysis.items if i.decision.state != "removed"]

    def listing(items: list[Requirement], empty: str) -> tuple[str, list[str]]:
        if not items:
            return empty, []
        return "\n".join(f"- {_describe(i)}" for i in items), [i.evidence.text for i in items if i.evidence]

    if re.search(r"ask|next|question|clarify", q):
        if not analysis.questions:
            return "There are no open questions.", []
        return "Ask these first:\n" + "\n".join(f"{n}. {x.question}" for n, x in enumerate(analysis.questions[:3], 1)), []
    if re.search(r"conflict|contradict", q):
        found = [i for i in analysis.issues if i.type == "conflict"]
        if not found:
            return "No conflict was detected. This check is limited, so read the request yourself too.", []
        return "\n".join(f"- {i.message}" for i in found), [x for i in found for x in i.quotes]
    if re.search(r"ready|readiness|progress|status", q):
        r = analysis.readiness
        return f"{r.agreed} of {r.total} areas agreed, {r.stated} stated, {r.open} open ({r.critical_open} critical).", []

    topics = [f for f, pattern in _TOPICS.items() if re.search(rf"\b(?:{pattern})", q)]
    words = set(re.findall(r"[a-z]{4,}", q)) - {"what", "which", "does", "this", "that", "they", "need", "want", "have", "about", "unclear", "missing", "confirmed", "requirement", "item", "client", "include", "included"}
    named = [i for i in active if i.status != "missing" and words & set(re.findall(r"[a-z]{4,}", i.requirement.lower()))]
    if named:
        return listing(named, "")
    for status in ("missing", "unclear", "confirmed"):
        if status in q:
            return listing([i for i in active if i.status == status and (not topics or i.field in topics)], f"Nothing is {status}.")
    if topics:
        return listing([i for i in active if i.field in topics],
                       f"The request does not provide anything about {', '.join(FIELD_LABELS[t].lower() for t in topics)}.")
    return ("The request and analysis do not answer that. You can ask what is unclear or missing, "
            "what to ask next, about conflicts, or about a topic such as the deadline or features."), []


def copilot(settings: Settings, text: str, analysis: Analysis, question: str, use_ai: bool) -> CopilotResponse:
    notice = ""
    if use_ai and settings.ai_enabled:
        context = f"CLIENT REQUEST:\n{text}\n\nVERIFIED ANALYSIS:\n" + "\n".join(f"- {_describe(i)}" for i in analysis.items if i.decision.state != "removed")
        context += "\n" + "\n".join(f"- {i.type}: {i.message}" for i in analysis.issues)
        try:
            reply, quotes = llm.answer(settings, context, question)
            # Grounding gate: every quote must exist and no new numbers may appear.
            verified = [verifier.locate_quote(text, x) for x in quotes]
            allowed = verifier._numbers(context + " " + question)
            listless = re.sub(r"(?m)^\s*\d{1,2}[.)]\s+", "", reply)
            if all(verified) and verifier._numbers(listless) <= allowed:
                return CopilotResponse(answer=reply, quotes=[v.text for v in verified], engine="ai")
            notice = "The AI answer was not supported by the request, so a rule-based answer is shown."
        except llm.AIError as exc:
            notice = f"{exc} A rule-based answer is shown."
    reply, quotes = rule_answer(question, analysis)
    return CopilotResponse(answer=reply, quotes=quotes, engine="rules", notice=notice)
