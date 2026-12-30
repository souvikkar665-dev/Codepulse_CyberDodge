"""Evidence verification and three-state classification (Algorithm A of the proposal).

Every function here is deterministic. Nothing an AI model says can set a status directly.
"""

from __future__ import annotations

import re

from .schemas import Evidence

# ---------------------------------------------------------------- quote checking

_CHAR_MAP = {
    "\u2018": "'", "\u2019": "'", "\u201a": "'", "\u2032": "'",
    "\u201c": '"', "\u201d": '"', "\u201e": '"',
    "\u2013": "-", "\u2014": "-", "\u00a0": " ",
}


def normalise_with_map(text: str) -> tuple[str, list[int]]:
    """Lower-case, straighten quotes and collapse whitespace, remembering offsets."""
    out: list[str] = []
    positions: list[int] = []
    previous_space = False
    for index, char in enumerate(text):
        char = _CHAR_MAP.get(char, char)
        if char.isspace():
            if previous_space:
                continue
            char, previous_space = " ", True
        else:
            previous_space = False
        for lowered in char.lower():
            out.append(lowered)
            positions.append(index)
    return "".join(out), positions


def normalise(text: str) -> str:
    return normalise_with_map(text)[0].strip()


def locate_quote(text: str, quote: str) -> Evidence | None:
    """Return the exact original span for a quote, or None if it does not occur.

    Differences in letter case, line breaks and curly quotes are tolerated.
    Different words are not. A quote may not start or end inside a word.
    """
    needle = normalise(quote or "")
    if not needle or not any(c.isalnum() for c in needle):
        return None
    haystack, positions = normalise_with_map(text)
    search_from = 0
    while True:
        found = haystack.find(needle, search_from)
        if found < 0:
            return None
        after = found + len(needle)
        starts_clean = found == 0 or not (haystack[found - 1].isalnum() and needle[0].isalnum())
        ends_clean = after >= len(haystack) or not (haystack[after].isalnum() and needle[-1].isalnum())
        if starts_clean and ends_clean:
            start = positions[found]
            end = positions[after - 1] + 1
            return Evidence(text=text[start:end], start=start, end=end)
        search_from = found + 1


# ---------------------------------------------------------------- context of a span

_BOUNDARY = re.compile(r"[.!?;,\n]|\b(?:and|but)\b", re.IGNORECASE)
_HEDGE = re.compile(
    r"\b(maybe|might|possibly|perhaps|probably|optionally|optional|if possible|not sure|"
    r"tbd|or something|we'll see|if we can|if budget allows|could)\b",
    re.IGNORECASE,
)
_NEGATION = re.compile(
    r"\b(no need for|no|not|without|skip|exclude|excluding|never|don'?t|do not|won'?t)\b"
    r"(?!\s+(?:only|just|forget|miss))"
    r"(?P<gap>[^,.;!?\n]{0,30})$",
    re.IGNORECASE,
)
_NEGATION_BREAKERS = re.compile(r"\b(but|however|sure|worry|matter|than|forget|miss)\b", re.IGNORECASE)


def sentence_of(text: str, start: int, end: int) -> str:
    left = max(text.rfind(c, 0, start) for c in ".!?\n")
    rights = [i for i in (text.find(c, end) for c in ".!?\n") if i >= 0]
    return text[left + 1 : min(rights) if rights else len(text)].strip()


def clause_of(text: str, start: int, end: int) -> str:
    """The comma-or-'and' bounded clause around a span, plus a trailing 'if possible'."""
    left = 0
    for match in _BOUNDARY.finditer(text, 0, start):
        left = match.end()
    following = _BOUNDARY.search(text, end)
    right = following.start() if following else len(text)
    clause = text[left:right]
    if following and following.group() == ",":
        after = _BOUNDARY.search(text, following.end())
        tail = text[following.end() : after.start() if after else len(text)].strip()
        if tail and _HEDGE.fullmatch(tail):
            clause = f"{clause}, {tail}"
    return clause.strip()


