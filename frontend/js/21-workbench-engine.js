/* 21-workbench-engine.js — Local deterministic BriefReady engine fallback
 * Mirrors backend/app/verifier.py, rules.py, analysis.py and outputs.py so the
 * workbench stays 100% functional offline or when opened without FastAPI running.
 * When /api/health responds 200 OK, 22-workbench-store.js prefers the real backend.
 */

(function (win) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  const FIELD_LABELS = {
    deliverable: "Deliverables",
    feature: "Features",
    page_count: "Page / feature count",
    content_ownership: "Content ownership",
    design: "Visual design",
    constraint: "Constraints",
    dependency: "Dependencies",
    deadline: "Deadline",
    acceptance: "Definition of done",
    hosting: "Hosting and domain",
    responsibility: "Responsibilities",
    budget: "Budget",
    quality: "Quality expectations",
    other: "Other"
  };

  const REQUIRED = ["deliverable", "feature", "page_count", "content_ownership", "constraint", "deadline", "acceptance", "hosting"];
  const CRITICAL = new Set(["deliverable", "page_count", "deadline", "acceptance"]);

  const MISSING_QUESTIONS = {
    deliverable: "What exactly should be handed over at the end?",
    feature: "Which features must it have? Please list them.",
    page_count: "How many pages, screens or items are included?",
    content_ownership: "Who supplies the text, images and other material?",
    constraint: "Are there limits or dependencies (technology, budget, brand rules, devices, approvals)?",
    deadline: "What date or milestone must delivery meet?",
    acceptance: "What must be true for you to accept the work as done?",
    hosting: "Who provides and pays for hosting and the domain name?"
  };

  const IMPACT = {
    deliverable: [3, 3, 3], feature: [3, 2, 3], page_count: [3, 2, 2],
    content_ownership: [2, 3, 1], design: [2, 2, 1], constraint: [2, 2, 2],
    dependency: [1, 3, 2], deadline: [2, 3, 1], acceptance: [2, 2, 2],
    hosting: [1, 1, 1], responsibility: [2, 1, 1], budget: [3, 1, 1],
    quality: [1, 1, 2], other: [1, 1, 1]
  };
  const WEIGHTS = [3, 2, 1]; // cost, timing, complexity

  const VAGUE_TERMS = {
    "modern": ["design", "visual direction is undefined", 'What does "modern" look like to you? Please share 2 or 3 examples you like.'],
    "simple": ["design", "the level of simplicity is undefined", 'What should "simple" include and leave out?'],
    "minimal": ["design", "the minimal set is undefined", 'Which elements must stay in a "minimal" version?'],
    "minimalist": ["design", "visual direction is undefined", "Can you share a minimalist example you like?"],
    "premium": ["design", '"premium" is subjective', 'What makes something feel "premium" to you? Any reference examples?'],
    "clean": ["design", "visual direction is undefined", 'Can you share a design that you consider "clean"?'],
    "beautiful": ["design", '"beautiful" is subjective', "Which existing designs do you find beautiful?"],
    "attractive": ["design", '"attractive" is subjective', "What style, colours or examples would you call attractive?"],
    "professional": ["design", '"professional" is subjective', "What should look or feel professional? Any examples?"],
    "sleek": ["design", "visual direction is undefined", 'Can you share a "sleek" example you like?'],
    "elegant": ["design", "visual direction is undefined", 'Can you share an "elegant" example you like?'],
    "cool": ["design", '"cool" is subjective', "Which examples do you think look cool?"],
    "nice": ["design", '"nice" is subjective', "What would make it look nice to you? Any examples?"],
    "fast": ["quality", "no speed target is given", "How fast must it be? For example, page load in seconds."],
    "secure": ["quality", "no security requirement is named", "Which data must be protected, and are there rules you must follow?"],
    "scalable": ["quality", "no expected load is given", "How many users or records should it handle?"],
    "user-friendly": ["quality", 'there is no way to test "user-friendly"', "Which tasks must a user complete easily?"],
    "intuitive": ["quality", 'there is no way to test "intuitive"', "Which tasks must work without any explanation?"],
    "engaging": ["quality", 'there is no way to test "engaging"', "What should visitors do that would show it is engaging?"],
    "basic": ["feature", 'what "basic" includes is not listed', 'Please list what the "basic" version must include.'],
    "advanced": ["feature", 'what "advanced" includes is not listed', 'Please list the "advanced" items you expect.'],
    "standard": ["feature", 'what "standard" includes is not listed', 'Please list what you expect as "standard".'],
    "etc": ["feature", "the list is open-ended", 'Can you list everything that "etc." covers?'],
    "affordable": ["budget", "no amount is given", "What budget range do you have in mind?"],
    "cheap": ["budget", "no amount is given", "What budget range do you have in mind?"],
    "quickly": ["deadline", "no date or milestone", "By which date do you need this?"],
    "quick": ["deadline", "no date or milestone", "By which date do you need this?"],
    "asap": ["deadline", "no date or milestone", '"ASAP" needs a date: what is the latest acceptable delivery date?'],
    "as soon as possible": ["deadline", "no date or milestone", "What is the latest acceptable delivery date?"],
    "soon": ["deadline", "no date or milestone", "By which date do you need this?"],
    "urgent": ["deadline", "urgency is stated without a date", "What is the date this must be ready by?"],
    "urgently": ["deadline", "urgency is stated without a date", "What is the date this must be ready by?"]
  };

  const CHAR_MAP = { "\u2018": "'", "\u2019": "'", "\u201a": "'", "\u2032": "'", "\u201c": '"', "\u201d": '"', "\u201e": '"', "\u2013": "-", "\u2014": "-", "\u00a0": " " };
  const NUMBER_WORDS = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10", eleven: "11", twelve: "12", fifteen: "15", twenty: "20", thirty: "30" };
  const NUM = "(?:\\d{1,4}|" + Object.keys(NUMBER_WORDS).join("|") + ")";
  const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
  const WEEKDAY = "(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)";
  const DURATION = `${NUM}[\\s-]+(?:working\\s+|business\\s+|calendar\\s+)?(?:hour|day|week|month)s?`;
  const CONCRETE_DATE = new RegExp(`\\b(?:\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}(?:,?\\s+\\d{4})?|${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}|${WEEKDAY}|end\\s+of\\s+(?:the\\s+|this\\s+|next\\s+)?(?:month|year|${MONTH})|${DURATION})\\b`, "i");
  const APPROX_RE = new RegExp(`\\b(?:about|around|approximately|approx\\.?|roughly)\\b|${NUM}\\s*(?:-|to|or)\\s*${NUM}\\b|\\b${NUM}\\+`, "i");
  const HAS_NUMBER_RE = new RegExp(`\\b${NUM}\\b|\\d|\\bsingle\\b`, "i");
  const LOOSE_QTY_RE = /\b(few|several|some|many|multiple|couple|various)\b/i;
  const OWNER_RE = /\b(we|we'll|we've|i|i'll|i've|our|my|client|you|you'll|your|team|freelancer|developer|designer|agency)\b/i;
  const HOSTING_SPEC_RE = /\b(netlify|vercel|aws|azure|gcp|google cloud|hostinger|godaddy|bluehost|render|heroku|firebase|github pages|digitalocean|we|we'll|our|my|you|you'll|your|already)\b|\w+\.(?:com|in|org|net)\b/i;
  const TESTABLE_RE = /\d|\b(can|passes?|approve[sd]?|sign[s\s-]*off|loads?|works? on|matches?|receives?|sends?)\b/i;
  const HEDGE_RE = /\b(maybe|might|possibly|perhaps|probably|optionally|optional|if possible|not sure|tbd|or something|we'll see|if we can|if budget allows|could)\b/i;
  const NEGATION_RE = /\b(no need for|no|not|without|skip|exclude|excluding|never|don'?t|do not|won'?t)\b(?!\s+(?:only|just|forget|miss))([^,.;!?\n]{0,30})$/i;
  const NEG_BREAK_RE = /\b(but|however|sure|worry|matter|than|forget|miss)\b/i;
  const BOUNDARY_RE = /[.!?;,\n]|\b(?:and|but)\b/gi;
  const VAGUE_RE = new RegExp("(?<![\\w-])(" + Object.keys(VAGUE_TERMS).sort((a, b) => b.length - a.length).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")(?![\\w-])", "gi");

  const DELIVERABLE_RE = /\b(?:(?<qual>portfolio|e-?commerce|business|company|restaurant|school|personal|mobile|android|ios|web|booking|landing)\s+)?(?<noun>web\s?site|web\s?app(?:lication)?|landing page|mobile app(?:lication)?|app(?:lication)?|online (?:store|shop)|logo|brochure|poster|flyer|banner|business cards?|brand(?:ing)? (?:identity|kit)|ui(?:\/ux)? design|prototype|wireframes?|portal|software|api|chat\s?bot|presentation|video|management system)\b/gi;

  const FEATURES = [
    ["Contact form", /(?<![\w-])(?:contact(?:\s+us)? form|enquiry form|inquiry form)(?![\w-])/gi],
    ["User login and accounts", /(?<![\w-])(?:log[\s-]?in|sign[\s-]?in|sign[\s-]?up|user accounts?|authentication|registration)(?![\w-])/gi],
    ["Online payments", /(?<![\w-])(?:online payments?|payment gateway|payments?|pay(?:ing)? online|checkout|upi|razorpay|stripe|paypal)(?![\w-])/gi],
    ["Shopping cart", /(?<![\w-])(?:shopping )?cart(?![\w-])/gi],
    ["Product catalogue", /(?<![\w-])(?:product (?:catalog(?:ue)?|list(?:ing)?s?|pages?)|catalog(?:ue)?)(?![\w-])/gi],
    ["Menu display", /(?<![\w-])(?:food |online )?menu(?: page)?(?![\w-])/gi],
    ["Search", /(?<![\w-])(?:search(?: bar| option| function)?)(?![\w-])/gi],
    ["Photo gallery", /(?<![\w-])(?:photo |image )?gallery(?![\w-])/gi],
    ["Blog", /(?<![\w-])(?:blog(?: section| page)?)(?![\w-])/gi],
    ["Admin panel", /(?<![\w-])(?:admin (?:panel|dashboard|area|login))(?![\w-])/gi],
    ["Dashboard", /(?<!admin )(?<![\w-])dashboard(?![\w-])/gi],
    ["Live chat", /(?<![\w-])(?:live chat|chat (?:feature|option|support|box)|in-app chat)(?![\w-])/gi],
    ["WhatsApp link", /(?<![\w-])(?:whats\s?app (?:button|link|integration|chat))(?![\w-])/gi],
    ["Booking / appointments", /(?<![\w-])(?:online )?(?:booking|appointment|reservation)s?(?: system| form)?(?![\w-])/gi],
    ["Newsletter sign-up", /(?<![\w-])newsletter(?![\w-])/gi],
    ["Map / location", /(?<![\w-])(?:google maps?|location map|map)(?![\w-])/gi],
    ["Multiple languages", /(?<![\w-])(?:multi[\s-]?lingual|multiple languages|(?:two|three|2|3) languages)(?![\w-])/gi],
    ["FAQ section", /(?<![\w-])faqs?(?![\w-])/gi],
    ["Analytics", /(?<![\w-])analytics(?![\w-])/gi],
    ["Dark mode", /(?<![\w-])dark mode(?![\w-])/gi],
    ["File upload", /(?<![\w-])(?:file|document|image) uploads?(?![\w-])/gi],
    ["Order tracking", /(?<![\w-])(?:order tracking|track (?:their |the )?orders?)(?![\w-])/gi],
    ["Inventory management", /(?<![\w-])(?:inventory|stock management)(?![\w-])/gi]
  ];

  const PAGE_COUNT_RE = new RegExp(`\\b(?:(?:about|around|approximately|roughly)\\s+)?(${NUM}(?:\\s*(?:-|to|or)\\s*${NUM})?\\+?|single|a few|few|several|some|many|multiple|a couple of)[\\s-]+(?:(?!days?\\b|weeks?\\b|months?\\b)[\\w-]+[\\s-]+){0,2}?(pages?|screens?|sections?|features|products|designs|concepts|slides)\\b`, "gi");
  const NAMED_PAGES_RE = /\b((?:home|about(?: us)?|services?|contact(?: us)?|products?|pricing|gallery|blog|portfolio|team|menu|faq)(?:\s*(?:,|and|&|, and)\s*(?:home|about(?: us)?|services?|contact(?: us)?|products?|pricing|gallery|blog|portfolio|team|menu|faq))+\s+pages)\b/gi;
  const SINGLE_PAGE_NAME_RE = /\b((?:home|about(?: us)?|services|contact(?: us)?|pricing|portfolio|team)\s+page)\b/gi;

  const DEADLINE_RES = [
    new RegExp(`\\b(?:by|before|on or before|due(?: on| by)?|deadline(?: is| of|:)?|launch(?:ing)? on|ready (?:by|on)|needed (?:by|on))\\s+(?:the\\s+|next\\s+|this\\s+|coming\\s+)?${CONCRETE_DATE.source}`, "gi"),
    new RegExp(`\\b(?:within|in|after)\\s+(?:the\\s+next\\s+|about\\s+|around\\s+)?${DURATION}\\b`, "gi"),
    new RegExp(`\\b(?:deadline|timeline)\\s+(?:is|of|:)?\\s*(?:about\\s+|around\\s+)?${DURATION}\\b`, "gi"),
    new RegExp(`\\b${DURATION}\\s+(?:deadline|timeline|from now|time)\\b`, "gi"),
    new RegExp(`\\b(?:by|before)\\s+(?:next\\s+|this\\s+)?(?:week|month|year|${MONTH})\\b`, "gi"),
    new RegExp(`\\b(?:next (?:week|month)|this (?:week|month)|in a few (?:days|weeks|months)|in a couple of (?:days|weeks))\\b`, "gi")
  ];

  const CONTENT_RES = [
    /\b(?:we|i|you|client|our team|your team|my team)(?:\s+|['\u2019](?:ll|ve)\s+)(?:(?:will|would|can|shall|should|must|need to|have to|already|also|to)\s+){0,3}(?:provide|supply|send|give|share|write|create|prepare|have|handle|upload)s?\b[^.!?;,\n]{0,60}?\b(?:content|text|copy(?:writing)?|images|photos?|photographs|pictures|videos?|logo|material|product details|descriptions)\b/gi,
    /\b(?:content|text|copy(?:writing)?|images|photos?|photographs|pictures|videos?|logo|material|product details|descriptions)\b[^.!?;,\n]{0,30}?\b(?:will be|would be|to be|is|are)\s+(?:provided|supplied|sent|given|shared|written|prepared|ready)(?:\s+(?:by|from)\s+(?:us|me|you|the client|our team|your team))?/gi
  ];

  const CLAUSE_PATTERNS = [
    ["budget", "Budget", /(?:\bbudget\b[^.!?;\n]{0,30}?)?(?:\u20b9|\$|\u20ac|\u00a3|\brs\.?|\binr\b|\busd\b)\s?\d[\d,]*(?:\.\d+)?\s?(?:k\b|lakhs?\b|thousand\b)?|\bbudget\s+(?:is|of|:)?\s*(?:about\s+|around\s+)?\d[\d,]*\s?(?:k\b|lakhs?\b|thousand\b|rupees\b|dollars\b)?|\b(?:limited|tight|small) budget\b/gi],
    ["constraint", "Technology to use", /\b(?:us(?:e|ing)|built (?:with|in|on)|made (?:with|in)|in|on)\s+(?:wordpress|shopify|wix|react(?: native)?|flutter|django|laravel|php|angular|vue|node(?:\.js)?|webflow)\b/gi],
    ["constraint", "Works on mobile and other devices", /\b(?:mobile[\s-](?:friendly|responsive)|responsive|(?:work|works|working|run|open)s? (?:well )?on (?:all )?(?:mobiles?|phones?|android|ios|iphones?|tablets?|desktops?|all devices)(?:(?: and | & |, )(?:mobiles?|phones?|android|ios|tablets?|desktops?))*)\b/gi],
    ["constraint", "Brand rules to follow", /\b(?:our |use (?:our |the )?)?(?:brand (?:colou?rs?|guidelines?|guide)|existing (?:logo|branding|colou?rs?))\b/gi],
    ["dependency", "Depends on another step", /\b(?:depends on|dependent on|waiting (?:for|on)|once (?:we|the|our)|after (?:we|the|our)|only after)\b[^.!?;,\n]{3,80}/gi],
    ["acceptance", "Completion condition", /\b(?:(?:considered |counts as )?(?:done|complete|finished) (?:when|once|if)|acceptance criteria|sign[\s-]?off|(?:must|should) (?:load|open)s? (?:in|within|under)|(?:should|must) not take (?:more|longer) than)\b[^.!?;,\n]{0,100}/gi],
    ["hosting", "Hosting / domain", /(?:\b(?:we|i|you)(?:\s+|['\u2019](?:ll|ve)\s+)(?:(?:will|already|also)\s+)?(?:have|handle|manage|take care of|buy|provide|arrange)\s+(?:a |the |our |my )?)?\b(?:web\s?hosting|hosting|hosted on [\w.]+|host it(?: on [\w.]+)?|domain(?: name)?|deploy(?:ment|ed)?(?: (?:on|to) [\w.]+)?)\b(?:\s+(?:is |will be )?(?:already )?(?:ready|bought|purchased|included|on [\w.]+))?/gi],
    ["responsibility", "Ongoing responsibility", /\b(?:maintenance|maintain(?:ing)? (?:it|the \w+)|after[\s-]launch support|ongoing support|monthly updates)\b/gi],
    ["design", "Design reference", /(?:\b(?:similar to|same style as|looks? like|inspired by)\s+(?:https?:\/\/\S+|[\w-]+\.(?:com|in|org)\b)|\b(?:colou?rs?|theme)\s*(?:should be|is|:)?\s*(?:blue|red|green|black|white|yellow|orange|purple|pink|dark|light|#[0-9a-f]{3,6})(?:\s+and\s+\w+)?)/gi]
  ];

  function hashId(...parts) {
    const str = parts.join("|");
    let h = 2166136261;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
  }

  function normKey(s) {
    return (s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  function normaliseWithMap(text) {
    const out = [];
    const pos = [];
    let prevSpace = false;
    for (let i = 0; i < text.length; i += 1) {
      let ch = CHAR_MAP[text[i]] || text[i];
      if (/\s/.test(ch)) {
        if (prevSpace) continue;
        ch = " ";
        prevSpace = true;
      } else {
        prevSpace = false;
      }
      const lower = ch.toLowerCase();
      for (let j = 0; j < lower.length; j += 1) {
        out.push(lower[j]);
        pos.push(i);
      }
    }
    return [out.join(""), pos];
  }

  function locateQuote(text, quote) {
    const needle = normaliseWithMap(quote || "")[0].trim();
    if (!needle || !/[a-z0-9]/i.test(needle)) return null;
    const [hay, positions] = normaliseWithMap(text || "");
    let from = 0;
    while (true) {
      const found = hay.indexOf(needle, from);
      if (found < 0) return null;
      const after = found + needle.length;
      const isAlnum = (c) => /[a-z0-9]/i.test(c || "");
      const okStart = found === 0 || !(isAlnum(hay[found - 1]) && isAlnum(needle[0]));
      const okEnd = after >= hay.length || !(isAlnum(hay[after]) && isAlnum(needle[needle.length - 1]));
      if (okStart && okEnd) {
        const start = positions[found];
        const end = positions[after - 1] + 1;
        return { text: text.slice(start, end), start, end };
      }
      from = found + 1;
    }
  }

  function numbersIn(s) {
    const low = (s || "").toLowerCase().replace(/(?<=\d),(?=\d)/g, "");
    const set = new Set();
    (low.match(/\d+/g) || []).forEach((n) => set.add(n.replace(/^0+/, "") || "0"));
    (low.match(/[a-z]+/g) || []).forEach((w) => { if (NUMBER_WORDS[w]) set.add(NUMBER_WORDS[w]); });
    if (/\bsingle\b/.test(low)) set.add("1");
    return set;
  }

  function unsupportedNumbers(req, ev) {
    const r = numbersIn(req);
    const e = numbersIn(ev);
    return [...r].filter((n) => !e.has(n));
  }

  function isNegated(text, start) {
    const before = text.slice(Math.max(0, start - 60), start).replace(/\u2019/g, "'");
    const m = before.match(NEGATION_RE);
    return Boolean(m && !NEG_BREAK_RE.test(m[2] || ""));
  }

  function sentenceOf(text, start, end) {
    const left = Math.max(text.lastIndexOf(".", start - 1), text.lastIndexOf("!", start - 1), text.lastIndexOf("?", start - 1), text.lastIndexOf("\n", start - 1));
    const rights = [text.indexOf(".", end), text.indexOf("!", end), text.indexOf("?", end), text.indexOf("\n", end)].filter((i) => i >= 0);
    const right = rights.length ? Math.min(...rights) : text.length;
    return text.slice(left + 1, right).trim();
  }

  function clauseOf(text, start, end) {
    BOUNDARY_RE.lastIndex = 0;
    let left = 0;
    let m;
    while ((m = BOUNDARY_RE.exec(text))) {
      if (m.index < start) left = m.index + m[0].length;
      else break;
    }
    BOUNDARY_RE.lastIndex = end;
    const after = BOUNDARY_RE.exec(text);
    const right = after ? after.index : text.length;
    return text.slice(left, right).trim();
  }

  function vagueTermsIn(text) {
    VAGUE_RE.lastIndex = 0;
    const hits = [];
    let m;
    while ((m = VAGUE_RE.exec(text || ""))) hits.push(m[1].toLowerCase());
    return hits;
  }

  function classify(field, requirement, evidenceText, clause, excluded) {
    if (excluded) return ["confirmed", "The request explicitly rules this out."];
    const wording = ["deadline", "design", "budget", "quality", "acceptance"].includes(field) ? `${requirement} ${evidenceText}` : requirement;
    const vague = vagueTermsIn(wording);
    if (field === "deadline") {
      if (!CONCRETE_DATE.test(evidenceText)) {
        const w = vague.length ? `"${vague[0]}"` : "The wording";
        return ["unclear", `${w} gives no date or milestone.`];
      }
      if (APPROX_RE.test(clause) || HEDGE_RE.test(clause.replace(/\u2019/g, "'"))) {
        return ["unclear", "The date is tentative or approximate."];
      }
      return ["confirmed", "A specific date or duration is stated."];
    }
    if (vague.length) return ["unclear", `"${vague[0]}": ${VAGUE_TERMS[vague[0]][1]}.`];
    if (HEDGE_RE.test(clause.replace(/\u2019/g, "'"))) return ["unclear", "The wording is tentative, so it is not yet a firm requirement."];
    if (field === "page_count") {
      if (LOOSE_QTY_RE.test(evidenceText) || !(HAS_NUMBER_RE.test(evidenceText) || evidenceText.includes(",") || / and /i.test(evidenceText))) {
        return ["unclear", "No exact number is given."];
      }
      if (APPROX_RE.test(clause)) return ["unclear", "The number is a range or an estimate."];
    } else if (field === "content_ownership" && !OWNER_RE.test(evidenceText.replace(/\u2019/g, "'"))) {
      return ["unclear", "Content is mentioned, but not who supplies it."];
    } else if (field === "design" && !/#[0-9a-f]{3,6}\b|https?:\/\/|brand (?:guide|guideline|colou?r)|figma|same as|colou?rs?/i.test(evidenceText)) {
      return ["unclear", "No reference, brand guide or colours are given."];
    } else if (field === "acceptance" && !TESTABLE_RE.test(evidenceText)) {
      return ["unclear", "There is no testable condition."];
    } else if (field === "hosting" && !HOSTING_SPEC_RE.test(evidenceText.replace(/\u2019/g, "'"))) {
      return ["unclear", "Hosting is mentioned, but not the provider or who pays and manages it."];
    } else if (field === "budget") {
      if (!/\d/.test(evidenceText)) return ["unclear", "No amount is given."];
      if (APPROX_RE.test(clause)) return ["unclear", "The amount is a range or an estimate."];
    } else if (field === "quality" && !/\d/.test(evidenceText)) {
      return ["unclear", "There is no measurable target."];
    }
    return ["confirmed", "Stated directly in the request."];
  }

  function extractCandidates(text) {
    const found = [];
    const push = (field, req, start, end, forceNoNeg) => {
      found.push({ field, requirement: req, start, end, excluded: forceNoNeg ? false : isNegated(text, start) });
    };

    DELIVERABLE_RE.lastIndex = 0;
    let m;
    while ((m = DELIVERABLE_RE.exec(text))) {
      const before = text.slice(Math.max(0, m.index - 12), m.index);
      if (/\b(our|my|existing)\s+$/i.test(before)) continue;
      let noun = m.groups.noun.toLowerCase().replace(/\s+/g, " ");
      noun = { "web site": "website", application: "app", "mobile application": "mobile app", "web application": "web app" }[noun] || noun;
      const qual = (m.groups.qual || "").toLowerCase();
      const label = [qual, noun].filter(Boolean).join(" ");
      push("deliverable", label.charAt(0).toUpperCase() + label.slice(1), m.index, m.index + m[0].length);
    }

    FEATURES.forEach(([name, re]) => {
      re.lastIndex = 0;
      while ((m = re.exec(text))) push("feature", name, m.index, m.index + m[0].length);
    });

    PAGE_COUNT_RE.lastIndex = 0;
    while ((m = PAGE_COUNT_RE.exec(text))) {
      const txt = m[0].replace(/\s+/g, " ");
      push("page_count", txt.charAt(0).toUpperCase() + txt.slice(1), m.index, m.index + m[0].length);
    }
    NAMED_PAGES_RE.lastIndex = 0;
    while ((m = NAMED_PAGES_RE.exec(text))) {
      push("page_count", "Named pages: " + m[1].replace(/\s+/g, " "), m.index, m.index + m[0].length);
    }
    if (!found.some((c) => c.field === "page_count")) {
      SINGLE_PAGE_NAME_RE.lastIndex = 0;
      while ((m = SINGLE_PAGE_NAME_RE.exec(text))) {
        const txt = m[1].replace(/\s+/g, " ");
        push("feature", txt.charAt(0).toUpperCase() + txt.slice(1), m.index, m.index + m[0].length);
      }
    }

    const taken = [];
    DEADLINE_RES.forEach((re) => {
      re.lastIndex = 0;
      while ((m = re.exec(text))) {
        const s = m.index;
        const e = s + m[0].length;
        if (taken.some(([a, b]) => s < b && a < e)) continue;
        taken.push([s, e]);
        push("deadline", "Timing: " + m[0].replace(/\s+/g, " "), s, e);
      }
    });

    CONTENT_RES.forEach((re) => {
      re.lastIndex = 0;
      while ((m = re.exec(text))) {
        const s = m.index;
        const e = s + m[0].length;
        if (found.some((c) => c.field === "content_ownership" && s < c.end && c.start < e)) continue;
        push("content_ownership", "Content: " + m[0].replace(/\s+/g, " "), s, e);
      }
    });

    CLAUSE_PATTERNS.forEach(([field, label, re]) => {
      re.lastIndex = 0;
      while ((m = re.exec(text))) {
        push(field, `${label}: ${m[0].replace(/\s+/g, " ")}`, m.index, m.index + m[0].length);
      }
    });

    VAGUE_RE.lastIndex = 0;
    while ((m = VAGUE_RE.exec(text))) {
      const term = m[1].toLowerCase();
      let field = VAGUE_TERMS[term][0];
      const before = text.slice(Math.max(0, m.index - 25), m.index).toLowerCase();
      if (term === "fast" && /\b(need|needs|want|deliver|done|finish|complete)\w*\b[^.]*$/.test(before)) field = "deadline";
      if (field === "deadline" && taken.some(([a, b]) => m.index >= a && m.index < b)) continue;
      push(field, `"${m[1]}"`, m.index, m.index + m[0].length, true);
    }

    return found.sort((a, b) => a.start - b.start || a.end - b.end);
  }

  function decisionText(item) {
    const state = item.decision && item.decision.state;
    const val = (item.decision && item.decision.value || "").trim();
    if (state === "agreed") return val || item.requirement;
    if (state === "deferred") return "Deferred" + (val ? `: ${val}` : "");
    return "To be confirmed";
  }

  function finish(text, rawItems, carried, engine, notice) {
    const activeNonMiss = rawItems.filter((i) => (!i.decision || i.decision.state !== "removed") && i.status !== "missing");
    const present = new Set(activeNonMiss.map((i) => i.field));
    if (present.has("dependency") || present.has("budget")) present.add("constraint");
    if (activeNonMiss.some((i) => i.field === "page_count" && i.requirement.startsWith("Named pages"))) present.add("feature");
    const deliverables = activeNonMiss.filter((i) => i.field === "deliverable" && !i.excluded);
    const needsHosting = !deliverables.length || deliverables.some((i) => /web|site|app|portal|software|platform|store|shop|dashboard|system|landing/i.test(i.requirement));
    const oldMiss = Object.fromEntries(rawItems.filter((i) => i.status === "missing").map((i) => [i.field, i]));
    const items = rawItems.filter((i) => i.status !== "missing");
    REQUIRED.forEach((f) => {
      if (!present.has(f) && (needsHosting || (f !== "hosting" && f !== "feature"))) {
        items.push(oldMiss[f] || {
          id: `missing-${f}`, field: f, status: "missing", source: "system",
          requirement: `${FIELD_LABELS[f]}: not provided`,
          explanation: "The request does not specify this.",
          question: MISSING_QUESTIONS[f],
          excluded: false,
          evidence: null,
          decision: { state: "pending", value: "", acceptance_check: "" }
        });
      }
    });
    const order = Object.keys(FIELD_LABELS);
    items.sort((a, b) => order.indexOf(a.field) - order.indexOf(b.field) || ((a.evidence ? a.evidence.start : 1e9) - (b.evidence ? b.evidence.start : 1e9)));

    // Conflicts
    const activeEv = items.filter((i) => i.evidence && i.decision.state !== "removed");
    const issues = [];
    const flag = (a, b, msg) => issues.push({
      id: "c-" + hashId("conflict", a.id, b.id),
      type: "conflict",
      message: msg,
      quotes: [sentenceOf(text, a.evidence.start, a.evidence.end).slice(0, 300), sentenceOf(text, b.evidence.start, b.evidence.end).slice(0, 300)],
      item_ids: [a.id, b.id],
      source: "rules"
    });

    const counts = {};
    activeEv.filter((i) => i.field === "page_count" && !i.excluded).forEach((item) => {
      const um = item.evidence.text.match(/(page|screen|section|feature|product|design|concept|slide)s?\b/i);
      const nums = [...numbersIn(item.evidence.text)];
      if (um && nums.length === 1) {
        const u = um[1].toLowerCase();
        (counts[u] = counts[u] || []).push([nums[0], item]);
      }
    });
    Object.entries(counts).forEach(([u, arr]) => {
      const [firstNum, firstItem] = arr[0];
      arr.slice(1).forEach(([n, other]) => {
        if (n !== firstNum) flag(firstItem, other, `Two different ${u} counts: ${firstNum} and ${n}. Which one is right?`);
      });
    });

    const dated = activeEv.filter((i) => i.field === "deadline" && CONCRETE_DATE.test(i.evidence.text));
    for (let i = 0; i < dated.length; i += 1) {
      for (let j = i + 1; j < dated.length; j += 1) {
        const da = (dated[i].evidence.text.match(CONCRETE_DATE) || [""])[0].toLowerCase();
        const db = (dated[j].evidence.text.match(CONCRETE_DATE) || [""])[0].toLowerCase();
        if (da !== db) flag(dated[i], dated[j], `Two different delivery dates or durations: "${da}" and "${db}". Confirm which binds delivery.`);
      }
    }

    ["feature", "deliverable"].forEach((f) => {
      const grp = activeEv.filter((i) => i.field === f);
      for (let i = 0; i < grp.length; i += 1) {
        for (let j = i + 1; j < grp.length; j += 1) {
          const sa = normKey(grp[i].requirement.replace(/^Excluded:\s*/i, ""));
          const sb = normKey(grp[j].requirement.replace(/^Excluded:\s*/i, ""));
          if (grp[i].excluded !== grp[j].excluded && sa === sb) {
            flag(grp[i], grp[j], `"${sa}" is both requested and ruled out.`);
          }
        }
      }
    });

    const wanted = activeEv.filter((i) => !i.excluded);
    const staticM = text.match(/\bstatic (?:web)?site\b/i);
    const dynamic = wanted.find((i) => ["User login and accounts", "Online payments", "Shopping cart", "Admin panel"].includes(i.requirement));
    if (staticM && dynamic) {
      const s = text.indexOf(staticM[0]);
      flag({ id: "static", evidence: { text: staticM[0], start: s, end: s + staticM[0].length } }, dynamic, `A static site is requested, but "${dynamic.requirement}" normally needs a backend.`);
    }

    const single = wanted.find((i) => i.field === "page_count" && numbersIn(i.evidence.text).size === 1 && numbersIn(i.evidence.text).has("1"));
    const named = wanted.find((i) => i.field === "page_count" && i.requirement.startsWith("Named pages"));
    if (single && named) flag(single, named, "A single page is requested, but several pages are named.");

    // Carry duplicate / unsupported / AI issues
    const activeIds = new Set(items.filter((i) => i.decision.state !== "removed").map((i) => i.id));
    carried.forEach((iss) => {
      if (iss.type === "unsupported" || (iss.item_ids || []).every((x) => activeIds.has(x))) {
        issues.push(iss);
      }
    });

    // Warnings
    const wantedNames = new Set(wanted.map((i) => i.requirement));
    if (wantedNames.has("Online payments")) issues.push({ id: "w-pay", type: "warning", message: "Payments usually need a gateway account, business verification and test time.", quotes: [], item_ids: [], source: "rules" });
    if (wantedNames.has("User login and accounts")) issues.push({ id: "w-auth", type: "warning", message: "Accounts add personal data: agree password reset, privacy and data storage.", quotes: [], item_ids: [], source: "rules" });

    // Deduplicate issues by id
    const uniqIssues = Object.values(Object.fromEntries(issues.map((i) => [i.id, i])));

    // Questions ranked transparently: score = 3*cost + 2*timing + 1*complexity (+1 conflict)
    const questions = [];
    items.forEach((item) => {
      if (item.decision.state === "agreed" || item.decision.state === "removed" || item.status === "confirmed") return;
      const [cost, timing, comp] = IMPACT[item.field] || [1, 1, 1];
      const score = WEIGHTS[0] * cost + WEIGHTS[1] * timing + WEIGHTS[2] * comp;
      let q = item.question;
      if (!q && item.evidence) {
        const v = vagueTermsIn(`${item.requirement} ${item.field === "deadline" ? item.evidence.text : ""}`);
        q = v.length ? VAGUE_TERMS[v[0]][2] : `You wrote "${item.evidence.text.slice(0, 150)}". Can you make this specific?`;
      }
      const highs = [["cost", cost], ["timing", timing], ["complexity", comp]].filter(([, v]) => v === 3).map(([k]) => k);
      const reason = `${item.explanation} Affects ${FIELD_LABELS[item.field].toLowerCase()}${highs.length ? `; high impact on ${highs.join(" and ")}` : ""}.`;
      questions.push({ item_id: item.id, field: item.field, question: q || MISSING_QUESTIONS[item.field] || "Can you clarify this?", reason, score, status: item.status });
    });

    const byId = Object.fromEntries(items.map((i) => [i.id, i]));
    uniqIssues.filter((i) => i.type === "conflict").forEach((iss) => {
      const f = (iss.item_ids || []).map((x) => byId[x] && byId[x].field).find(Boolean) || "other";
      const [c, t, x] = IMPACT.deliverable;
      questions.push({ item_id: iss.id, field: f, status: "conflict", question: `Please resolve: ${iss.message}`, reason: "Contradictory statements can change the whole scope.", score: WEIGHTS[0] * c + WEIGHTS[1] * t + WEIGHTS[2] * x + 1 });
    });
    questions.sort((a, b) => b.score - a.score || (a.status === "missing" ? -1 : 1) || a.field.localeCompare(b.field));

    // Readiness
    const conflictedIds = new Set(uniqIssues.filter((i) => i.type === "conflict").flatMap((i) => i.item_ids || []));
    const active = items.filter((i) => i.decision.state !== "removed");
    const dimensions = Object.keys(FIELD_LABELS)
      .filter((f) => REQUIRED.includes(f) || active.some((i) => i.field === f))
      .map((f) => {
        const grp = active.filter((i) => i.field === f);
        if (!grp.length) return null;
        let state = "open";
        if (grp.some((i) => conflictedIds.has(i.id))) state = "open";
        else if (grp.every((i) => i.decision.state === "agreed")) state = "agreed";
        else if (grp.every((i) => i.decision.state !== "deferred" && (i.status === "confirmed" || i.decision.state === "agreed"))) state = "stated";
        return { field: f, label: FIELD_LABELS[f], state, critical: CRITICAL.has(f) };
      })
      .filter(Boolean);

    const readiness = {
      dimensions,
      total: dimensions.length,
      agreed: dimensions.filter((d) => d.state === "agreed").length,
      stated: dimensions.filter((d) => d.state === "stated").length,
      open: dimensions.filter((d) => d.state === "open").length,
      critical_open: dimensions.filter((d) => d.state === "open" && d.critical).length
    };

    const traceability = items
      .filter((i) => i.decision.state !== "removed")
      .map((i) => ({
        item_id: i.id,
        source_phrase: i.evidence ? i.evidence.text : "(not in request)",
        requirement: i.requirement,
        decision: decisionText(i),
        acceptance_check: (i.decision.acceptance_check || "").trim() || "Not defined"
      }));

    return { items, issues: uniqIssues, questions, readiness, traceability, engine, notice };
  }

  function analyse(text, notice) {
    const map = {};
    const sentMap = {};
    extractCandidates(text).forEach((cand) => {
      const ev = { text: text.slice(cand.start, cand.end), start: cand.start, end: cand.end };
      const clause = clauseOf(text, cand.start, cand.end);
      const [status, explanation] = classify(cand.field, cand.requirement, ev.text, clause, cand.excluded);
      const req = cand.excluded ? `Excluded: ${cand.requirement}` : cand.requirement;
      const k = `${cand.field}|${normKey(cand.requirement)}|${cand.excluded}`;
      (sentMap[k] = sentMap[k] || new Set()).add(sentenceOf(text, cand.start, cand.end).toLowerCase());
      if (map[k]) {
        if (map[k].status === "unclear" && status === "confirmed") {
          map[k].status = status;
          map[k].evidence = ev;
          map[k].explanation = explanation;
        }
        return;
      }
      map[k] = {
        id: "r-" + hashId(cand.field, normKey(cand.requirement), cand.excluded),
        field: cand.field,
        requirement: req.slice(0, 300),
        status,
        evidence: ev,
        explanation,
        question: "",
        source: "rules",
        excluded: cand.excluded,
        decision: { state: "pending", value: "", acceptance_check: "" }
      };
    });

    let items = Object.values(map);
    const delivNames = new Set(items.filter((i) => i.field === "deliverable").map((i) => normKey(i.requirement)));
    if (["mobile app", "android app", "ios app", "web app"].some((x) => delivNames.has(x))) {
      items = items.filter((i) => !(i.field === "deliverable" && normKey(i.requirement) === "app"));
    }

    const dupIssues = [];
    Object.entries(sentMap).forEach(([k, sents]) => {
      if (k.startsWith("feature|") && sents.size > 1 && map[k]) {
        dupIssues.push({
          id: "dup-" + hashId("dup", k),
          type: "duplicate",
          item_ids: [map[k].id],
          quotes: [map[k].evidence.text],
          source: "rules",
          message: `"${map[k].requirement}" appears more than once. It is listed once; check both mentions mean the same thing.`
        });
      }
    });

    return finish(text, items, dupIssues, "rules", notice || "");
  }

  function review(text, items, carriedIssues) {
    const checked = [];
    const extra = [];
    const seen = new Set();
    (items || []).forEach((orig) => {
      if (seen.has(orig.id)) return;
      seen.add(orig.id);
      const item = JSON.parse(JSON.stringify(orig));
      if (item.status !== "missing") {
        const ev = item.evidence ? locateQuote(text, item.evidence.text) : null;
        if (!ev || unsupportedNumbers(item.requirement.replace(/^Excluded:\s*/i, ""), ev.text).length) {
          extra.push({
            id: "unsup-" + hashId(item.id),
            type: "unsupported",
            source: "rules",
            item_ids: [],
            quotes: item.evidence ? [item.evidence.text] : [],
            message: `"${item.requirement.slice(0, 180)}" has no matching evidence in the request and cannot become Confirmed.`
          });
          return;
        }
        const keepOld = item.evidence && text.slice(item.evidence.start, item.evidence.end) === ev.text;
        const finalEv = keepOld ? item.evidence : ev;
        const clause = clauseOf(text, finalEv.start, finalEv.end);
        const [st, why] = classify(item.field, item.requirement.replace(/^Excluded:\s*/i, ""), finalEv.text, clause, item.excluded);
        const strictest = (item.status === "unclear" || st === "unclear") ? "unclear" : "confirmed";
        if (strictest !== item.status) item.explanation = why;
        item.status = strictest;
        item.evidence = finalEv;
      } else {
        item.evidence = null;
      }
      if (item.decision.state === "agreed" && item.status !== "confirmed" && !(item.decision.value || "").trim()) {
        item.decision.state = "pending";
      }
      checked.push(item);
    });
    const carried = (carriedIssues || []).filter((i) => i.type === "duplicate" || i.type === "unsupported" || (i.type === "conflict" && i.source === "ai"));
    return finish(text, checked, [...carried, ...extra], "rules", "");
  }

  function copilot(question, analysis) {
    const q = (question || "").toLowerCase();
    const active = analysis.items.filter((i) => i.decision.state !== "removed");
    const desc = (i) => {
      if (i.status === "missing") return `${FIELD_LABELS[i.field] || i.field} is Missing: the request does not provide this.`;
      let s = `${i.requirement} is ${i.status.toUpperCase()} (source: "${i.evidence.text}"). ${i.explanation}`;
      if (i.decision.state === "agreed") s += ` Reviewer decision: ${decisionText(i)}.`;
      else if (i.decision.state === "deferred") s += " Deferred by reviewer.";
      return s;
    };
    const list = (arr, empty) => arr.length ? [arr.map((i) => `- ${desc(i)}`).join("\n"), arr.filter((i) => i.evidence).map((i) => i.evidence.text)] : [empty, []];

    if (/ask|next|question|clarify/.test(q)) {
      if (!analysis.questions.length) return { answer: "There are no open clarification questions.", quotes: [], engine: "rules", notice: "" };
      return { answer: "Ask these highest-impact questions first:\n" + analysis.questions.slice(0, 3).map((x, idx) => `${idx + 1}. ${x.question}`).join("\n"), quotes: [], engine: "rules", notice: "" };
    }
    if (/conflict|contradict/.test(q)) {
      const f = analysis.issues.filter((i) => i.type === "conflict");
      if (!f.length) return { answer: "No conflicts were detected by the rule check. Always verify the verbatim text yourself too.", quotes: [], engine: "rules", notice: "" };
      return { answer: f.map((i) => `- ${i.message}`).join("\n"), quotes: f.flatMap((i) => i.quotes || []), engine: "rules", notice: "" };
    }
    if (/ready|readiness|progress|status/.test(q)) {
      const r = analysis.readiness;
      return { answer: `${r.agreed} of ${r.total} scope areas agreed, ${r.stated} stated (awaiting human confirmation), ${r.open} open (${r.critical_open} critical).`, quotes: [], engine: "rules", notice: "" };
    }
    const topics = {
      deadline: /deadline|date|when|timeline|quickly|asap|delivery/,
      feature: /feature|function|login|payment|cart|form/,
      page_count: /how many|page|screen|count/,
      content_ownership: /content|text|images?|photos?|who (?:supplies|provides|writes)/,
      design: /design|look|style|modern|colou?r/,
      hosting: /host|domain|deploy|server/,
      acceptance: /done|accept|complete|finish/,
      budget: /budget|cost|price|pay/,
      deliverable: /deliver|hand(?:ed)? over|building/
    };
    const matched = Object.keys(topics).filter((k) => topics[k].test(q));
    for (const st of ["missing", "unclear", "confirmed"]) {
      if (q.includes(st)) {
        const [a, qs] = list(active.filter((i) => i.status === st && (!matched.length || matched.includes(i.field))), `No items are currently marked ${st}.`);
        return { answer: a, quotes: qs, engine: "rules", notice: "" };
      }
    }
    if (matched.length) {
      const [a, qs] = list(active.filter((i) => matched.includes(i.field)), `The request does not provide information about ${matched.map((t) => FIELD_LABELS[t].toLowerCase()).join(", ")}.`);
      return { answer: a, quotes: qs, engine: "rules", notice: "" };
    }
    return { answer: "Information not provided in the current request or verified analysis. Try asking: why an item is unclear, what is missing, what to ask the client next, or whether there are conflicts.", quotes: [], engine: "rules", notice: "" };
  }

  function buildBrief(title, text, analysis, meta) {
    const clean = (v) => String(v || "").replace(/\s+/g, " ").replace(/\|/g, "\\|").trim();
    const active = analysis.items.filter((i) => i.decision.state !== "removed");
    const removed = analysis.items.filter((i) => i.decision.state === "removed");
    const agreed = active.filter((i) => i.decision.state === "agreed");
    const stated = active.filter((i) => i.decision.state === "pending" && i.status === "confirmed");
    const open = active.filter((i) => !agreed.includes(i) && !stated.includes(i));
    const humanEdited = analysis.items.filter((i) => i._edited);
    const deferred = active.filter((i) => i.decision.state === "deferred");
    const r = analysis.readiness;
    const statusLabel = agreed.length > 0 && r.open === 0 ? "Reviewed — confirm with client" : "Draft — human review required";
    const dateStr = (meta && meta.date) || new Date().toISOString().slice(0, 10);
    const version = (meta && meta.version) || "v1.0-draft";

    const bullet = (i) => {
      const lbl = FIELD_LABELS[i.field] || i.field;
      const src = i.evidence ? ` (source: "${clean(i.evidence.text)}")` : " (not in the request)";
      if (i.decision.state === "agreed") return `- **${lbl}:** ${clean(decisionText(i))}${src} [HUMAN CONFIRMED]`;
      if (stated.includes(i)) return `- **${lbl}:** ${clean(i.requirement)}${src} [EVIDENCE VERIFIED — awaiting confirmation]`;
      const note = i.decision.state === "deferred" ? ` [DEFERRED: ${clean(i.decision.value)}]` : "";
      return `- **${lbl}:** ${clean(i.requirement)}${src} **[${i.status.toUpperCase()} — To be confirmed]**${note}`;
    };

    const clientLines = analysis.questions.length
      ? ["Hello, before we commit to the work we need to settle a few points:", "", ...analysis.questions.map((q, idx) => `${idx + 1}. ${clean(q.question)}`), "", "Short answers are fine. Thank you."]
      : ["Hello, please review the attached scope draft and let us know if anything is wrong or missing."];

    const checklist = active
      .filter((i) => ["deliverable", "feature", "page_count"].includes(i.field) && !i.excluded && i.status !== "missing")
      .map((i) => `${FIELD_LABELS[i.field]}: ${clean(i.decision.state === "agreed" ? decisionText(i) : i.requirement)}${agreed.includes(i) ? "" : " (to be confirmed)"}`);

    const md = [
      `# ${clean(title) || "Project scope draft"}`,
      "",
      `**Status:** ${statusLabel}`,
      `**Analysis date:** ${dateStr}  |  **Draft version:** ${version}`,
      "",
      "> Draft — human review required. This document is not an approved contract, quote or guaranteed project plan.",
      "",
      "## Original request (preserved unchanged)",
      "",
      "```text",
      text,
      "```",
      "",
      "## Agreed by reviewer",
      "",
      ...(agreed.length ? agreed.map(bullet) : ["Nothing has been agreed yet."]),
      "",
      "## Stated in request (awaiting human confirmation)",
      "",
      ...(stated.length ? stated.map(bullet) : ["None."]),
      "",
      "## Unresolved — Unclear or Missing (to be confirmed)",
      "",
      ...(open.length ? open.map(bullet) : ["None."]),
      "",
      "## Conflicts, duplicates & unsupported-claim flags",
      "",
      ...(analysis.issues.length ? analysis.issues.map((i) => `- **${i.type.toUpperCase()}:** ${clean(i.message)}${(i.quotes || []).map((q) => ` ["${clean(q)}"]`).join("")}`) : ["No flags raised."]),
      "",
      "## Prioritised clarification queue",
      "",
      ...(analysis.questions.length ? analysis.questions.map((q, idx) => `${idx + 1}. **[Score ${q.score} · ${q.status.toUpperCase()}]** ${clean(q.question)}\n   - *Impact:* ${clean(q.reason)}`) : ["No open questions."]),
      "",
      "## Human review actions log",
      "",
      `- Edited items: ${humanEdited.length}`,
      `- Confirmed items: ${agreed.length}`,
      `- Deferred items: ${deferred.length}`,
      `- Removed items: ${removed.length}${removed.length ? " (" + removed.map((i) => clean(i.requirement)).join("; ") + ")" : ""}`,
      "",
      "## Deliverables checklist",
      "",
      ...(checklist.length ? checklist.map((c) => `- [ ] ${c}`) : ["No deliverables extracted yet."]),
      "",
      "## Traceability (source phrase → requirement → decision → acceptance check)",
      "",
      "| Source phrase | Requirement | Decision | Acceptance check |",
      "|---|---|---|---|",
      ...analysis.traceability.map((t) => `| ${clean(t.source_phrase)} | ${clean(t.requirement)} | ${clean(t.decision)} | ${clean(t.acceptance_check)} |`),
      "",
      "## Readiness summary",
      "",
      `${r.agreed} of ${r.total} scope areas agreed, ${r.stated} stated (unapproved), ${r.open} open (${r.critical_open} critical).`
    ].join("\n");

    return { markdown: md, client_message: clientLines.join("\n"), checklist, statusLabel };
  }

  app.modules.workbenchEngine = {
    FIELD_LABELS,
    IMPACT,
    WEIGHTS,
    locateQuote,
    unsupportedNumbers,
    analyse,
    review,
    copilot,
    buildBrief
  };
})(window);
