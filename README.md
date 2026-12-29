# BriefReady (Team CyberDodge)

Turns one informal client request into an evidence-linked, editable scope draft.
AI suggests, deterministic checks verify, a human decides.

## Run it (needs Python 3.10 or newer)

- **Windows:** double-click `run.bat`
- **Linux / macOS:** `sh run.sh`

The first run installs the packages (needs internet). Then open http://localhost:8000.

**Android phone:** run it on a computer, connect the phone to the same Wi-Fi and open the
"Phone" address printed in the window. Allow Python through the firewall if asked.
There is no login, so anyone on that network can open it. Use `--local` to block that.

## Turn on the AI (optional)

Copy `.env.example` to `.env`, paste an API key, and restart. Gemini and Groq examples are
inside. Without a key, the built-in rule engine does the analysis. If the AI call fails,
the app says why and falls back to the rules.

## What works

| Proposal item | Where |
|---|---|
| Request intake, original text preserved | `schemas.py` |
| Requirement extraction | `llm.py` (AI), `rules.py` (rules) |
| Evidence check and Confirmed / Unclear / Missing | `verifier.py` |
| Ambiguity, missing decisions, duplicates, conflicts, warnings | `analysis.py` |
| Impact-ranked questions, readiness, traceability | `analysis.py` |
| Scope Copilot (answers checked against the request) | `outputs.py` |
| Editable brief, checklist, client message, copy / download / share | `outputs.py`, `frontend/` |

Files are in `backend/app/`. "Future" features (client portal, version history, change
guardian, integrations, pricing) are not built, as in the proposal.

Question ranking: `score = 3*cost + 2*timing + 1*complexity`, each 1 to 3 per field
(table in `analysis.py`). Conflicts get one extra point.

One addition to the proposal's Algorithm A: a real quotation can still be attached to an
invented claim, so AI claims are also rejected if they add numbers, and marked Unclear if
they share no words with their quotation.

## Limits (say these in the demo)

- The checks prove the quoted words exist. They cannot prove the AI understood them.
- The rule engine reads English only and matches known phrases, so it will miss some.
- Conflict detection covers common cases (counts, dates, ruled-out features), not all.
- Work is saved in one browser only. The server stores nothing.
- With AI on, the request text goes to the provider you chose.

## Test

    pip install -r requirements.txt pytest
    python -m pytest

## Host online

Any Python host: install `requirements.txt`, start with
`uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port $PORT`, and set the key as
environment variables. This serves the frontend too. A public copy lets visitors use your
AI quota (there is only a per-address rate limit).

To put the frontend on Netlify separately: set the backend URL in `frontend/config.js`
and set `ALLOWED_ORIGINS` on the backend to the Netlify URL.