def is_hedged(clause: str) -> bool:
    return bool(_HEDGE.search(clause.replace("\u2019", "'")))


def is_negated(text: str, start: int) -> bool:
    before = text[max(0, start - 60) : start].replace("\u2019", "'")
    match = _NEGATION.search(before)
    return bool(match) and not _NEGATION_BREAKERS.search(match.group("gap"))


# ---------------------------------------------------------------- vague wording

# word -> (field it affects, what is undecided, question to ask)
VAGUE_TERMS: dict[str, tuple[str, str, str]] = {
    "modern": ("design", "visual direction is undefined", "What does \"modern\" look like to you? Please share 2 or 3 examples you like."),
    "simple": ("design", "the level of simplicity is undefined", "What should \"simple\" include and leave out?"),
    "minimal": ("design", "the minimal set is undefined", "Which elements must stay in a \"minimal\" version?"),
    "minimalist": ("design", "visual direction is undefined", "Can you share a minimalist example you like?"),
    "premium": ("design", "\"premium\" is subjective", "What makes something feel \"premium\" to you? Any reference examples?"),
    "clean": ("design", "visual direction is undefined", "Can you share a design that you consider \"clean\"?"),
    "beautiful": ("design", "\"beautiful\" is subjective", "Which existing designs do you find beautiful?"),
    "attractive": ("design", "\"attractive\" is subjective", "What style, colours or examples would you call attractive?"),
    "professional": ("design", "\"professional\" is subjective", "What should look or feel professional? Any examples?"),
    "sleek": ("design", "visual direction is undefined", "Can you share a \"sleek\" example you like?"),
    "elegant": ("design", "visual direction is undefined", "Can you share an \"elegant\" example you like?"),
    "cool": ("design", "\"cool\" is subjective", "Which examples do you think look cool?"),
    "fancy": ("design", "\"fancy\" is subjective", "Which effects or style do you mean by \"fancy\"?"),
    "nice": ("design", "\"nice\" is subjective", "What would make it look nice to you? Any examples?"),
    "good-looking": ("design", "visual direction is undefined", "Which existing designs look good to you?"),
    "eye-catching": ("design", "\"eye-catching\" is subjective", "What should catch the visitor's eye first?"),
    "engaging": ("quality", "there is no way to test \"engaging\"", "What should visitors do that would show it is engaging?"),
    "user-friendly": ("quality", "there is no way to test \"user-friendly\"", "Which tasks must a user complete easily?"),
    "easy to use": ("quality", "there is no way to test \"easy to use\"", "Which tasks must be easy, and for whom?"),
    "intuitive": ("quality", "there is no way to test \"intuitive\"", "Which tasks must work without any explanation?"),
    "fast": ("quality", "no speed target is given", "How fast must it be? For example, page load in seconds."),
    "secure": ("quality", "no security requirement is named", "Which data must be protected, and are there rules you must follow?"),
    "scalable": ("quality", "no expected load is given", "How many users or records should it handle?"),
    "high quality": ("quality", "quality is not defined", "How will you judge that the quality is good enough?"),
    "high-quality": ("quality", "quality is not defined", "How will you judge that the quality is good enough?"),
    "basic": ("feature", "what \"basic\" includes is not listed", "Please list what the \"basic\" version must include."),
    "advanced": ("feature", "what \"advanced\" includes is not listed", "Please list the \"advanced\" items you expect."),
    "standard": ("feature", "what \"standard\" includes is not listed", "Please list what you expect as \"standard\"."),
    "etc": ("feature", "the list is open-ended", "Can you list everything that \"etc.\" covers?"),
    "and so on": ("feature", "the list is open-ended", "Can you complete the list of items you expect?"),
    "something like": ("design", "the request describes a likeness, not a defined design requirement", "Which parts of that example do you want?"),
    "affordable": ("budget", "no amount is given", "What budget range do you have in mind?"),
    "cheap": ("budget", "no amount is given", "What budget range do you have in mind?"),
    "low budget": ("budget", "no amount is given", "What is the maximum you can spend?"),
    "quickly": ("deadline", "no date or milestone", "By which date do you need this?"),
    "quick": ("deadline", "no date or milestone", "By which date do you need this?"),
    "asap": ("deadline", "no date or milestone", "\"ASAP\" needs a date: what is the latest acceptable delivery date?"),
    "as soon as possible": ("deadline", "no date or milestone", "What is the latest acceptable delivery date?"),
    "soon": ("deadline", "no date or milestone", "By which date do you need this?"),
    "urgent": ("deadline", "urgency is stated without a date", "What is the date this must be ready by?"),
    "urgently": ("deadline", "urgency is stated without a date", "What is the date this must be ready by?"),
}

