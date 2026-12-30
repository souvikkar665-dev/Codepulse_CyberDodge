"""Rule-based candidate extraction.

It runs on every request. With an AI key it is the safety net under the model; without
one it is the whole extractor, so the application still works offline. It reads English.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from .verifier import (CONCRETE_DATE, DURATION, MONTH, NUM, VAGUE_PATTERN, VAGUE_TERMS,
                       is_negated)


@dataclass
class Candidate:
    field: str
    requirement: str
    start: int
    end: int
    excluded: bool = False


_DELIVERABLE = re.compile(
    r"\b(?:(?P<qual>portfolio|e-?commerce|business|company|restaurant|school|personal|mobile|android|ios|web|booking|landing)\s+)?"
    r"(?P<noun>web\s?site|web\s?app(?:lication)?|landing page|mobile app(?:lication)?|app(?:lication)?|"
    r"online (?:store|shop)|logo|brochure|poster|flyer|banner|business cards?|brand(?:ing)? (?:identity|kit)|"
    r"ui(?:/ux)? design|prototype|wireframes?|portal|software|api|chat\s?bot|presentation|video|"
    r"management system)\b",
    re.IGNORECASE,
)

_FEATURES: list[tuple[str, str]] = [
    ("Contact form", r"contact(?:\s+us)? form|enquiry form|inquiry form"),
    ("User login and accounts", r"log[\s-]?in|sign[\s-]?in|sign[\s-]?up|user accounts?|authentication|registration"),
    ("Online payments", r"online payments?|payment gateway|payments?|pay(?:ing)? online|checkout|upi|razorpay|stripe|paypal"),
    ("Shopping cart", r"(?:shopping )?cart"),
    ("Product catalogue", r"product (?:catalog(?:ue)?|list(?:ing)?s?|pages?)|catalog(?:ue)?"),
    ("Menu display", r"(?:food |online )?menu(?: page)?"),
    ("Search", r"search(?: bar| option| function)?"),
    ("Photo gallery", r"(?:photo |image )?gallery"),
    ("Blog", r"blog(?: section| page)?"),
    ("Admin panel", r"admin (?:panel|dashboard|area|login)"),
    ("Dashboard", r"(?<!admin )dashboard"),
    ("Live chat", r"live chat|chat (?:feature|option|support|box)|in-app chat"),
    ("WhatsApp link", r"whats\s?app (?:button|link|integration|chat)"),
    ("Booking / appointments", r"(?:online )?(?:booking|appointment|reservation)s?(?: system| form)?"),
    ("Newsletter sign-up", r"newsletter"),
    ("Map / location", r"google maps?|location map|map"),
    ("Multiple languages", r"multi[\s-]?lingual|multiple languages|(?:two|three|2|3) languages"),
    ("Notifications", r"(?:push |email |sms )?notifications?"),
    ("Reviews and ratings", r"(?:customer )?reviews?|ratings?"),
    ("Testimonials", r"testimonials?"),
    ("FAQ section", r"faqs?"),
    ("Analytics", r"analytics"),
    ("Search engine optimisation", r"seo|search engine optimi[sz]ation"),
    ("Social media links", r"social media(?: links?| integration| icons?)?"),
    ("Dark mode", r"dark mode"),
    ("File upload", r"(?:file|document|image) uploads?"),
    ("Reports", r"reports?(?: generation)?"),
    ("Order tracking", r"order tracking|track (?:their |the )?orders?"),
    ("Inventory management", r"inventory|stock management"),
    ("Mobile support", r"\bon mobile\b|\bmobile devices?\b"),
]
_FEATURE_PATTERNS = [(name, re.compile(rf"(?<![\w-])(?:{pattern})(?![\w-])", re.IGNORECASE)) for name, pattern in _FEATURES]

_PAGE_COUNT = re.compile(
    rf"\b(?:(?P<approx>about|around|approximately|roughly)\s+)?"
    rf"(?P<count>{NUM}(?:\s*(?:-|to|or)\s*{NUM})?\+?|single|a few|few|several|some|many|multiple|a couple of)"
    rf"[\s-]+(?:(?!days?\b|weeks?\b|months?\b)[\w-]+[\s-]+){{0,2}}?(?P<unit>pages?|screens?|sections?|features|products|designs|concepts|slides)\b",
    re.IGNORECASE,
)
_NAMED_PAGES = re.compile(
    r"\b((?:home|about(?: us)?|services?|contact(?: us)?|products?|pricing|gallery|blog|portfolio|team|menu|faq)"
    r"(?:\s*(?:,|and|&|, and)\s*(?:home|about(?: us)?|services?|contact(?: us)?|products?|pricing|gallery|blog|portfolio|team|menu|faq))+"
    r"\s+pages)\b",
    re.IGNORECASE,
)
_SINGLE_PAGE_NAME = re.compile(r"\b((?:home|about(?: us)?|services|contact(?: us)?|pricing|portfolio|team)\s+page)\b", re.IGNORECASE)


_DATE = CONCRETE_DATE.pattern
_DEADLINE = [
    # Delivery, completion or launch date
    re.compile(
        rf"\b(?:delivery|completion|launch)\s+date\s+(?:is|of|:)?\s*{_DATE}",
        re.IGNORECASE
    ),
    re.compile(rf"\btarget\s+(?:delivery|completion|launch)\s+(?:date\s+)?(?:is|of|:)?\s*{_DATE}", re.IGNORECASE),
    re.compile(rf"\b(?:by|before|on or before|due(?: on| by)?|deadline(?: is| of|:)?|launch(?:ing)? on|ready (?:by|on)|needed (?:by|on))\s+(?:the\s+|next\s+|this\s+|coming\s+)?{_DATE}", re.IGNORECASE),
    re.compile(rf"\b(?:within|in|after)\s+(?:the\s+next\s+|about\s+|around\s+)?{DURATION}\b", re.IGNORECASE),
    re.compile(rf"\b(?:deadline|timeline)\s+(?:is|of|:)?\s*(?:about\s+|around\s+)?{DURATION}\b", re.IGNORECASE),
    re.compile(rf"\b{DURATION}\s+(?:deadline|timeline|from now|time)\b", re.IGNORECASE),
    re.compile(rf"\b(?:by|before)\s+(?:next\s+|this\s+)?(?:week|month|year|{MONTH})\b", re.IGNORECASE),
    re.compile(rf"\b(?:deliver(?:ed|y)?|launch(?:ed)?|live|ready|finish(?:ed)?)\s+in\s+{MONTH}\b", re.IGNORECASE),
    re.compile(r"\b(?:deliver(?:y|ed)?|deadline|timeline|launch|ready|complete|finish)\b[^.!?;\n]{0,50}\b(?:next (?:week|month)|this (?:week|month)|in a few (?:days|weeks|months)|in a couple of (?:days|weeks))\b|\b(?:next (?:week|month)|this (?:week|month)|in a few (?:days|weeks|months)|in a couple of (?:days|weeks))\b[^.!?;\n]{0,50}\b(?:deliver(?:y|ed)?|deadline|timeline|launch|ready|complete|finish)\b", re.IGNORECASE),
]

_CONTENT_NOUN = r"(?:content|text|copy(?:writing)?|images|photos?|photographs|pictures|videos?|logo|material|product details|descriptions)"
_ACTOR = r"(?:we|i|you|client|our team|your team|my team)"
_CONTENT = [
    re.compile(
        rf"\b{_ACTOR}(?:\s+|['\u2019](?:ll|ve)\s+)(?:(?:will|would|can|shall|should|must|need to|have to|already|also|to)\s+){{0,3}}"
        rf"(?:provide|supply|send|give|share|write|create|prepare|have|handle|upload)s?\b[^.!?;\n]{{0,60}}?\b{_CONTENT_NOUN}\b",
        re.IGNORECASE,
    ),
    re.compile(
        rf"\b{_CONTENT_NOUN}\b[^.!?;,\n]{{0,30}}?\b(?:will be|would be|to be|is|are)\s+(?:provided|supplied|sent|given|shared|written|prepared|ready)"
        rf"(?:\s+(?:by|from)\s+(?:us|me|you|the client|our team|your team))?",
        re.IGNORECASE,
    ),
]

_CLAUSE_PATTERNS: list[tuple[str, str, re.Pattern[str]]] = [
    ("budget", "Budget", re.compile(
        r"(?:\bbudget\b[^.!?;\n]{0,30}?)?(?:\u20b9|\$|\u20ac|\u00a3|\brs\.?|\binr\b|\busd\b)\s?\d[\d,]*(?:\.\d+)?\s?(?:k\b|lakhs?\b|thousand\b)?"
        r"|\bbudget\s+(?:is|of|:)?\s*(?:about\s+|around\s+)?\d[\d,]*\s?(?:k\b|lakhs?\b|thousand\b|rupees\b|dollars\b)?"
        r"|\b\d[\d,]*\s?(?:rupees|dollars)\b|\b(?:limited|tight|small) budget\b", re.IGNORECASE)),
    ("constraint", "Technology to use", re.compile(
        r"\b(?:us(?:e|ing)|built (?:with|in|on)|made (?:with|in)|in|on)\s+(?:wordpress|shopify|wix|react(?: native)?|flutter|django|laravel|php|angular|vue|node(?:\.js)?|webflow)\b",
        re.IGNORECASE)),
    ("constraint", "Works on mobile and other devices", re.compile(
        r"\b(?:mobile[\s-](?:friendly|responsive)|responsive|(?:work|works|working|run|open)s? (?:well )?on (?:all )?(?:mobiles?|phones?|android|ios|iphones?|tablets?|desktops?|all devices)(?:(?: and | & |, )(?:mobiles?|phones?|android|ios|tablets?|desktops?))*)\b",
        re.IGNORECASE)),
    ("design", "Brand colours / visual guidelines", re.compile(
    r"\b(?:our |use (?:our |the )?)?(?:brand (?:colou?rs?|guidelines?|guide)|existing (?:logo|branding|colou?rs?))\b",
    re.IGNORECASE)),
    ("dependency", "Depends on another step", re.compile(
        r"\b(?:depends on|dependent on|waiting (?:for|on)|once (?:we|the|our)|after (?:we|the|our)|only after)\b[^.!?;,\n]{3,80}", re.IGNORECASE)),
    ("acceptance", "Completion condition", re.compile(
        r"\b(?:(?:considered |counts as )?(?:done|complete|finished) (?:when|once|if)|acceptance criteria|sign[\s-]?off|(?:must|should) (?:load|open)s? (?:in|within|under)|(?:should|must) not take (?:more|longer) than)\b[^.!?;\n]{0,100}", re.IGNORECASE)),
    ("hosting", "Hosting / domain", re.compile(
        r"(?:\b(?:we|i|you)(?:\s+|['\u2019](?:ll|ve)\s+)(?:(?:will|already|also)\s+)?(?:have|handle|manage|take care of|buy|provide|arrange)\s+(?:a |the |our |my )?)?"
   r"\b(?:web\s?hosting|hosting|hosted on [\w.]+|host it(?: on [\w.]+)?|deploy(?:ment|ed)?(?: (?:on|to) [\w.]+)?)\b"
        r"(?:\s+(?:is |will be )?(?:already )?(?:ready|bought|purchased|included|on [\w.]+))?", re.IGNORECASE)),
    ("responsibility", "Ongoing responsibility", re.compile(
        r"\b(?:maintenance|maintain(?:ing)? (?:it|the \w+)|after[\s-]launch support|ongoing support|monthly updates)\b", re.IGNORECASE)),
    ("design", "Design reference", re.compile(
        r"(?:\b(?:similar to|same style as|looks? like|inspired by)\s+(?:https?://\S+|[\w-]+\.(?:com|in|org)\b)|\b(?:colou?rs?|theme)\s*(?:should be|is|:)?\s*(?:blue|red|green|black|white|yellow|orange|purple|pink|dark|light|#[0-9a-f]{3,6})(?:\s+and\s+\w+)?)",
        re.IGNORECASE)),
]

_POLITE = re.compile(r"\b(?:have a|good) (?:nice|good|great)?\s*(?:day|morning|afternoon|evening|weekend)\b", re.IGNORECASE)


def _canonical_deliverable(match: re.Match[str]) -> str:
    noun = " ".join(match.group("noun").lower().split())
    noun = {"web site": "website", "application": "app", "mobile application": "mobile app",
            "web application": "web app", "webapp": "web app"}.get(noun, noun)
    qualifier = (match.group("qual") or "").lower()
    return " ".join(p for p in (qualifier, noun) if p).capitalize()


def extract(text: str) -> list[Candidate]:
    found: list[Candidate] = []

    def add(field: str, requirement: str, start: int, end: int) -> None:
        found.append(Candidate(field, requirement, start, end, is_negated(text, start)))

    for match in _DELIVERABLE.finditer(text):
        # "our logo" or "the existing video" is material the client already has, not work to deliver.
        if re.search(r"\b(our|my|existing)\s+$", text[max(0, match.start() - 12) : match.start()], re.IGNORECASE):
            continue
        add("deliverable", _canonical_deliverable(match), match.start(), match.end())

    for name, pattern in _FEATURE_PATTERNS:
        for match in pattern.finditer(text):
            add("feature", name, match.start(), match.end())

    for match in _PAGE_COUNT.finditer(text):
        add("page_count", " ".join(match.group().split()).capitalize(), match.start(), match.end())
    for match in _NAMED_PAGES.finditer(text):
        add("page_count", "Named pages: " + " ".join(match.group(1).split()), match.start(), match.end())
    if not any(c.field == "page_count" for c in found):
        for match in _SINGLE_PAGE_NAME.finditer(text):
            add("feature", " ".join(match.group(1).split()).capitalize(), match.start(), match.end())

    taken: list[tuple[int, int]] = []
    for pattern in _DEADLINE:
        for match in pattern.finditer(text):
            if any(match.start() < e and s < match.end() for s, e in taken):
                continue
            taken.append((match.start(), match.end()))
            add("deadline", "Timing: " + " ".join(match.group().split()), match.start(), match.end())

    for pattern in _CONTENT:
        for match in pattern.finditer(text):
            phrase = " ".join(match.group().split())
            if not any(c.field == "content_ownership" and match.start() < c.end and c.start < match.end() for c in found):
                add("content_ownership", "Content: " + phrase, match.start(), match.end())

    for field, label, pattern in _CLAUSE_PATTERNS:
        for match in pattern.finditer(text):
            add(field, f"{label}: {' '.join(match.group().split())}", match.start(), match.end())

    polite = [(m.start(), m.end()) for m in _POLITE.finditer(text)]
    for match in VAGUE_PATTERN.finditer(text):
        if match.group(1).lower() == "something like":
            continue

        if any(s <= match.start() < e for s, e in polite):
            continue
        term = match.group(1).lower()
        field = VAGUE_TERMS[term][0]
        before = text[max(0, match.start() - 25) : match.start()].lower()
        if term == "fast" and re.search(r"\b(need|needs|want|deliver|done|finish|complete)\w*\b[^.]*$", before):
            field = "deadline"
        if field == "deadline" and any(s <= match.start() < e for s, e in taken):
            continue
        found.append(Candidate(field, f"\"{match.group(1)}\"", match.start(), match.end()))

    return sorted(found, key=lambda c: (c.start, c.end))
