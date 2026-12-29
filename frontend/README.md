# Synthopsis — BriefReady Frontend Interface

S++ editorial laboratory frontend for **BriefReady (Team CyberDodge)** built with direct HTML, CSS and JavaScript, strict `default-src 'self'` CSP compliance (zero external CDN requests), and an exact five-section architecture:

1. **01 / Origin** *(outside workbench)* — Sculpted geometric wordmark, archival specimen plates, concise problem framing, and single clipped Signal Red entry CTA (`Analyse a request →`).
2. **02 / Cognition** *(workbench 1 of 3)* — Request intake with three functional zones: verbatim Source panel (presets + unsaved-replacement warning + post-run lock), Analysis panel (5 capabilities), and Run summary (`Analyse request`).
3. **03 / Signals** *(workbench 2 of 3)* — Evidence & clarification workspace: 3-column desktop chamber (`Col A: Original request` with clickable highlight spans, `Col B: Candidate requirements` with filter pills & flags, `Col C: Evidence Gate & Issues` + custom claim gate tester), plus **Scope Copilot** (grounded citations only) and transparently ranked **Clarification Queue** (`score = 3×cost + 2×timing + 1×complexity`, +1 conflict). Mobile sequences cleanly through `Source → Candidates → Evidence` tabs.
4. **04 / Archive** *(workbench 3 of 3)* — Editable scope draft with provenance badges (`AI proposed`, `Evidence verified`, `Human edited`, `Human confirmed`, `Still unresolved`), Question list (`Copy client message`), transparent Readiness breakdown, Traceability matrix (`source phrase → requirement → decision → acceptance check`), and required **Download draft report** chamber (`Preview report`, `Copy report content`, failure simulation + `Retry download`, and explicit draft states).
5. **05 / Contact us** *(outside workbench)* — Calm feedback, support and collaboration form with inline validation and confirmation panel. With the server running, the message is stored there.

## Backend Connection & Offline Fallback

- When served from the FastAPI backend (`GET /api/health` returns `200`), the workbench calls `/api/analyze`, `/api/review`, `/api/brief` and `/api/copilot` directly.
- When opened statically or offline (`file://` or static host), the built-in deterministic engine in `js/21-workbench-engine.js` mirrors the backend rule logic seamlessly.
- Refreshing the browser preserves the original request and decisions in `localStorage`.
- Sign-in requires a name ID and password (stored as a salted hash). Existing members must enter their ID and password too. The server stores name IDs, password hashes, emails, update choices and contact messages, not drafts.
- `js/27-changes.js`: approved copies, change detection, Save as PDF and Delete my data.