VAGUE_PATTERN = re.compile(
    r"(?<![\w-])("
    + "|".join(sorted((re.escape(t) for t in VAGUE_TERMS), key=len, reverse=True))
    + r")(?![\w-])",
    re.IGNORECASE,
)


def vague_terms_in(text: str) -> list[str]:
    return [m.group(1).lower() for m in VAGUE_PATTERN.finditer(text or "")]


# ---------------------------------------------------------------- specificity

MONTH = (
    r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|"
    r"sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
)
WEEKDAY = r"(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)"
NUMBER_WORDS = {
    "one": "1", "two": "2", "three": "3", "four": "4", "five": "5", "six": "6",
    "seven": "7", "eight": "8", "nine": "9", "ten": "10", "eleven": "11",
    "twelve": "12", "thirteen": "13", "fourteen": "14", "fifteen": "15", "twenty": "20",
    "thirty": "30",
}
NUM = r"(?:\d{1,4}|" + "|".join(NUMBER_WORDS) + r")"
DURATION = rf"{NUM}[\s-]+(?:working\s+|business\s+|calendar\s+)?(?:hour|day|week|month)s?"

CONCRETE_DATE = re.compile(
    rf"\b(?:\d{{1,2}}(?:st|nd|rd|th)?\s+(?:of\s+)?{MONTH}(?:,?\s+\d{{4}})?"
    rf"|{MONTH}\s+\d{{1,2}}(?:st|nd|rd|th)?(?:,?\s+\d{{4}})?"
    rf"|\d{{4}}-\d{{2}}-\d{{2}}"
    rf"|\d{{1,2}}[/.-]\d{{1,2}}[/.-]\d{{2,4}}"
    rf"|{WEEKDAY}"
    rf"|end\s+of\s+(?:the\s+|this\s+|next\s+)?(?:month|year|{MONTH})"
    rf"|{DURATION})\b",
    re.IGNORECASE,
)
_APPROXIMATE = re.compile(
    rf"\b(?:about|around|approximately|approx\.?|roughly)\b|{NUM}\s*(?:-|to|or)\s*{NUM}\b|\b{NUM}\+",
    re.IGNORECASE,
)
_HAS_NUMBER = re.compile(rf"\b{NUM}\b|\d|\bsingle\b", re.IGNORECASE)
_LOOSE_QUANTITY = re.compile(r"\b(few|several|some|many|multiple|couple|various)\b", re.IGNORECASE)
OWNER = re.compile(
    r"\b(we|we'll|we've|i|i'll|i've|our|my|client|you|you'll|your|team|freelancer|"
    r"developer|designer|agency)\b",
    re.IGNORECASE,
)
_HOSTING_SPECIFIC = re.compile(
    r"\b(netlify|vercel|aws|azure|gcp|google cloud|hostinger|godaddy|bluehost|render|heroku|"
    r"firebase|github pages|digitalocean|we|we'll|our|my|you|you'll|your|already)\b|\w+\.(?:com|in|org|net)\b",
    re.IGNORECASE,
)
_TESTABLE = re.compile(
    r"\d|\b(can|passes?|approve[sd]?|sign[s\s-]*off|loads?|works? on|matches?|receives?|sends?)\b",
    re.IGNORECASE,
)


