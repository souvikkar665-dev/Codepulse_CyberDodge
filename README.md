# Synthopsis — BriefReady

**AI-powered project scope intelligence & deterministic requirement verification**  
*Built by Team CyberDodge · Version `1.0.0`*

> **Core Principle:** AI suggests, deterministic checks verify evidence, and a human decides what is confirmed.  
> BriefReady turns a single informal client request (e.g., *"Build a modern website quickly"*) into a structured, verbatim-cited, editable, and traceable scope draft—without hiding gaps behind fluent AI prose.

---

## Table of Contents

1. [Executive Overview](#1-executive-overview)
2. [System Architecture & Data Flow](#2-system-architecture--data-flow)
3. [The Five-Section Website & Workbench Boundary](#3-the-five-section-website--workbench-boundary)
4. [Complete Repository Folder Structure](#4-complete-repository-folder-structure)
5. [Detailed Module Breakdown](#5-detailed-module-breakdown)
6. [How to Start & Run the Program](#6-how-to-start--run-the-program)
7. [Environment Configuration (`.env`)](#7-environment-configuration-env)
8. [HTTP API & Complete `POST` Payload Structures](#8-http-api--complete-post-payload-structures)
9. [Core Data Schemas & Field Reference](#9-core-data-schemas--field-reference)
10. [Storage Architecture (SQLite & Browser `localStorage`)](#10-storage-architecture-sqlite--browser-localstorage)
11. [Verification Gate & Question Ranking Formula](#11-verification-gate--question-ranking-formula)
12. [Security, Privacy & CSP Controls](#12-security-privacy--csp-controls)
13. [Testing, CI & Accuracy Evaluation](#13-testing-ci--accuracy-evaluation)
14. [Daily Subscriber Updates Utility](#14-daily-subscriber-updates-utility)
15. [Production Hosting & Deployment](#15-production-hosting--deployment)
16. [Known Limitations (Demo Transparency)](#16-known-limitations-demo-transparency)
17. [Keyboard Shortcuts & Accessibility](#17-keyboard-shortcuts--accessibility)

---

## 1. Executive Overview

Informal project messages routinely omit deliverables, page or screen counts, content ownership, technical constraints, deadlines, acceptance criteria, and hosting responsibilities. Traditional AI assistants often fill those gaps with confident assumptions.

**Synthopsis / BriefReady** solves this through five disciplined capabilities:

1. **Understand** — Extracts candidate deliverables, features, page counts, dates, constraints, dependencies, budgets, quality goals, and responsibilities from plain English client requests.
2. **Verify** — Runs every candidate (whether rule-extracted or AI-proposed) through a deterministic **Evidence Gate** (`verifier.py` / `21-workbench-engine.js`) to confirm the quotation exists word-for-word in the verbatim request and introduces no invented numbers.
3. **Detect** — Flags vague wording (`"modern"`, `"quickly"`, `"simple"`, `"ASAP"`, etc.), missing critical decisions, duplicates, feasibility warnings, and common contradictions (page counts, conflicting dates, requested-and-excluded items, static site vs. backend features, dual content ownership).
4. **Clarify** — Produces an impact-ranked clarification queue using fixed transparent weights (`score = 3×cost + 2×timing + 1×complexity`, `+1` for conflicts) plus a grounded **Scope Copilot** that cites exact spans or states honestly that information is missing.
5. **Agree** — Allows human reviewers to edit wording, record decisions and acceptance checks, defer items, remove extractions, track provenance (`AI proposed`, `Evidence verified`, `Human edited`, `Human confirmed`, `Still unresolved`), compare later client messages against an approved snapshot, print/save PDF, and export Markdown drafts explicitly marked **`Draft — human review required`**.

### Dual Operating Modes

| Mode | When Active | Extraction & Verification | Account / Contact Persistence |
|---|---|---|---|
| **Full-Stack (`FastAPI + Frontend`)** | Started via `start.bat`, `start.sh`, `start.py`, or `uvicorn` | Optional OpenAI-compatible AI + deterministic Python rules & gate (`backend/app/`) | Server SQLite DB (`data/briefready.db`); drafts stay in browser `localStorage` |
| **Static / Offline Fallback** | Opening `frontend/index.html` directly or hosting `frontend/` alone without a backend | Built-in deterministic JS rule engine (`frontend/js/21-workbench-engine.js`) | Browser-only `localStorage` (with salted hashes for offline sign-in) |

---

## 2. System Architecture & Data Flow

```mermaid
flowchart LR
    U["Browser Client<br/>frontend/ (HTML/CSS/JS)"]
    G["Entry Gate<br/>Intro video + Name-ID login"]
    API["FastAPI Server<br/>backend/app/main.py"]
    LLM["Optional OpenAI-Compatible AI<br/>llm.py (Gemini / Groq / Custom)"]
    RULES["Deterministic Rule Engine<br/>rules.py + verifier.py + analysis.py"]
    DB[("SQLite<br/>data/briefready.db<br/>accounts + messages")]
    LS[("Browser localStorage<br/>Drafts + Approved Copies")]

    U --> G
    G -->|POST /api/account| API
    U -->|POST /api/analyze, /review, /brief, /copilot, /chat, /contact| API
    API -->|Optional when LLM_* set| LLM
    LLM --> RULES
    API --> RULES
    API --> DB
    U --> LS
    U -.->|Offline / Static fallback| FB["21-workbench-engine.js<br/>Local Deterministic Rules"]
```

---

## 3. The Five-Section Website & Workbench Boundary

The Synthopsis web interface preserves a strict **five-section** editorial laboratory architecture (warm archival paper canvas, near-black void ink, drafting grid rails, and one controlled Signal Red accent). **Only Sections 02, 03, and 04 form the functional BriefReady workbench.** Sections 01 and 05 intentionally frame the experience outside the workbench.

| No. | Section | Role in Synthopsis / BriefReady | Inside Workbench? | Key Components & Features |
|---|---|---|---|---|
| **01** | **Origin** | Editorial introduction, problem framing & entry action | No | Sculpted modular SVG `synthopsis` wordmark (3-state assembly animation), cropped archival specimens (`human-neuron.jpg`, `space-monolith.jpg`, `ancient-markings.jpg`), workbench architecture summary, clipped Signal Red **`Analyse a request →`** CTA, motion toggle |
| **02** | **Cognition** | Request intake & analysis setup | **Yes (1 of 3)** | Three functional zones: verbatim **Source panel** (draft label, client message editor, sample briefs: *Vague*, *Conflicting*, *Detailed*, unsaved-replacement warning, char/word count, post-run read-only lock), **Analysis panel** (5 capabilities + active engine indicator), **Run summary** (`Analyse request →`, blocks empty/`<12`-char inputs, optional AI toggle when configured) |
| **03** | **Signals** | Evidence-driven analysis & clarification workspace | **Yes (2 of 3)** | Exact 3-column desktop chamber (`Col A: Original request` with clickable synchronized highlight spans, `Col B: Candidate requirements` with filter pills & flags, `Col C: Evidence Gate & Issues` + live custom-claim gate tester), controlled mobile sequence (`A · Source → B · Candidates → C · Evidence`), **Scope Copilot** (grounded Q&A + citation chips), and transparently ranked **Clarification Queue** |
| **04** | **Archive** | Editable scope, questions, readiness, traceability & export | **Yes (3 of 3)** | Four tabs: **Scope draft** (inline edit, confirm, defer, remove/restore, provenance badges), **Question list** (client message preview + copy), **Readiness view** (exact dimension counts, zero opaque scores), **Traceability** (`source phrase → requirement → decision → acceptance check`); plus **Export editable draft report** (`Download draft report`, `Preview report`, `Copy report content`, failure simulation + `Retry download`, PDF print via `27-changes.js`), approved copy snapshot, change detection, and `Delete my data` |
| **05** | **Contact us** | Feedback, support & collaboration | No | Labelled archive-entry form (`Name`, `Email`, `Reason`, `Message`) with inline validation, `POST /api/contact` server storage (when running), and confirmation panel displaying a generated `SYN-XXXXXX` reference ID |

### Additional Website Enhancements
- **Entry Gate (`auth-gate.js`, `22-entry-gate.css`, `26-cinematic.css`)**: Optional intro film (`assets/intro/introvideo.mp4`), followed by password-protected name-ID registration/sign-in (minimum 6-character password, salted `pbkdf2_sha256` hash on server). Supports legacy account one-time password setup.
- **Floating Guide Assistant (`24-guide-brain.js`, `24-guide-chat.js`, `23-guide-chat.css`)**: Answers app & scoping questions offline via `24-guide-brain.js` (fixed verified source links) or optionally via `POST /api/chat` when AI is enabled; includes voice read-aloud toggle and security reminder.
- **First-Visit Guided Tour (`25-tour.js`, `25-tour.css`)**: Spotlight zoom-in walkthrough across all sections with replay button, touch/swipe support, keyboard navigation, and large-text toggle.
- **Cinematic Heading Motion (`26-headings.js`, `26-cinematic.css`)**: Scroll reveal, typing cadence, and drawing Signal Red rules (gracefully shortened/disabled under Calm/reduced-motion mode).
- **Approved Copies, Change Detection & PDF Export (`27-changes.js`)**: Captures an approved scope snapshot per user ID, compares subsequent client messages deterministically (labels `New`, `Changed`, `Conflicting` without altering the approved copy), exports printable PDF layout with escaped text and draft watermark, and provides single-ID `Delete my data`.
- **Standalone Utility Routes (`frontend/html/`)**: Dedicated preview/reference pages (`origin.html`, `cognition.html`, `signals.html`, `archive.html`, `contact.html`, `components.html`, `loading.html`, `legal.html`, `404.html`).

---

## 4. Complete Repository Folder Structure

```text
Codepulse_CyberDodge/
├── .env.example                          # Template for AI provider, CORS, rate-limit & SMTP settings
├── .gitattributes                        # Line-ending normalization rules
├── .gitignore                            # Excludes .env, .venv/, __pycache__/, .pytest_cache/, data/
├── .github/
│   └── workflows/
│       └── tests.yml                     # CI workflow: Python 3.12 (pytest) + Node 22 (changes.test.js)
├── accuracy.py                           # CLI scorer comparing Python rule engine vs labelled samples
├── accuracy_samples.json                 # 10 draft labelled request samples (field + quote expectations)
├── netlify.toml                          # Static frontend publishing config (publish = "frontend")
├── pytest.ini                            # Pytest configuration (pythonpath = backend, testpaths = backend/tests)
├── README.md                             # Project documentation (this file)
├── requirements.txt                      # Python runtime dependencies (fastapi, uvicorn, pydantic, httpx)
├── send_updates.py                       # CLI mailer for opted-in daily-update subscribers (SMTP)
├── start.bat                             # Windows one-click bootstrap & localhost launcher
├── start.py                              # Cross-platform launcher (--port, --local / LAN Wi-Fi binding)
├── start.sh                              # Linux / macOS bootstrap & localhost launcher
│
├── backend/
│   ├── app/
│   │   ├── __init__.py                   # Package docstring & __version__ = "1.0.0"
│   │   ├── accounts.py                   # SQLite accounts (PBKDF2-SHA256) & contact message storage
│   │   ├── analysis.py                   # Requirement assembly, AI merge, conflicts, ranking, readiness, trace
│   │   ├── config.py                     # .env loader, path constants, limits & Settings dataclass
│   │   ├── llm.py                        # OpenAI-compatible HTTP client (extract, copilot answer, guide)
│   │   ├── main.py                       # FastAPI app, middleware (BodyLimit, rate limit, CSP), routes, static mount
│   │   ├── outputs.py                    # Markdown brief builder, client message, checklist & Scope Copilot
│   │   ├── rules.py                      # Deterministic English regex extractor for fallback & safety net
│   │   ├── schemas.py                    # Pydantic request/response models & FIELD_LABELS
│   │   └── verifier.py                   # Algorithm A: span locating, negation/hedging, vagueness, classification
│   └── tests/
│       ├── test_accuracy.py              # Unit test for accuracy.py scoring logic
│       └── test_app.py                   # 14 end-to-end, security, grounding, invariant & account tests
│
├── tests/
│   └── changes.test.js                   # 4 Node.js tests for 27-changes.js (diffing, approve, delete, PDF print)
│
├── data/                                 # Created automatically at runtime (gitignored)
│   └── briefready.db                     # SQLite database: accounts & contact messages (NOT drafts)
│
└── frontend/
    ├── index.html                        # Primary five-section scrolling document shell
    ├── config.js                         # Backend URL override for split frontend/backend hosting
    ├── assets/
    │   ├── icons/
    │   │   ├── pixel-motif.svg           # Stepped archival pixel glyph (Origin lower-left)
    │   │   ├── signal-glyphs.svg         # White monoline glyphs inside Origin Signal Red panel
    │   │   └── signal-star.svg           # Red registration asterisk
    │   ├── images/
    │   │   ├── archive/
    │   │   │   ├── inscription-matrix.svg    # Writing-history comparative matrix plate
    │   │   │   ├── optical-diagram.jpg       # Concentric optical reticle diagram
    │   │   │   └── type-specimen-proof.svg   # Modular wordmark proportion proof plate
    │   │   ├── cognition/
    │   │   │   └── manuscript-plate.jpg      # Ruled linguistic research notebook plate
    │   │   ├── origin/
    │   │   │   ├── ancient-markings.jpg      # Prehistoric cave rubbing specimen
    │   │   │   ├── human-neuron.jpg          # Dendritic neuron ink specimen
    │   │   │   └── space-monolith.jpg        # High-contrast lunar monolith still
    │   │   └── signals/
    │   │       └── oscillograph-trace.jpg    # Analog ink waveform calibration strip
    │   ├── intro/
    │   │   └── introvideo.mp4            # Entry-gate intro film
    │   ├── logos/
    │   │   ├── syn-favicon.png           # Browser favicon
    │   │   ├── syn-footer-logo.jpg       # Footer brand graphic
    │   │   ├── syn-logo.png              # Guide & UI brand icon
    │   │   ├── syn-touch.png             # Mobile touch icon
    │   │   ├── synthopsis-mark.svg       # Compact corner wordmark
    │   │   └── synthopsis-wordmark.svg   # Master sculpted geometric SVG wordmark
    │   └── textures/
    │       └── paper-grain.svg           # Seamless monochrome archival paper noise texture
    ├── css/                              # Ordered stylesheets (00 → 26)
    │   ├── 00-reset.css                  # Predictable browser baseline reset
    │   ├── 01-tokens.css                 # Color, typography, spacing, z-index & motion tokens
    │   ├── 02-fonts.css                  # CSP-safe local font declarations
    │   ├── 03-typography.css             # Display, interface, body & technical mono roles
    │   ├── 04-page-frame.css             # Outer paper canvas, utility strip, workbench ribbon, footer, toast
    │   ├── 05-technical-grid.css         # 12-col architectural rails, ticks, corner marks, progress rail
    │   ├── 06-navigation.css             # Floating capsule nav & mobile full-height index drawer
    │   ├── 07-hero-origin.css            # Section 01 / Origin layout & clipped Signal Red panel
    │   ├── 08-cognition.css              # Section 02 / Cognition 3-zone intake workbench layout
    │   ├── 09-signals.css                # Section 03 / Signals 3-column workspace, Copilot & Queue
    │   ├── 10-archive.css                # Section 04 / Archive tabs, editable rows, readiness, traceability, report modal
    │   ├── 11-contact.css                # Section 05 / Contact invitation split & confirmation panel
    │   ├── 12-buttons.css                # Primary, Signal Red, secondary rule, tertiary button states
    │   ├── 13-panels.css                 # Hard-edged paper & clipped corner panels
    │   ├── 14-forms.css                  # Archive-entry baselines, focus marks & inline validation
    │   ├── 15-image-treatment.css        # Consistent monochrome archival specimen filters
    │   ├── 16-motion.css                 # Transitions, keyframe pulses & precision cursor
    │   ├── 17-responsive.css             # Desktop (12-col), tablet (8-col) & mobile (4-col) rules
    │   ├── 18-accessibility.css          # Skip link, focus-visible rings & reduced-motion overrides
    │   ├── 19-loading-states.css         # Brief "Assembling system" progress rail
    │   ├── 20-utility-classes.css        # Small compositional helpers
    │   ├── 21-print.css                  # Clean monochrome archival print styles
    │   ├── 22-entry-gate.css             # Intro film & password-protected name-ID login UI
    │   ├── 23-guide-chat.css             # Floating BriefReady guide drawer & launcher
    │   ├── 24-polish.css                 # Calmer high-key paper palette refinement layer
    │   ├── 25-tour.css                   # First-visit spotlight tour & replay pill
    │   └── 26-cinematic.css              # Intro fades, login-to-workspace transition & heading animations
    ├── docs/
    │   ├── accessibility-checklist.md    # Frontend accessibility verification list
    │   ├── content-map.md                # Section & content mapping
    │   └── interaction-inventory.md      # Interactive controls & state catalog
    ├── html/
    │   ├── 404.html                      # Utility error page
    │   ├── archive.html                  # Standalone Archive reference route
    │   ├── cognition.html                # Standalone Cognition reference route
    │   ├── components.html               # UI token, badge, button & state inventory
    │   ├── contact.html                  # Standalone Contact reference route
    │   ├── legal.html                    # Legal, privacy & known limits page
    │   ├── loading.html                  # Static loading-rail preview page
    │   ├── origin.html                   # Standalone Origin reference route
    │   ├── signals.html                  # Standalone Signals reference route
    │   └── partials/                     # 14 reusable HTML component fragments
    │       ├── archive-card.html
    │       ├── archive-modal.html
    │       ├── contact-form.html
    │       ├── footer.html
    │       ├── form-status.html
    │       ├── head.html
    │       ├── hero-wordmark.html
    │       ├── motion-fallback.html
    │       ├── nav.html
    │       ├── nav-desktop.html
    │       ├── nav-mobile.html
    │       ├── progress-rail.html
    │       ├── section-index.html
    │       └── signal-panel.html
    └── js/                               # Initialization-ordered controllers
        ├── 00-app-entry.js               # Bootstrap orchestrator & module initializer
        ├── 01-dom-cache.js               # Shared DOM element references
        ├── 02-navigation.js              # Active section highlighting & smooth anchor scrolling
        ├── 03-menu-controller.js         # Mobile index drawer & focus restoration
        ├── 04-scroll-state.js            # Nav surface shift, scroll hide/reveal & parallax
        ├── 05-section-observer.js        # IntersectionObserver section tracking
        ├── 06-progress-rail.js           # Fixed vertical reading-progress rail
        ├── 07-hero-sequence.js           # 3-state wordmark assembly & one-shot red pulse
        ├── 08-cognition-panels.js        # Legacy/standalone cognition panel focus controller
        ├── 09-signals-controller.js      # Legacy/standalone signal row toggle controller
        ├── 10-signal-readout.js          # Legacy/standalone waveform readout helper
        ├── 11-archive-filter.js          # Legacy/standalone archive filter helper
        ├── 12-archive-modal.js           # Standalone modal helper
        ├── 13-contact-form.js            # Contact validation, /api/contact submit & confirmation
        ├── 14-form-validation.js         # Inline accessible field-level validation
        ├── 15-cursor-system.js           # Optional desktop precision crosshair cursor
        ├── 16-motion-preferences.js      # OS prefers-reduced-motion & manual Calm toggle
        ├── 17-lazy-media.js              # Below-the-fold lazy image loader
        ├── 18-keyboard-controls.js       # Keys 1–5 section jump & Escape dismissal
        ├── 19-loading-state.js           # Fast non-blocking loading rail (skipped on deep links)
        ├── 20-analytics-hooks.js         # Local CustomEvent telemetry log (zero external calls)
        ├── 21-workbench-engine.js        # Offline deterministic BriefReady engine (JS mirror)
        ├── 22-workbench-store.js         # Workbench state store, FastAPI client & per-ID localStorage
        ├── 23-workbench-render.js        # Reactive XSS-escaped DOM renderer for Sections 02–04
        ├── 24-guide-brain.js             # Offline intent matching & fixed source links for Guide
        ├── 24-guide-chat.js              # Floating guide dialog, voice synthesis & /api/chat hook
        ├── 25-tour.js                    # Interactive spotlight tour & replay pill
        ├── 26-headings.js                # Scroll-triggered slide/type heading & rule choreography
        ├── 27-changes.js                 # Approved copy snapshot, change detection, PDF print, delete data
        └── auth-gate.js                  # Intro video, password-protected name-ID gate & session state
```

---

## 5. Detailed Module Breakdown

### Backend (`backend/app/`)

| File | Responsibility |
|---|---|
| `main.py` | Creates the FastAPI app, registers `BodyLimit` (`600 KB` max body, including chunked requests), per-IP sliding-window rate limiter (`RATE_LIMIT_PER_MINUTE`, default `120`), strict CSP/security headers, readable `422` validation handler (never echoes client text), CORS (when `ALLOWED_ORIGINS` is set), all 8 `/api/*` endpoints, and serves `frontend/` at `/`. |
| `schemas.py` | Fixed Pydantic contracts (`AnalyzeRequest`, `ReviewRequest`, `CopilotRequest`, `BriefRequest`, `Analysis`, `Requirement`, `Evidence`, `Decision`, `Issue`, `Question`, `Dimension`, `Readiness`, `TraceRow`, `CopilotResponse`, `BriefResponse`) and `FIELD_LABELS` (14 scope categories). Whitespace in `text` is intentionally **never stripped** (`str_strip_whitespace=False`) to preserve verbatim offsets. |
| `config.py` | Reads optional `.env` file (`os.environ.setdefault`, so real env vars always win), defines `MAX_REQUEST_CHARS = 8000`, `MAX_BODY_BYTES = 600_000`, `PROJECT_ROOT`, `FRONTEND_DIR`, and frozen `Settings`. |
| `rules.py` | Deterministic English regex extractor for deliverables, 29 feature patterns, page/item counts, named pages, deadlines/durations, content ownership, budgets, tech constraints, devices, brand rules, dependencies, acceptance criteria, hosting, maintenance, design references, and vague wording. Always runs on every request as a safety net underneath AI or standalone offline. |
| `verifier.py` | Deterministic **Algorithm A**: `normalise_with_map()` + `locate_quote()` (tolerates case/whitespace/curly-quote differences while respecting word boundaries), negation & hedging detection, vague-word dictionary, concrete date/quantity specificity checks, `classify()` (`confirmed` vs `unclear`), `unsupported_numbers()`, and `shares_meaning()`. |
| `analysis.py` | Orchestrates `_from_rules()`, `_merge_ai()`, `_add_missing()` (8 required fields; 4 critical), `_conflicts()` (count mismatch, conflicting dates, requested vs. excluded, static site + dynamic feature, single vs. named pages, dual content ownership), `_warnings()`, transparent `_questions()` ranking, `_readiness()`, `traceability`, and `review()` re-verification (prevents client-forged `confirmed` items). |
| `llm.py` | `httpx` client for **any OpenAI-compatible `/chat/completions` API** (Gemini, Groq, OpenAI, Ollama, etc.). Provides `extract()`, `answer()` (Scope Copilot), and `guide()` (BriefReady Guide, ≤80 words). Retries without `response_format` on HTTP `400`; strips secrets from error messages (`AIError`). |
| `outputs.py` | Builds the editable Markdown scope draft (`build_brief()`), plain-text `client_message()`, deliverables `checklist`, and grounded `copilot()` (verifies every returned quote exists and blocks any newly invented numbers). |
| `accounts.py` | Manages SQLite (`data/briefready.db`) `accounts` and `messages` tables. Passwords hashed with `pbkdf2_sha256` (`200,000` iterations, 16-byte random salt, constant-time `secrets.compare_digest`). Handles one-time password setup for legacy accounts created before passwords existed. |

---

## 6. How to Start & Run the Program

### Prerequisites
- **Python 3.10 or newer** *(tested with Python 3.12 in CI and Python 3.13 locally)*
- **Internet connection on first run** *(to install the 4 packages in `requirements.txt`)*
- **Optional:** **Node.js 20+ / 22** *(only needed to run `tests/changes.test.js`)*

### Option A — One-Click Local Start (Recommended for Desktop)

- **Windows:** Double-click **`start.bat`** (or run `.\start.bat` in PowerShell/CMD).
- **Linux / macOS:** Run:
  ```sh
  sh start.sh
  ```

What the bootstrap script automatically does:
1. Creates a `.venv` virtual environment (if missing).
2. Installs `requirements.txt` (`fastapi`, `uvicorn`, `pydantic`, `httpx`).
3. Copies `.env.example` → `.env` (if missing).
4. Starts `python start.py --local` serving **both frontend and backend** on **`http://localhost:8000`**.

### Option B — Manual Start (CLI / Custom Port / LAN Phone Access)

```powershell
# From Codepulse_CyberDodge/
python -m venv .venv

# Windows PowerShell activate
.\.venv\Scripts\Activate.ps1
# (Linux/macOS: source .venv/bin/activate)

pip install -r requirements.txt
Copy-Item .env.example .env   # Linux/macOS: cp .env.example .env  (only if missing)

# 1. Local computer only (default safe mode):
python start.py --local

# 2. Custom port:
python start.py --local --port 8080

# 3. Allow Android / phone on the same Wi-Fi network:
python start.py
```

When run without `--local`, `start.py` binds `0.0.0.0` and prints both addresses:
```text
  On this computer:   http://localhost:8000
  Phone, same Wi-Fi:  http://<YOUR-LAN-IP>:8000
  Stop with Ctrl+C
```
*(Allow Python through the OS firewall if prompted. Keep devices on a trusted Wi-Fi network; drafts themselves are unencrypted in browser `localStorage`.)*

### Option C — Direct Uvicorn Server (Production / Custom ASGI)

```sh
uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000
```

Interactive OpenAPI/Swagger documentation is available automatically at **`http://localhost:8000/docs`** (and schema at **`/openapi.json`**). ReDoc is intentionally disabled.

### Option D — Static / Offline Frontend Only (No Python Required)

Open `frontend/index.html` directly in a browser, or serve the `frontend/` directory statically:
```sh
python -m http.server 8080 --directory frontend
```
When `/api/health` is unreachable, the app automatically falls back to `frontend/js/21-workbench-engine.js` with full client-side rule extraction, span highlighting, Conflict/Missing checks, Evidence Gate testing, Scope Copilot, Clarification Queue, Scope Draft editing, Traceability, Change Detection, and Draft Report export.

---

## 7. Environment Configuration (`.env`)

Copy `.env.example` to `.env` and fill **at most one** AI provider. Real environment variables always take precedence over `.env`. **Never commit `.env` or place API keys inside `frontend/`.**

| Variable | Required? | Default | Description |
|---|---|---|---|
| `LLM_API_KEY` | Optional | `""` | Bearer API key for your OpenAI-compatible provider (Gemini, Groq, OpenAI, Ollama, etc.). Leave blank for deterministic rule-only mode. |
| `LLM_BASE_URL` | Optional | `""` | Provider OpenAI-compatible base URL (without `/chat/completions`). Examples:<br>• Gemini: `https://generativelanguage.googleapis.com/v1beta/openai`<br>• Groq: `https://api.groq.com/openai/v1` |
| `LLM_MODEL` | Optional | `""` | Model identifier, e.g. `gemini-3.8-flash` or `openai/gpt-oss-120b`. |
| `LLM_TIMEOUT` | Optional | `45` | Upstream AI request timeout in seconds. |
| `RATE_LIMIT_PER_MINUTE` | Optional | `120` | Max `POST` requests per client IP per 60-second sliding window (`429` when exceeded). |
| `ALLOWED_ORIGINS` | Optional | `""` | Comma-separated CORS origins allowed for separately hosted frontends (e.g. `https://your-site.netlify.app`). |
| `BRIEFREADY_DB` | Optional | `data/briefready.db` | Custom path to the SQLite database file. |
| `SMTP_HOST` | Mailer only | — | SMTP server host for `send_updates.py`. |
| `SMTP_PORT` | Mailer only | `587` | SMTP port (STARTTLS). |
| `SMTP_USER` | Mailer only | — | SMTP login username. |
| `SMTP_PASSWORD` | Mailer only | — | SMTP login password. |
| `SMTP_FROM` | Mailer only | `SMTP_USER` | Sender `From` email address. |

---

## 8. HTTP API & Complete `POST` Payload Structures

All endpoints live under `/api/*`, return JSON with `Cache-Control: no-store`, and enforce:
- **Max request body size:** `600,000` bytes (`413 Payload Too Large` if exceeded, including chunked streams)
- **Max `text` length:** `8,000` characters (`422 Unprocessable Entity` if exceeded, blank, or containing `\x00`)
- **Rate limit:** `RATE_LIMIT_PER_MINUTE` `POST` calls/min/IP (`429 Too Many Requests` when exceeded)

### Endpoint Summary

| Method | Path | Purpose | Success Status |
|---|---|---|---|
| `GET` | `/api/health` | Backend liveness, version, AI availability & max char limit | `200 OK` |
| `POST` | `/api/analyze` | Preserve verbatim request, extract candidates, run Evidence Gate, detect gaps/conflicts, rank questions | `200 OK` |
| `POST` | `/api/review` | Re-verify human-edited items against verbatim text & recompute issues, questions, readiness, traceability | `200 OK` |
| `POST` | `/api/brief` | Re-verify items and build Markdown draft report, client message & deliverables checklist | `200 OK` |
| `POST` | `/api/copilot` | Answer a question strictly from current request + verified analysis (with grounding gate) | `200 OK` |
| `POST` | `/api/chat` | Floating BriefReady Guide AI Q&A (≤80 plain words; `503` if AI unconfigured or fails) | `200 OK` / `503` |
| `POST` | `/api/account` | Register, sign in, or complete legacy password setup for a name ID | `200 OK` |
| `POST` | `/api/contact` | Save a contact/feedback message into SQLite and return a `SYN-XXXXXX` reference ID | `200 OK` |

---

### `GET /api/health`

**Response `200 OK`:**
```json
{
  "status": "ok",
  "version": "1.0.0",
  "ai_enabled": false,
  "ai_host": "",
  "max_chars": 8000
}
```

---

### `POST /api/analyze`

Runs deterministic rule extraction (plus optional AI extraction if `use_ai: true` and `ai_enabled: true`). If the AI fails, automatically falls back to rules and surfaces a clear `notice`.

**Request Body (`AnalyzeRequest`):**
```json
{
  "text": "Build a modern static website quickly with 5 pages. Include user login. Do not include a blog.",
  "use_ai": true
}
```

| Field | Type | Constraints | Default |
|---|---|---|---|
| `text` | `string` | Required, `1–8000` chars, non-blank, no `\x00`, **never trimmed** | — |
| `use_ai` | `boolean` | Optional | `true` |

**Response `200 OK` (`Analysis`):**
```json
{
  "items": [
    {
      "id": "a1b2c3d4e5f6",
      "field": "deliverable",
      "requirement": "Website",
      "status": "confirmed",
      "evidence": { "text": "website", "start": 22, "end": 29 },
      "explanation": "Stated directly in the request.",
      "question": "",
      "source": "rules",
      "excluded": false,
      "decision": { "state": "pending", "value": "", "acceptance_check": "" }
    }
  ],
  "issues": [
    {
      "id": "f6e5d4c3b2a1",
      "type": "conflict",
      "message": "A static site is requested, but \"User login and accounts\" normally needs a backend.",
      "quotes": ["static website", "Include user login"],
      "item_ids": ["static", "998877665544"],
      "source": "rules"
    }
  ],
  "questions": [
    {
      "item_id": "f6e5d4c3b2a1",
      "field": "feature",
      "question": "Please resolve: A static site is requested, but \"User login and accounts\" normally needs a backend.",
      "reason": "Contradictory statements can change the whole scope.",
      "score": 19,
      "status": "conflict"
    }
  ],
  "readiness": {
    "dimensions": [
      { "field": "deliverable", "label": "Deliverables", "state": "stated", "critical": true }
    ],
    "total": 8,
    "agreed": 0,
    "stated": 2,
    "open": 6,
    "critical_open": 3
  },
  "traceability": [
    {
      "item_id": "a1b2c3d4e5f6",
      "source_phrase": "website",
      "requirement": "Website",
      "decision": "To be confirmed",
      "acceptance_check": "Not defined"
    }
  ],
  "engine": "rules",
  "notice": ""
}
```

---

### `POST /api/review`

Re-runs deterministic evidence verification on browser-edited items. **Prevents forging:** an item with missing/invalid evidence or invented numbers is dropped and flagged as `unsupported`; a vague/hedged item cannot be escalated to `confirmed`; agreeing a non-`confirmed` item requires a non-empty `decision.value`.

**Request Body (`ReviewRequest`):**
```json
{
  "text": "<exact original request string>",
  "items": [ /* array of Requirement objects (max 150) */ ],
  "ai_issues": [ /* optional array of Issue objects carried from /api/analyze (max 60) */ ]
}
```

**Response `200 OK`:** Full `Analysis` object (same shape as `/api/analyze`).

---

### `POST /api/brief`

Re-verifies items identically to `/api/review` and builds exportable handoff artifacts.

**Request Body (`BriefRequest`):**
```json
{
  "text": "<exact original request string>",
  "title": "Studio Website Redesign",
  "items": [ /* Requirement[] (max 150) */ ],
  "ai_issues": [ /* Issue[] (max 60) */ ]
}
```

| Field | Type | Constraints | Default |
|---|---|---|---|
| `title` | `string` | Optional, max `120` chars | `"Project scope draft"` |
| `text`, `items`, `ai_issues` | — | Same as `ReviewRequest` | — |

**Response `200 OK` (`BriefResponse`):**
```json
{
  "markdown": "# Studio Website Redesign\n\nDraft for human review. It is not a contract, quote or project plan.\n...",
  "client_message": "Hello, before we commit to the work we need to settle a few points:\n\n1. ...",
  "checklist": [
    "Deliverables: Website (to be confirmed)",
    "Features: Contact form (to be confirmed)"
  ]
}
```

---

### `POST /api/copilot`

Grounded Q&A against the **current request and verified analysis only**. When AI is enabled, returned quotes are verified via `locate_quote()` and any invented numbers are rejected before replying (falls back to `rule_answer()` with a `notice`).

**Request Body (`CopilotRequest`):**
```json
{
  "text": "<exact original request string>",
  "items": [ /* Requirement[] (max 150) */ ],
  "ai_issues": [ /* Issue[] (max 60) */ ],
  "question": "Why is the deadline unclear?",
  "use_ai": true
}
```

| Field | Type | Constraints | Default |
|---|---|---|---|
| `question` | `string` | Required, `1–500` chars | — |
| `use_ai` | `boolean` | Optional | `true` |

**Response `200 OK` (`CopilotResponse`):**
```json
{
  "answer": "- Timing: quickly is Unclear (source: \"quickly\"). \"quickly\" gives no date or milestone.",
  "quotes": ["quickly"],
  "engine": "rules",
  "notice": ""
}
```

---

### `POST /api/chat`

Powers the floating **BriefReady Guide** using the configured AI service (`GUIDE_PROMPT`, capped at ~80 plain words). Returns `503` when AI is not configured or unreachable (the frontend automatically answers offline using `js/24-guide-brain.js`).

**Request Body (`ChatRequest`):**
```json
{
  "question": "How do I download my scope draft?"
}
```
*(Constraint: `question` is `1–500` chars.)*

**Response `200 OK`:**
```json
{
  "ok": true,
  "answer": "Open section 04 Archive after running an analysis, then press Download draft report..."
}
```

**Response `503 Service Unavailable`:**
```json
{ "detail": "AI is not configured." }
```

---

### `POST /api/account`

Handles name-ID registration, password sign-in, and one-time password setup for legacy accounts created prior to password hashing.

**Request Body (`AccountRequest`):**
```json
{
  "name": "souvik_01",
  "display_name": "Souvik",
  "mode": "register",
  "password": "your-password",
  "setup_password": false,
  "email": "user@example.com",
  "agreed": true,
  "updates": false
}
```

| Field | Type | Constraints | Default |
|---|---|---|---|
| `name` | `string` | Required, regex `^[A-Za-z0-9._-]{3,24}$` (case-insensitive key) | — |
| `display_name` | `string` | Optional, max `80` chars | `""` |
| `mode` | `"enter" \| "register"` | Required | — |
| `password` | `string` | Max `128` chars; min `6` chars when registering or setting legacy password | `""` |
| `setup_password` | `boolean` | Set `true` once to attach a password to a passwordless legacy row | `false` |
| `email` | `string` | Max `120` chars; required valid email when registering | `""` |
| `agreed` | `boolean` | Must be `true` when registering | `false` |
| `updates` | `boolean \| null` | Opt-in/out for `send_updates.py` emails | `null` |

**Responses `200 OK`:**
- Success: `{ "ok": true, "name": "souvik_01", "display_name": "Souvik", "updates": false }`
- Error (`ok: false`): `error` is one of `"taken"`, `"unknown"`, `"password_setup"`, `"password_weak"`, `"invalid_credentials"`, or `"consent"`.

---

### `POST /api/contact`

Stores a feedback, support, or collaboration inquiry inside SQLite (`messages` table).

**Request Body (`ContactRequest`):**
```json
{
  "name": "Ada Lovelace",
  "email": "ada@example.org",
  "reason": "Research Collaboration",
  "message": "Interested in evaluating the deterministic Evidence Gate."
}
```

| Field | Type | Constraints |
|---|---|---|
| `name` | `string` | Required, `1–120` chars |
| `email` | `string` | Required, valid email regex, max `120` chars |
| `reason` | `string` | Optional, max `80` chars |
| `message` | `string` | Required, `1–4000` chars |

**Response `200 OK`:**
```json
{
  "ok": true,
  "ref": "SYN-A1B2C3"
}
```

---

### Standard Error Responses

| Status | Meaning | Example Body |
|---|---|---|
| `413` | Request body exceeded `600,000` bytes | `{ "detail": "The request is too large." }` |
| `422` | Pydantic validation failure (never echoes client text) | `{ "detail": "text: The request is longer than 8000 characters." }` |
| `429` | Sliding-window per-IP rate limit exceeded | `{ "detail": "Too many requests. Wait a minute and try again." }` |
| `503` | `/api/chat` called while AI is unconfigured or unreachable | `{ "detail": "AI is not configured." }` |

---

## 9. Core Data Schemas & Field Reference

- **14 Scope Fields (`FIELD_LABELS`)**: `deliverable`, `feature`, `page_count`, `content_ownership`, `design`, `constraint`, `dependency`, `deadline`, `acceptance`, `hosting`, `responsibility`, `budget`, `quality`, `other`
- **8 Required Fields (`REQUIRED`)**: `deliverable`, `feature`, `page_count`, `content_ownership`, `constraint`, `deadline`, `acceptance`, `hosting` *(for non-digital deliverables, `hosting` and `feature` are not required)*
- **4 Critical Dimensions (`CRITICAL`)**: `deliverable`, `page_count`, `deadline`, `acceptance`
- **Requirement `status`**: `"confirmed"` · `"unclear"` · `"missing"`
- **Human `decision.state`**: `"pending"` · `"agreed"` · `"deferred"` · `"removed"`
- **Issue `type`**: `"conflict"` · `"duplicate"` · `"unsupported"` · `"warning"`
- **Extraction `source`**: `"rules"` · `"ai"` · `"system"`
- **Evidence offsets**: Unicode code-point `[start, end)` indices slicing directly into the unmodified `text`.

---

## 10. Storage Architecture (SQLite & Browser `localStorage`)

### Server SQLite (`data/briefready.db` — or `BRIEFREADY_DB`)

| Table | Columns | What Is Stored |
|---|---|---|
| `accounts` | `key` (PK), `name`, `email`, `updates` (0/1), `agreed_at`, `password_hash` (`pbkdf2_sha256$200000$<salt>$<hex>`), `display_name` | User accounts, update opt-ins, salted password hashes |
| `messages` | `ref` (PK `SYN-XXXXXX`), `name`, `email`, `reason`, `body`, `created_at` | Contact form submissions |

*Project drafts and approved scope copies are **never** stored on the server.*

### Browser `localStorage` Keys

| Key | Written By | Purpose |
|---|---|---|
| `synthopsis_briefready_state_v1::<userKey>` | `22-workbench-store.js` | Per-user saved workspace (request, analysis, edits, Copilot history, archive tab) |
| `synthopsis_briefready_approved_v1` | `27-changes.js` | Approved scope snapshots for deterministic change detection |
| `synthopsis_users_v1` | `auth-gate.js` | Local list of known name IDs (offline mode stores salted hashes, never plain text) |
| `synthopsis_profiles_v1` | `auth-gate.js` | Local display names / profile metadata |
| `synthopsis_tour_v1::<userKey>` | `25-tour.js` | Whether the first-visit spotlight tour has been completed |
| `synthopsis_tour_large` | `25-tour.js` | Spotlight tour larger-text preference (`on`/`off`) |
| `synthopsis_guide_voice` | `24-guide-chat.js` | Floating guide read-aloud preference (`on`/`off`) |
| `synthopsis-reduced-motion` | `16-motion-preferences.js` | Manual Calm / Full motion preference (`true`/`false`) |

---

## 11. Verification Gate & Question Ranking Formula

### Evidence Gate (Algorithm A + Number Grounding)
1. **Exact span check**: Normalizes case, curly quotes, dashes, and whitespace while mapping back to exact Unicode offsets. A candidate quote must start and end on word boundaries inside `text`.
2. **Invented-number guard**: AI claims are **rejected as `unsupported`** if they introduce any digit or number word absent from their quoted span.
3. **Meaning overlap check**: If an AI claim shares no meaningful word stems or numbers with its attached quotation, status is downgraded to `unclear`.
4. **Deterministic status**: Vague terms, hedged clauses, loose quantities (`"few"`, `"several"`), approximate ranges, missing owners/providers, or non-testable acceptance wording are classified as **`unclear`**—never `confirmed`.
5. **Re-verification on `/api/review`**: Even edited items sent from the browser are re-checked so unsupported claims cannot be forged into `confirmed`.

### Transparent Question Ranking

$$\text{score} = 3 \times \text{cost} + 2 \times \text{timing} + 1 \times \text{complexity} \quad (+1 \text{ for conflicts})$$

Each field carries fixed `(cost, timing, complexity)` ratings from `1` to `3` in `backend/app/analysis.py`:

| Field | Cost | Timing | Complexity | Score |
|---|---:|---:|---:|---:|
| `conflict` *(issue flag)* | 3 | 3 | 3 | **19** *(+1)* |
| `deliverable` | 3 | 3 | 3 | **18** |
| `feature` | 3 | 2 | 3 | **16** |
| `page_count` | 3 | 2 | 2 | **15** |
| `content_ownership` | 2 | 3 | 1 | **13** |
| `deadline` | 2 | 3 | 1 | **13** |
| `budget` | 3 | 1 | 1 | **12** |
| `constraint` | 2 | 2 | 2 | **12** |
| `acceptance` | 2 | 2 | 2 | **12** |
| `design` | 2 | 2 | 1 | **11** |
| `dependency` | 1 | 3 | 2 | **11** |
| `responsibility` | 2 | 1 | 1 | **9** |
| `quality` | 1 | 1 | 2 | **7** |
| `hosting` | 1 | 1 | 1 | **6** |
| `other` | 1 | 1 | 1 | **6** |

---

## 12. Security, Privacy & CSP Controls

- **Strict CSP Header** on non-doc routes:  
  `default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'`
- **Security Headers**: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`.
- **Zero external font/CDN dependencies** inside `frontend/` (safe for strict CSP & offline use).
- **Password Security**: Random 16-byte salt + `PBKDF2-HMAC-SHA256` (`200,000` iterations) + constant-time comparison (`secrets.compare_digest`).
- **Secret Protection**: API keys are loaded strictly server-side from `.env` / environment variables; `AIError` never leaks keys or raw upstream response bodies.
- **Prompt-Injection Framing**: Both client requests and Copilot context are explicitly marked as *data* in system prompts, and every AI reply is re-verified deterministically before reaching the UI.
- **DoS Hardening**: Request body capped at `600 KB` (including chunked requests via `BodyLimit`) and per-IP `POST` rate limit of `120/min`.
- **Right to Clear Local Data**: Users can wipe their local drafts, approved copies, and profile data directly via `Delete my data` (`27-changes.js`).

---

## 13. Testing, CI & Accuracy Evaluation

GitHub Actions (`.github/workflows/tests.yml`) runs both Python (`3.12`) and Node (`22`) suites on every push:

```sh
# 1. Install dependencies + pytest
pip install -r requirements.txt pytest

# 2. Backend & accuracy unit tests (14 tests in test_app.py + 1 in test_accuracy.py)
python -m pytest

# 3. Frontend change-detection, approval, deletion & print-escape tests (4 tests)
node --test tests/*.test.js

# 4. Score Python rule engine against accuracy_samples.json (10 draft samples)
python accuracy.py
```

*Note: `accuracy_samples.json` currently contains unreviewed draft labels; `accuracy.py` prints a warning reminding reviewers not to cite draft counts as final accuracy metrics.*

---

## 14. Daily Subscriber Updates Utility

`send_updates.py` emails opted-in subscribers (`SELECT email FROM accounts WHERE updates=1`) using the `SMTP_*` variables from `.env`, automatically appending opt-out instructions.

```sh
# Safe dry-run preview (counts subscribers, sends nothing)
python send_updates.py message.txt

# Deliver emails (requires SMTP_HOST, SMTP_USER, SMTP_PASSWORD in .env)
python send_updates.py message.txt --send
```

---

## 15. Production Hosting & Deployment

### Unified Single-Service Deployment (Recommended)
Deploy the full repository on any Python 3.10+ host (Render, Railway, Fly.io, VPS, Docker):
- **Build command:** `pip install -r requirements.txt`
- **Start command:** `uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port $PORT`
- **Environment variables:** Set `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` (optional), `RATE_LIMIT_PER_MINUTE`, and `BRIEFREADY_DB` pointing to a persistent volume if you want `accounts` and `messages` preserved across restarts.
- *(Warning: A public deployment shares your AI API quota across visitors with per-IP rate limiting only.)*

### Split Hosting (Netlify Frontend + Separate FastAPI Backend)
`netlify.toml` is preconfigured with `publish = "frontend"`.
1. Deploy `frontend/` to Netlify (or any static host).
2. In `frontend/config.js`, set your backend origin **without a trailing slash**:
   ```js
   window.BRIEFREADY_API_URL = "https://your-backend.example.com";
   ```
3. On the FastAPI backend `.env`, set:
   ```env
   ALLOWED_ORIGINS=https://your-site.netlify.app
   ```
*(Without setting `BRIEFREADY_API_URL`, a static Netlify deployment still works cleanly using the in-browser deterministic rule engine.)*

---

## 16. Known Limitations (Demo Transparency)

- **Word matching vs. comprehension:** The Evidence Gate proves quoted words occur verbatim—it cannot prove an AI model interpreted nuanced meaning correctly. Human review is mandatory.
- **English rule coverage:** `rules.py` and `21-workbench-engine.js` parse English phrasing and known patterns, so unusual phrasing will be missed.
- **Conflict detection scope:** Covers common patterns (counts, dates/durations, requested vs. excluded items, static vs. backend features, single vs. named pages, conflicting content ownership)—not every logical contradiction.
- **Change detection scope:** `27-changes.js` compares only requirements extracted by the English rule engine.
- **Browser-scoped drafts:** Project drafts and approved scope copies live in one browser's `localStorage` only (unencrypted). Only name IDs, salted password hashes, emails, update choices, and contact messages are stored in `data/briefready.db`.
- **External AI privacy:** When `LLM_API_KEY` is configured and `Use AI` is checked, client request text (and Guide questions) are transmitted to the selected provider.

---

## 17. Keyboard Shortcuts & Accessibility

- **`1` – `5`** *(outside inputs)*: Jump directly to `01 Origin`, `02 Cognition`, `03 Signals`, `04 Archive`, or `05 Contact us`.
- **`Esc`**: Close open modals, report preview, or mobile navigation drawer (restores focus to trigger).
- **Accessible landmarks & focus**: Semantic HTML5 landmarks, skip-to-content link, non-color-only `:focus-visible` outlines (Void + Signal Red), `aria-live` status updates, inline form errors directly beneath fields, and `prefers-reduced-motion` + manual **Calm / Full** motion toggle.

---

*© 2026 Synthopsis · BriefReady by Team CyberDodge. Draft exports are never automatically approved contracts, quotes, or guaranteed project plans.*
