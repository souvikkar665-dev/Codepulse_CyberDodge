/* 24-guide-brain.js — understands everyday phrasing and picks the guide's answer.
   No network and no page access, so it works offline and can be tested with node.
   Source links are fixed here on purpose: the guide never invents a link, and AI replies cannot add one. */
(function (root) {
  "use strict";

  /* ---------- Checked sources (opened and read while building, December 2026) ---------- */
  const SOURCES = {
    pmiScope: { title: "PMI: scope creep on the rise (2018)", url: "https://www.pmi.org/learning/library/scope-creep-rising-11308",
      fact: "PMI's 2018 Pulse of the Profession reported that 52 percent of projects had scope creep, up from 43 percent five years earlier." },
    pmiReq: { title: "PMI: requirements management survey (2014)", url: "https://www.pmi.org/learning/library/requirements-management-survey-13449",
      fact: "PMI found that nearly half of unsuccessful projects miss their goals because of poor requirements management." },
    napire: { title: "Méndez Fernández et al.: Naming the Pain in Requirements Engineering", url: "https://arxiv.org/abs/1611.10288",
      fact: "In a survey covering 228 companies, incomplete or hidden requirements were the most cited problem, named by 48 percent." },
    nasaCost: { title: "NASA: error cost escalation through the project life cycle", url: "https://ntrs.nasa.gov/citations/20100036670",
      fact: "A NASA study of its own kind of systems found a requirements error costing 1 unit to fix early can cost 3 to 8 units at design, and far more later." },
    nasaGood: { title: "NASA: how to write a good requirement", url: "https://www.nasa.gov/reference/appendix-c-how-to-write-a-good-requirement",
      fact: "NASA's checklist says to avoid ambiguous or unverifiable wording, such as “etc.”, “flexible”, “easy” or “fast”." },
    iso: { title: "ISO/IEC/IEEE 29148: requirements engineering", url: "https://www.iso.org/standard/72089.html",
      fact: "ISO/IEC/IEEE 29148 is the international standard for requirements engineering." },
    nist: { title: "NIST AI 600-1: Generative AI risk profile", url: "https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.600-1.pdf",
      fact: "NIST's generative AI profile lists confabulation, meaning confidently stated false content, as a risk to manage." },
    scrum: { title: "The Scrum Guide: Definition of Done", url: "https://scrumguides.org/scrum-guide.html",
      fact: "The Scrum Guide describes a shared Definition of Done that work must meet before it counts as complete." },
    owasp: { title: "OWASP: HTML5 security cheat sheet", url: "https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html",
      fact: "OWASP advises against keeping sensitive information in browser local storage." },
    speech: { title: "MDN: using the Web Speech API", url: "https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API",
      fact: "MDN notes that browser speech recognition by default sends your audio to a web service." },
    wcag: { title: "W3C: Web Content Accessibility Guidelines 2.2", url: "https://www.w3.org/TR/WCAG22/",
      fact: "WCAG 2.2 is the W3C's current recommendation for accessible web content." },
    fastapi: { title: "FastAPI documentation", url: "https://fastapi.tiangolo.com", fact: "FastAPI is the Python web framework the backend uses." },
    pydantic: { title: "Pydantic documentation", url: "https://docs.pydantic.dev", fact: "Pydantic validates the data the backend receives." }
  };

  /* ---------- Intents ----------
     re: strong patterns (checked against normalised text). ex: example phrasings for fuzzy matching.
     fixed: always use this answer, even when an AI service is on. */
  const I = [];
  function intent(id, o) { o.id = id; I.push(o); }

  intent("identity", { fixed: true, p: 3, go: "origin", src: ["pmiScope"],
    a: "BriefReady is Team CyberDodge's project. It turns one informal client request into an editable scope draft, with every requirement linked to the client's own words. AI suggests, rule checks verify, and you decide.",
    more: "The idea is simple: most rework starts with a vague message. BriefReady pulls out requirements, shows what is confirmed, unclear or missing, ranks the questions to ask the client, and exports a traceable draft before work starts.",
    re: [/\bwhat (is|are) (this|that|it|brief ?ready|synthopsis|the app|app|your (app|initiative|idea))\b/, /\b(tell|explain|describe|introduce|brief)\b.*\b(brief ?ready|synthopsis|app|initiative|idea|this|yourselves)\b/, /\bwhat('s| is)? (this|the) (all )?about\b/, /\b(about|overview of|summary of|summari[sz]e) (this|the app|app|brief ?ready|synthopsis|initiative|it)\b/, /^(brief ?ready|synthopsis)$/, /\bpurpose\b/, /\b(motive|motto|vision|mission)\b/, /\bwhat (is it |exactly )?(that )?you( guys| people| all)? (are|r) doing\b/, /\bwhat (is|was) (the )?(main )?(idea|concept|motive|motto|vision|mission)\b/],
    ex: ["what is this", "what is briefready", "tell me about your project", "explain this app", "what is your initiative", "give me an overview", "what is the idea behind this", "what is this website for", "introduce the project", "what have you made here"] });

  intent("capabilities", { fixed: true, p: 4, go: "cognition",
    a: "Here is what BriefReady does. It reads one client request, extracts deliverables and limits, checks every quote against the original, marks each item Confirmed, Unclear or Missing, flags vague words and conflicts, ranks questions for the client, and exports a scope draft. As your guide, I explain any of this and take you to the right section.",
    more: "In practice: paste the request in 02 Cognition, check evidence and questions in 03 Signals, then edit, confirm and download the draft in 04 Archive. You can also ask me for sources behind the idea.",
    re: [/\bwhat (all |else |exactly |actually |basically )?(can|could|do|does|will|would) (you|it|this|this app|the app|app|brief ?ready|synthopsis)( \w+)? (do|perform|offer|provide|deliver|handle|accomplish|achieve)\b/, /\bwhat (you|it|this|app) (perform|do|does|offer|provide|deliver)s?\b/, /\bwhat (do|does|can) (you|it|this|app) (basically |actually |mainly |exactly |really )?(perform|do|offer|provide)\b/, /\b(your|its|app|main|key|core) (features?|functions?|capabilit(y|ies)|functionalit(y|ies)|services?|work|job|role|tasks?)\b/, /\b(features|capabilities|functionalit(y|ies)|services)\b/, /\bhow (can|could|do|will) (you|it|this) help\b/, /\bwhat (can|could) i (do|use (this|it) for|ask( you)?)\b/, /\bwhat (are )?you (capable of|good (for|at))\b/, /^(help|help me|menu|options)$/, /\b(anything|something) else\b/, /\bkya (kar\w*|hai)\b/],
    ex: ["what can you do", "what do you perform basically", "what are your features", "how can you help me", "what is your job", "what services do you provide", "what tasks can this handle", "what are you capable of", "what all you offer", "list the functions"] });

  intent("who", { fixed: true, p: 5,
    a: "I am the BriefReady guide, a built-in assistant for this project, not a person. I answer questions about the app, project scoping and the sources behind the idea, by text or voice.",
    re: [/\bwho are you\b/, /\bare you (a |an )?(real |actual )?(human|person|bot|robot|ai|chat ?bot|machine)\b/, /\bwhat are you$/, /\b(your name|what should i call you)\b/, /\bintroduce yourself\b/],
    ex: ["who are you", "are you a bot", "what is your name", "am i talking to a human"] });

  intent("problem", { p: 3, go: "origin", src: ["pmiScope", "napire", "pmiReq"],
    a: "We target a real problem: a client sends a short, vague message, work starts, and gaps in deliverables, counts, content, deadline or the meaning of done surface later as rework. BriefReady makes those gaps visible before work begins.",
    more: "Published research supports the problem: PMI reports scope creep in about half of projects, and a multi-company survey found incomplete or hidden requirements to be the most cited difficulty.",
    re: [/\bproblem\b/, /\bwhy (did you|was|is) (this |it |brief ?ready )?(make|made|build|built|create|created|develop|developed|needed|need|important|necessary)\b/, /\bwhy (do|would) (we|i|people|anyone|someone) need\b/, /\b(pain ?point|challenge (you|it) solve)\b/, /\bwhat (do|does) (you|it|this) solve\b/],
    ex: ["what problem does this solve", "why did you build this", "why is this needed", "what issue are you addressing", "motivation behind the project"] });

  intent("benefit", { p: 3, go: "origin", src: ["pmiReq"],
    a: "You get a shared, checked scope before work starts: fewer assumptions, clear questions for the client, a record of which words support each requirement, and an acceptance check for what done means.",
    re: [/\b(benefit|advantage|usefulness|impact|worth)\b/, /\bwhy (should|would) (i|we|anyone|someone|they) (use|choose|try|pick)\b/, /\bhow (is|will) (this|it) (be )?(useful|helpful)\b/, /\bwhat (do|will) (i|we) (get|gain)\b/, /\bsave (time|money)\b/],
    ex: ["why should i use this", "what are the benefits", "how is it useful", "how will it help my business", "what is the value"] });

  intent("unique", { p: 4, src: ["nist"],
    a: "The difference is proof. A general chatbot can summarise a request and add things the client never said. BriefReady accepts a claim as confirmed only when the quoted words really exist in the request, keeps unclear and missing items visible, and leaves every decision to a person.",
    re: [/\b(different|difference|unique|special|innovative|innovation|novel|usp|stand ?out)\b.*\b(from|this|it|app|you|brief ?ready|project|about)\b/, /\b(chat ?gpt|gemini|copilot from|claude|other (tools?|apps?)|competitors?|alternatives?|existing (tools?|solutions?))\b/, /\b(unique|usp|innovation|special)\b/, /\bwhy not (just )?use\b/, /\bbetter than\b/],
    ex: ["how is this different from chatgpt", "what makes it unique", "who are your competitors", "why not just use a chatbot", "what is new in your idea"] });

  intent("users", { p: 3,
    a: "It is for freelancers, small software teams, designers and agencies, and their clients: anyone who needs an agreed scope before starting work.",
    re: [/\bwho (is|are) (this|it|app|brief ?ready)( \w+)? for\b/, /\bwho (can|should|would|will) use\b/, /\b(target|intended) (audience|users?|customers?|market)\b/, /\bfreelanc|\bagenc(y|ies)\b/, /\bis (this|it) for (me|students|developers|designers|clients)\b/],
    ex: ["who is it for", "who can use this", "target audience", "can freelancers use it", "is this for small teams"] });

  intent("team", { fixed: true, p: 6,
    a: "BriefReady is built by Team CyberDodge: Debangshu Mondal, team lead; Souvik Kar, frontend; Anwesha Dutta, AI and backend; and Arupom Das, research and testing.",
    re: [/\b(team|cyber ?dodge|debangshu|souvik|anwesha|arupom)\b/, /\bwho (has |have )?(made|built|created|developed|designed|coded|owns|is behind|are behind)\b/, /\b(your|the) (developers?|creators?|makers?|founders?|members?)\b/],
    ex: ["who made this", "tell me about your team", "who are the developers", "who is behind this project", "team members"] });

  intent("start", { p: 3, go: "cognition",
    a: "Start in 02 Cognition: paste one client request, or load a sample, and press Analyse request. Then check the evidence in 03 Signals, and finish your draft in 04 Archive.",
    re: [/\bhow (do|can|should|to)( i| we)? (start|begin|use|work with|analy[sz]e|operate)\b/, /\b(get(ting)? started|guide me|walk me through|steps? to|first step|what do i do|where do i (start|begin|paste))\b/, /\bhow to use\b/, /\b(tutorial|instructions?|user ?guide)\b/],
    ex: ["how do i start", "how to use this", "guide me through it", "what should i do first", "where do i paste the request"] });

  intent("how", { p: 3, go: "signals", src: ["iso"],
    a: "Four steps. First, your text is kept exactly as written. Second, AI or built-in rules propose requirements. Third, a rule check confirms each quoted phrase exists in the original and flags vague words, gaps, duplicates and conflicts. Fourth, you edit and confirm before exporting.",
    re: [/\bhow (does|do|will) (this|it|the app|app|brief ?ready|the system) (actually |really |basically )?(work|function|operate)\b/, /\b(work ?flow|pipeline|architecture|process|mechanism|algorithm|methodology|under the hood)\b/, /\bhow (is|are) (the )?requirements? (extracted|found|detected)\b/],
    ex: ["how does it work", "explain the workflow", "what happens when i click analyse", "what is the process inside", "how are requirements extracted"] });

  intent("statuses", { p: 5, go: "signals",
    a: "Confirmed means stated clearly, with a matching phrase from the request. Unclear means mentioned but not defined. Missing means the request never says it.",
    re: [/\b(confirmed|unclear|missing)\b.*\b(mean|means|status|label|difference)\b/, /\b(mean|meaning)\b.*\b(confirmed|unclear|missing)\b/, /\bstatus(es)?\b/, /\bwhat (is|does) (a )?(confirmed|unclear|missing)\b/, /\bconfirmed.*unclear\b/, /\b(labels?|colou?rs?) (mean|meaning)\b/],
    ex: ["what do confirmed unclear and missing mean", "what are the statuses", "why is something marked unclear"] });

  intent("evidence", { p: 4, go: "signals", src: ["nist"],
    a: "The evidence gate checks that every quoted phrase really appears in your original request. Claims without a real quote are never confirmed, and added numbers are rejected. It proves the words exist, not that they were understood, so you still review.",
    re: [/\b(evidence|quotes?|quotation)\b/, /\bverif(y|ies|ied|ication)\b/, /\bhallucinat|\binvent(s|ed|ing)?\b|\bmake(s)? (things |stuff )?up\b|\bfake\b/, /\bhow (do|can) (i|we) (know|trust)\b/, /\bgate test\b/],
    ex: ["how do you verify requirements", "does the ai make things up", "what is the evidence gate", "how can i trust the result"] });

  intent("accuracy", { p: 5, src: ["nist"],
    a: "I will be straight with you: we claim no accuracy percentage, and no independent study has measured BriefReady. What it guarantees is narrower: confirmed quotes exist word for word. The rules read English, match known phrases and can miss things, so a person must review the draft.",
    re: [/\b(accura(te|cy)|reliab|precision|error rate|success rate|guarantee|mistakes?|wrong (answer|result))\b/, /\bcan (this|it) be wrong\b/, /\b(limitations?|limits?|drawbacks?|weakness(es)?|disadvantages?|cons|shortcomings?)\b/, /\bwhat (can|does|will)('?t| not| cannot) (it|this|you) (not )?do\b/, /\bcan (we|i) (rely|trust)\b/],
    ex: ["how accurate is it", "what are the limitations", "can it make mistakes", "is it reliable", "what can it not do"] });

  intent("conflicts", { p: 4, go: "signals",
    a: "Contradictions and duplicates are flagged in 03 Signals. Both statements are shown side by side and you decide which one is right. Common cases such as counts, dates and ruled-out features are covered, not every possible one.",
    re: [/\b(conflict|contradict\w*|duplicates?|inconsisten\w*|flags?|flagged)\b/],
    ex: ["how are conflicts detected", "what if the client says two different things", "what are flags"] });

  intent("vague", { p: 4, go: "signals", src: ["nasaGood"],
    a: "Words like “modern” or “quickly” cannot be tested, so BriefReady flags them as unclear and suggests a question for the client that turns them into something you can check.",
    re: [/\b(vague|ambigu\w*|unspecific|not specific)\b/, /\bunclear (words?|terms?|language|request)\b/],
    ex: ["how do you handle vague words", "what about ambiguous requests"] });

  intent("queue", { p: 4, go: "signals",
    a: "The Clarification Queue ranks open questions by score: 3 times cost, plus 2 times timing, plus complexity, with one extra point for conflicts. Copy client message in 04 Archive copies the questions for your client.",
    re: [/\b(clarif\w*|queue|priorit\w*|rank\w*|score formula|scoring)\b/, /\bquestions? (for|to) (the )?client\b/, /\bwhat (should|do) i ask (the |my )?client\b/, /\bcopy (the )?client message\b/],
    ex: ["how are questions ranked", "what should i ask the client", "what is the clarification queue"] });

  intent("copilot", { p: 6, go: "signals",
    a: "Scope Copilot, in 03 Signals, answers questions using only your current request and its evidence. If the request does not contain the answer, it says so.",
    re: [/\bco ?pilot\b/], ex: ["what is scope copilot"] });

  intent("export", { p: 4, go: "archive",
    a: "In 04 Archive you can preview the report, copy its content, download it as Markdown, or use Save as PDF, which opens the print dialog. It stays labelled as a draft for human review.",
    re: [/\b(export|download|pdf|print|share)\b/, /\b(save|get|copy|preview) (the |a |my )?(report|draft|brief|output|result)\b/, /\breport\b/],
    ex: ["how do i download the report", "can i export it", "can i share the draft", "what format is the report"] });

  intent("draft", { p: 3, go: "archive",
    a: "04 Archive holds the editable scope draft. You can edit, confirm or defer items, and see the question list, the readiness breakdown and traceability from source phrase to acceptance check.",
    re: [/\b(edit|change|modify|confirm|defer)\b.*\b(draft|item|requirement|scope)\b/, /\b(readiness|traceab\w*|trace matrix|archive|scope draft)\b/],
    ex: ["can i edit the requirements", "what is readiness", "what is traceability"] });

  intent("sample", { p: 4, go: "cognition",
    a: "In 02 Cognition, pick the Vague, Conflicting or Detailed sample, then press Analyse request.",
    re: [/\b(samples?|examples?|demo|try (it|this)|test (it|this|data))\b/],
    ex: ["show me an example", "do you have a demo", "can i try it"] });

  intent("price", { p: 5,
    a: "No price is listed for the app. BriefReady also does not price client work, predict timelines or write contracts: it helps you agree the scope first.",
    re: [/\b(price|pricing|cost of (the |this )?app|how much (is|does|for)|is (it|this) free|subscription|charges?|fees?|paid|buy|purchase)\b/, /\b(contract|quotation price|estimate (my|the) (cost|time))\b/],
    ex: ["how much does it cost", "is it free", "can it write a contract", "will it estimate my price"] });

  intent("offline", { p: 5,
    a: "Yes. Without AI or a server, built-in rules in your browser still analyse requests. AI extraction needs the backend running with an API key in the env file.",
    re: [/\b(offline|without (the )?(internet|ai|server|api|backend)|no (internet|ai))\b/],
    ex: ["does it work offline", "can i use it without internet"] });

  intent("ai", { p: 2, src: ["nist"],
    a: "AI only proposes candidate requirements. Rule checks verify the evidence and a human decides what is agreed. It works with OpenAI-compatible services such as Gemini or Groq, and without any AI it falls back to built-in rules.",
    re: [/\b(ai|artificial intelligence|llm|machine learning|which model|language model)\b/],
    ex: ["does it use ai", "which ai model do you use", "what is the role of ai"] });

  intent("run", { p: 5,
    a: "You need Python 3.10 or newer. Run start.bat on Windows or start.sh on Linux and macOS, then open localhost on port 8000. For an Android phone, use the same Wi-Fi and open the Phone address printed in the window. To turn on AI, copy .env.example to .env and add a key.",
    re: [/\b(install\w*|set ?up|run (it|this|the app|locally)|host\w*|deploy\w*|server|api key|env file|localhost|netlify)\b/],
    ex: ["how do i run this project", "how to install it", "how to add the api key", "how to open it on my phone"] });

  intent("tech", { p: 4, src: ["fastapi", "pydantic"],
    a: "The frontend is plain HTML, CSS and JavaScript with no external libraries. The backend is Python with FastAPI and Pydantic, plus an optional AI service.",
    re: [/\bhow (was|is) (this|it|the app) (made|built|developed|coded)\b/, /\b(tech|technology|technologies|tech ?stack|stack|built (with|using)|made (with|using)|framework|programming|python|javascript|fastapi|pydantic|database|sqlite)\b/],
    ex: ["what technology is used", "which language is it built with", "what is your tech stack"] });

  intent("privacy", { p: 3, src: ["owasp"],
    a: "Drafts stay in this browser. Your name ID, email, salted password hash and contact messages are also saved on the server when it is running. With AI on, request text goes to the AI provider. Drafts are not encrypted, so never enter sensitive passwords, keys, card or ID numbers.",
    re: [/\bwhat happens (to|with) (my |the )?(text|data|request|message|information)\b/, /\b(safe|safety|secur\w*|privacy|private|confidential|encrypt\w*|hack\w*|leak\w*|terms|conditions|gdpr)\b/, /\b(data|request|text|information|details) (is |are )?(stored|saved|kept|sent|go(es)?|shared)\b/, /\bwhere (is|does|do) (my |the )?(data|request|text|information)\b/, /\b(store|save|keep|collect)s? (my )?(data|information|details)\b/],
    ex: ["is my data safe", "where is my data stored", "do you collect my information", "is it secure"] });

  intent("changes", { p: 8, fixed: true, go: "archive",
    a: "In 04 Archive, choose Mark as approved, then paste a later client message and compare. Findings are labelled New, Changed or Conflicting. It uses English rules only and can miss things; the approved copy is never changed.",
    re: [/\b(change detection|detect\w* changes?|approved copy|mark as approved|later (client )?message|compare)\b/], ex: ["how do i check what the client changed"] });

  intent("delete", { p: 7,
    a: "Delete my data in 04 Archive removes this name ID's data from this browser, after you confirm. It does not remove the server copy. Ask the site owner to delete the server copy.",
    re: [/\b(delete|remove|erase|clear|wipe|reset)\b.*\b(data|account|details|email|id|draft|information|everything)\b/],
    ex: ["how do i delete my account", "remove my data"] });

  intent("password", { p: 6,
    a: "Every name ID requires a password to enter the workspace. Passwords are stored as salted hashes, never plain text. If you had an older ID created before passwords were added, enter your ID and set a password when prompted.",
    re: [/\b(pass ?word|forgot\w*|name id|my id|user ?name)\b/], ex: ["i forgot my password"] });

  intent("login", { p: 4,
    a: "Choose New register to make a name ID, or Enter workspace to use one. Sign out is in the top bar and the mobile menu.",
    re: [/\b(sign ?(in|out|up)|log ?(in|out|off)|register\w*|account)\b/], ex: ["how to login", "how do i sign out"] });

  intent("email", { p: 5,
    a: "Daily updates are optional. To change your choice, sign out, type your name ID and tick or untick the box. Emails go out only when the owner has connected an email service.",
    re: [/\b(daily (updates?|emails?)|newsletter|(un)?subscri\w*|email updates?|notifications?)\b/], ex: ["how to stop emails"] });

  intent("voice", { p: 4, src: ["speech"],
    a: "Press Speak and ask your question, allowing the microphone if asked. You can say stop, repeat, close guide, or go to signals. Voice input works best in Chrome or Edge.",
    re: [/\b(microphone|mic|voice|speak\w*|talk to|audio|read aloud|hear you|sound)\b/], ex: ["can i talk to you", "how to use the microphone"] });

  intent("tour", { p: 5, act: "tour",
    a: "Press Replay tour in the bottom left corner any time, or say start tour. It zooms into each section, can read each step aloud, and works with the keyboard or swipes.",
    re: [/\b(tour|walk ?through)\b/], ex: ["show me the tour again"] });

  intent("language", { p: 4,
    a: "BriefReady works best with requests written in English, and this guide currently understands English.",
    re: [/\b(language|languages|hindi|bengali|bangla|tamil|multilingual|english|translat\w*)\b/], ex: ["does it support hindi"] });

  intent("mobile", { p: 3,
    a: "Yes, the layout works on Android phones, tablets and desktops. On a phone, use the Menu button to move between sections.",
    re: [/\b(mobile|phone|android|iphone|ios|tablet|desktop|laptop|responsive)\b/], ex: ["does it work on android", "is there a mobile version"] });

  intent("access", { p: 4, src: ["wcag"],
    a: "The app offers keyboard navigation, keys 1 to 5 for sections, a skip link, voice input and read aloud, larger tour text, and a Motion button that calms animations. We have not had a formal WCAG audit.",
    re: [/\b(accessib\w*|wcag|screen ?reader|keyboard|shortcuts?|blind|disab\w*|motion|animations?|larger text|font size)\b/], ex: ["is it accessible", "how do i turn off animations"] });

  intent("future", { p: 4,
    a: "Planned for later, and not available now: a client approval portal, full version history, and integrations such as Drive, Trello, Slack and Jira.",
    re: [/\b(future|road ?map|upcoming|later|next version|planned|enhancements?|integrat\w*|slack|jira|trello|google drive|scalab\w*)\b/], ex: ["what is the future scope", "what will you add next"] });

  intent("contact", { p: 4, go: "contact",
    a: "Use the form in 05 Contact to send feedback, report a problem or ask for a demonstration.",
    re: [/\b(contact|feedback|support|report a (bug|problem)|bug|reach (you|the team)|message (you|the team)|complain\w*)\b/], ex: ["how can i contact you"] });

  intent("scopecreep", { p: 5, src: ["pmiScope"],
    a: "Scope creep is work growing beyond what was agreed, without matching changes to time or budget. An agreed, written scope with acceptance checks is the usual defence, and that is what BriefReady helps you prepare.",
    re: [/\bscope creep\b/], ex: ["what is scope creep", "how to avoid scope creep"] });

  intent("whatscope", { p: 4, src: ["iso"],
    a: "A project scope states what will be delivered, the limits, who provides what, the deadline and how you will know it is done. A requirement is one clear, checkable item in it.",
    re: [/\bwhat (is|are) (a |an )?(project )?(scope|requirements?|scope of work|sow)\b/, /\b(define|meaning of) (scope|requirements?)\b/], ex: ["what is a project scope", "what is a requirement"] });

  intent("acceptance", { p: 5, src: ["scrum"],
    a: "An acceptance check is a testable condition for done, for example: the contact form sends a message to the client's inbox. BriefReady links each one back to the client's words.",
    re: [/\b(acceptance (criteria|criterion|check)|definition of done|what does done mean)\b/], ex: ["what is an acceptance check"] });

  intent("goodbrief", { p: 5, src: ["nasaGood"],
    a: "A good client request names the deliverables and counts, who supplies content, the must-have features, what is excluded, the deadline, budget limits, and how success will be checked.",
    re: [/\bhow (to|do i|should i) (write|make|give|create) (a )?(good |better |clear )?(request|brief|requirements?)\b/, /\bwhat should (a |the )?(client )?(request|brief) (include|contain|have)\b/, /\btips\b.*\b(brief|request|client|requirements?)\b/], ex: ["how to write a good brief"] });

  intent("files", { p: 7, go: "cognition",
    a: "BriefReady takes pasted text only: it does not open PDF, Word, image or audio files. Copy the client's message and paste it in 02 Cognition. You can download the finished draft as a Markdown file.",
    re: [/\b(read|upload|import|attach|accept|open|support)s?\b.*\b(pdf|word|docx?|files?|images?|photos?|screenshots?|audio|recordings?)\b/, /\b(upload|attach|import)\b/], ex: ["can it read pdf files", "can i upload a document"] });

  intent("notdo", { p: 7,
    a: "No, that is not something BriefReady does. It does not write code or designs, send anything to your client for you, set prices or timelines, or sign contracts. It prepares a checked scope draft that you copy or download and share yourself.",
    re: [/\b(write|generate|make|build|create|design)s? (the |my |a )?(code|web ?site|logo|design)\b/, /\b(send|email|mail)s?\b.*\b(to (my |the )?client|automatically)\b/, /\bautomatically (send|email|approve|sign)\b/, /\b(play ?store|app ?store|apk)\b/],
    ex: ["will it write the code for my website", "does it send the report to my client", "is there an app on play store"] });

  intent("team_up", { p: 7,
    a: "Not yet. Work is saved in one browser only, so there is no live collaboration. Share the downloaded or copied draft with others. A client approval portal is planned for later.",
    re: [/\b(multiple|several|many|two) (people|users)\b/, /\b(collaborat(e|ion|ive) (in|on|with)( the| this)?( app| draft)?|real ?time|sync (across|between))\b/], ex: ["can multiple people use it together"] });

  intent("speed", { p: 6,
    a: "I have no measured timing to quote. The built-in rules run in your browser or on your own server and are normally quick; AI extraction also depends on the provider you choose.",
    re: [/\bhow (long|fast|quick\w*)\b/, /\b(speed|performance|response time)\b/], ex: ["how long does analysis take"] });

  intent("clienthelp", { p: 2, go: "cognition", src: ["nasaGood"],
    a: "Yes, that is exactly the case it is built for. Paste the client's message in 02 Cognition and analyse it. You will see what is still undecided and get ranked questions to send back before you start work.",
    re: [/\b(help|use\w*)\b.*\b(my|a|the) client\b/, /\bclient (sent|gave|wrote|told|asked)\b/], ex: ["will this help me with my client", "my client sent a vague message what should i do"] });

  intent("notknown", { p: 7, go: "contact",
    a: "That detail is not in my project notes, so I will not guess. You can ask Team CyberDodge through the form in 05 Contact.",
    re: [/\b(mentors?|guide teacher|professor|college|university|institute|hackathon|patent|license|licence|launch date|when (was|will) (it|this)\b)/], ex: [] });

  intent("sources", { fixed: true, p: 8,
    a: "These published sources support the idea behind BriefReady:", re: [], ex: [] });

  intent("greet", { fixed: true, p: 1, a: "Hello! Ask me what BriefReady does, how to use it, or for the research behind it.",
    re: [/^(hello|hi+|hey+|hai|namaste|yo|good (morning|afternoon|evening|day))( there| guide| team| bot)?$/], ex: [] });
  intent("howareyou", { fixed: true, p: 2, a: "I am ready to help. What would you like to know about BriefReady?",
    re: [/\bhow (are|r) (you|u)\b/, /\bhow is it going\b|\bwhat is up\b/], ex: [] });
  intent("thanks", { fixed: true, p: 1, a: "You are welcome. Ask me anything else about BriefReady.",
    re: [/^(ok(ay)? )?(thank(s| you)( so much| very much| a lot)?|great|nice|cool|awesome|good job|well done|perfect|got it|ok(ay)?)$/], ex: [] });
  intent("bye", { fixed: true, p: 1, a: "Goodbye. I am here if you need more help.",
    re: [/^(ok(ay)? )?(bye|goodbye|good bye|see you( later)?|good night)$/], ex: [] });

  const BY_ID = {};
  I.forEach((it) => { BY_ID[it.id] = it; });

  /* ---------- Language handling ---------- */
  const SWAPS = [
    [/[’‘`]/g, "'"], [/\bwhat's\b|\bwhats\b|\bwat\b|\bwht\b/g, "what is"], [/\bwho's\b|\bwhos\b/g, "who is"], [/\bhow's\b/g, "how is"],
    [/\bit's\b/g, "it is"], [/\bcan't\b|\bcannot\b/g, "can not"], [/\bwon't\b/g, "will not"], [/n't\b/g, " not"], [/'re\b/g, " are"], [/'ll\b/g, " will"], [/'ve\b/g, " have"], [/'m\b/g, " am"], [/'s\b/g, ""],
    [/\bu\b/g, "you"], [/\bur\b/g, "your"], [/\br\b/g, "are"], [/\b(pls|plz|kindly|please)\b/g, ""], [/\babt\b/g, "about"], [/\binfo\b/g, "information"],
    [/\b(this|the|your) (web ?site|web ?app|application|platform|system|software|product|tool|project|portal|thing|solution|prototype)\b/g, "$1 app"],
    [/\bthe app app\b/g, "the app"]
  ];
  function normalise(q) {
    let s = " " + String(q).toLowerCase() + " ";
    SWAPS.forEach(([from, to]) => { s = s.replace(from, to); });
    s = s.replace(/[^a-z0-9.' ]+/g, " ").replace(/\.(?!env)/g, " ").replace(/\s+/g, " ").trim();
    // Polite openers carry no meaning
    return s.replace(/^(?:(?:hey|hi|hello|ok|okay|so|well|um+|actually|sir|bro) )+(?=(?!there\b|guide\b|team\b|bot\b)\w)/, "")
      .replace(/^(?:(?:can|could|would|will) you (?:tell|explain to) me |i (?:want|would like|need) to know |do you know |tell me )(?=(?:what|how|who|why|where|whether|if)\b)/, "");
  }

  const STOP = new Set("a an the is are am be of to in on for and or it this that me my i we us so do does did with please some any".split(" "));
  const SYN = { perform: "do", performs: "do", offer: "do", offers: "do", provide: "do", provides: "do", accomplish: "do", functions: "feature", function: "feature", functionality: "feature", features: "feature", capability: "feature", capabilities: "feature", aim: "purpose", goal: "purpose", objective: "purpose", begin: "start", utilise: "use", utilize: "use", secure: "safe", security: "safe", created: "made", built: "made", developed: "made", build: "made", create: "made" };
  const stem = (w) => SYN[w] || (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
  const tokens = (s) => s.split(" ").filter((w) => w && !STOP.has(w)).map(stem);

  const VOCAB = new Set();
  const DOCS = [];
  I.forEach((it) => it.ex.forEach((ex) => {
    const t = new Set(tokens(normalise(ex)));
    DOCS.push({ id: it.id, t });
    normalise(ex).split(" ").forEach((w) => VOCAB.add(w));
  }));
  ("briefready synthopsis cyberdodge scope requirement requirements evidence confirmed unclear missing conflict clarification copilot export download report draft price pricing privacy security password login register voice microphone offline accurate accuracy source sources proof research statistics study reference feature features capabilities technology team benefit benefits problem different unique limitations future contact language mobile android tour").split(" ").forEach((w) => VOCAB.add(w));
  // Real words that must not be "corrected" into app words
  "host most post cost date data later cater rank bank done gone here there where were than then them they what want went need read lead user used uses talk take make made more move some same came come work word world form from free tree live like life line time tell well will with whole while which house mouse could would should about above after again also because before being both down even every first found great just know last long many much must next only other over part people right still such think through under very year your".split(" ").forEach((w) => VOCAB.add(w));

  // True when b is one edit (insert, delete, replace or swap) from a
  function oneEdit(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    if (i === a.length && i === b.length) return false;
    if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }
  function fixTypos(s) {
    return s.split(" ").map((w) => {
      if (w.length < 6 || VOCAB.has(w) || VOCAB.has(w.replace(/(s|ed|ing)$/, "")) || /[^a-z]/.test(w)) return w;
      for (const v of VOCAB) if (v[0] === w[0] && v.length >= 4 && oneEdit(w, v)) return v;
      return w;
    }).join(" ");
  }

  const DF = {};
  DOCS.forEach((d) => d.t.forEach((t) => { DF[t] = (DF[t] || 0) + 1; }));
  const idf = (t) => Math.log((DOCS.length + 1) / ((DF[t] || 0) + 1)) + 0.3;
  function similarity(a, b) {
    let dot = 0, na = 0, nb = 0;
    a.forEach((t) => { const w = idf(t) ** 2; na += w; if (b.has(t)) dot += w; });
    b.forEach((t) => { nb += idf(t) ** 2; });
    return na && nb ? dot / Math.sqrt(na * nb) : 0;
  }

  function classify(s) {
    let best = null;
    I.forEach((it) => {
      if (it.re.some((r) => r.test(s))) {
        const score = 10 + it.p;
        if (!best || score > best.score) best = { it, score, sure: true };
      }
    });
    if (best) return best;
    const t = new Set(tokens(s));
    DOCS.forEach((d) => {
      const score = similarity(t, d.t);
      if (!best || score > best.score) best = { it: BY_ID[d.id], score, sure: score >= 0.6 };
    });
    return best && best.score >= 0.42 ? best : null;
  }

  /* ---------- Requests for sources and proof ---------- */
  const WANTS_PROOF = /\b(proofs?|prove|citations?|cite|references?|links?|stud(y|ies)|research\w*|statistics?|stats|survey|journal|paper|articles?|external (data|sources?|information)|data (to |that )?(support|back|prove|proof)\w*|backed|says who|is (that|this|it) true|according to|source of (this|that|your)|sources?|where (did|do) you (get|found)|where is (that|this) from|peer ?reviewed)\b/;
  const NOT_PROOF = /\bsource (text|panel|request|material|viewer|code)\b|\boriginal source\b|\bgithub\b/;
  const PROJECT = ["pmiScope", "napire", "pmiReq"];
  const TOPICS = [
    [/\b(cost|expensive|late|later|rework|money|fix)\b/, ["nasaCost", "pmiReq"]],
    [/\b(scope creep|creep|overrun|fail\w*|problem|need\w*|market|why)\b/, ["pmiScope", "pmiReq", "napire"]],
    [/\b(vague|ambigu\w*|unclear|wording|good requirement|requirements?|incomplete|missing)\b/, ["napire", "nasaGood", "iso"]],
    [/\b(ai|hallucinat\w*|invent\w*|confabulat\w*|verif\w*|evidence|trust|accura\w*|human)\b/, ["nist"]],
    [/\b(acceptance|done|criteria)\b/, ["scrum"]],
    [/\b(data|privacy|secur\w*|safe|storage|local ?storage)\b/, ["owasp"]],
    [/\b(voice|speech|mic|microphone|audio)\b/, ["speech"]],
    [/\b(accessib\w*|wcag)\b/, ["wcag"]],
    [/\b(tech\w*|stack|fastapi|pydantic|backend|python)\b/, ["fastapi", "pydantic"]]
  ];
  // Claims we have no checked source for: say so instead of attaching an unrelated link
  const NO_SOURCE = /\b(market size|revenue|investors?|competitors?|india|indian|country|percentage of freelancers|number of (users|customers|freelancers)|how many (users|customers|people|freelancers)|adoption|sales|funding|weather|cricket|election)\b/;

  const packSources = (keys) => (keys || []).map((k) => SOURCES[k]).filter(Boolean);

  function proofAnswer(s, context) {
    const ownResult = /\b(brief ?ready|your (app|tool|claim)|this app|it)\b.*\b(accura\w*|works?|effective|improves?|reduces?|saves?|better)\b/.test(s);
    if (NO_SOURCE.test(s)) return { id: "sources", fixed: true, sure: true, a: "I do not have a checked source for that, so I will not quote a number or a link. I can give sources on scope creep, requirements quality, the cost of late fixes, AI risk, privacy and accessibility.", sources: [] };
    // A named topic wins; a bare "give me the link" means what we were just talking about
    const hit = TOPICS.find(([re]) => re.test(s));
    let keys = hit && hit[1];
    if (!keys && /\b(project|brief ?ready|synthopsis|initiative|idea)\b/.test(s)) keys = PROJECT;
    if (!keys && context && BY_ID[context]) keys = BY_ID[context].src;
    if (!keys) keys = ["pmiScope", "napire", "nasaGood", "nist"];
    const lead = ownResult ? "No independent study has tested BriefReady itself. These sources support the problem it tackles and the principles it follows:" : "Here is published support for this:";
    return { id: "sources", fixed: true, sure: true, a: lead + " " + packSources(keys).map((x) => x.fact).join(" "), sources: packSources(keys) };
  }

  const FALLBACK = "I can't answer that reliably, so I won't guess. I know BriefReady: what it does, how to use it, statuses, evidence checks, reports, privacy, the team and the research behind the idea. Which of these would help?";
  const SUGGEST = [["What can you do?", "What can you do?"], ["How to start", "How do I start?"], ["Show sources", "What research supports this project?"]];
  const FOLLOW = /^(and )?(tell me more|more( details?| information)?|explain( more| further| it| that)?|elaborate|go on|continue|why|how so|in detail|can you elaborate)$/;

  function one(part, context) {
    const raw = normalise(part);
    if (!raw) return null;
    const s = fixTypos(raw);
    if (FOLLOW.test(s) && context && BY_ID[context]) {
      const it = BY_ID[context];
      return { id: it.id, sure: true, fixed: Boolean(it.fixed), followUp: true, a: it.more || it.a, go: it.go, sources: packSources(it.src) };
    }
    const match = classify(s);
    // "What is the source panel?" is about the app, not a request for research
    if (WANTS_PROOF.test(s) && !NOT_PROOF.test(s)) return proofAnswer(s, context);
    if (!match) return null;
    const it = match.it;
    if (it.id === "sources") return proofAnswer(s, context);
    // Source links appear only when asked for, so ordinary replies stay short
    return { id: it.id, sure: match.sure, fixed: Boolean(it.fixed), a: it.a, go: it.go, act: it.act, sources: [] };
  }

  /* respond(question, lastIntentId) → { id, a, go, act, sources, fixed, sure, suggest } */
  function respond(question, context) {
    // Two or three questions in one message each get an answer
    const parts = String(question).split(/\?+|;|\b(?:and also|also tell me|and tell me|and (?=(?:who|what|how|why|is|can|does|do) ))/i)
      .map((p) => p && p.trim()).filter((p) => p && p.length > 1);
    const found = [];
    (parts.length > 1 ? parts.slice(0, 3) : [question]).forEach((p) => {
      const r = one(p, found.length ? found[found.length - 1].id : context);
      if (r && !found.some((f) => f.a === r.a)) found.push(r);
    });
    if (!found.length) {
      const whole = parts.length > 1 && one(question, context);
      if (whole) return whole;
      return { id: null, sure: false, fixed: false, a: FALLBACK, sources: [], suggest: SUGGEST };
    }
    if (found.length === 1) {
      const r = found[0];
      if (!r.sure) r.suggest = SUGGEST;
      return r;
    }
    const sources = [];
    found.forEach((f) => f.sources.forEach((x) => { if (!sources.includes(x)) sources.push(x); }));
    const last = found[found.length - 1];
    return { id: last.id, sure: found.every((f) => f.sure), fixed: found.every((f) => f.fixed), a: found.map((f) => f.a).join(" "), go: last.go, act: last.act, sources };
  }

  const api = { respond, normalise, SOURCES };
  if (typeof module === "object" && module.exports) module.exports = api;
  else (root.Synthopsis = root.Synthopsis || {}).guideBrain = api;
})(typeof window === "object" ? window : this);