def classify(field: str, requirement: str, evidence: str, clause: str, excluded: bool = False) -> tuple[str, str]:
    """Decide Confirmed or Unclear for a requirement that has verified evidence.

    Returns (status, explanation). "Missing" is never produced here because it
    means there is no evidence at all.
    """
    if excluded:
        return "confirmed", "The request explicitly rules this out."

    wording = requirement if field not in ("deadline", "design", "budget", "quality", "acceptance") else f"{requirement} {evidence}"
    vague = vague_terms_in(wording)

    if field == "deadline":
        if not CONCRETE_DATE.search(evidence):
            word = f"\"{vague[0]}\"" if vague else "The wording"
            return "unclear", f"{word} gives no date or milestone."
        if _APPROXIMATE.search(clause) or is_hedged(clause):
            return "unclear", "The date is tentative or approximate."
        return "confirmed", "A specific date or duration is stated."

    if vague:
        note = VAGUE_TERMS[vague[0]][1]
        return "unclear", f"\"{vague[0]}\": {note}."

    if is_hedged(clause):
        return "unclear", "The wording is tentative, so it is not yet a firm requirement."

    if field == "page_count":
        if _LOOSE_QUANTITY.search(evidence) or not (_HAS_NUMBER.search(evidence) or "," in evidence or " and " in evidence):
            return "unclear", "No exact number is given."
        if _APPROXIMATE.search(clause):
            return "unclear", "The number is a range or an estimate."
    elif field == "content_ownership":
        if not OWNER.search(evidence.replace("\u2019", "'")):
            return "unclear", "Content is mentioned, but not who supplies it."
    elif field == "design":
        if not re.search(r"#[0-9a-f]{3,6}\b|https?://|brand (?:guide|guideline|colou?r)|figma|same as|colou?rs?", evidence, re.IGNORECASE):
            return "unclear", "No reference, brand guide or colours are given."
    elif field == "acceptance":
        if not _TESTABLE.search(evidence):
            return "unclear", "There is no testable condition."
    elif field == "hosting":
        if not _HOSTING_SPECIFIC.search(evidence.replace("\u2019", "'")):
            return "unclear", "Hosting is mentioned, but not the provider or who pays and manages it."
    elif field == "budget":
        if not re.search(r"\d", evidence):
            return "unclear", "No amount is given."
        if _APPROXIMATE.search(clause):
            return "unclear", "The amount is a range or an estimate."
    elif field == "quality":
        if not re.search(r"\d", evidence):
            return "unclear", "There is no measurable target."

    return "confirmed", "Stated directly in the request."


# ---------------------------------------------------------------- grounding check

_STOPWORDS = {
    "the", "a", "an", "of", "to", "for", "and", "or", "with", "in", "on", "by", "is", "are", "be",
    "will", "should", "must", "client", "team", "builder", "project", "requirement", "needed",
    "include", "includes", "including", "provide", "provides", "supply", "supplies", "deliver",
    "delivery", "deliverable", "feature", "features", "system", "page", "functionality", "support",
    "that", "this", "it", "as", "from", "have", "has", "need", "needs",
}


def _numbers(text: str) -> set[str]:
    lowered = text.lower()
    found = {n.lstrip("0") or "0" for n in re.findall(r"\d+", re.sub(r"(?<=\d),(?=\d)", "", lowered))}
    found |= {NUMBER_WORDS[w] for w in re.findall(r"[a-z]+", lowered) if w in NUMBER_WORDS}
    if re.search(r"\bsingle\b", lowered):
        found.add("1")
    return found


def unsupported_numbers(requirement: str, evidence: str) -> set[str]:
    """Numbers claimed by a requirement that its quotation does not contain."""
    return _numbers(requirement) - _numbers(evidence)


def shares_meaning(requirement: str, evidence: str) -> bool:
    """A cheap check that a real quotation is actually about the claim attached to it."""
    def stems(value: str) -> set[str]:
        words = re.findall(r"[^\W\d_]{2,}", value.lower())
        return {w[:4] for w in words if w not in _STOPWORDS}

    claimed = stems(requirement)
    if not claimed:
        return True
    return bool(claimed & stems(evidence)) or bool(_numbers(requirement) & _numbers(evidence))
