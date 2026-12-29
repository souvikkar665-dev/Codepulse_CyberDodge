/* 23-workbench-render.js — Reactive DOM renderer for Cognition, Signals & Archive workbench */

(function (win, doc) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function provenanceLabel(item) {
    if (item.decision && item.decision.state === "agreed") return ["HUMAN CONFIRMED", "wb-badge--agreed"];
    if (item.decision && item.decision.state === "deferred") return ["DEFERRED", "wb-badge--subtle"];
    if (item.decision && item.decision.state === "removed") return ["REMOVED", "wb-badge--subtle"];
    if (item._edited) return ["HUMAN EDITED", "wb-badge--subtle"];
    if (item.source === "ai") return ["AI PROPOSED", "wb-badge--unclear"];
    if (item.status === "confirmed") return ["EVIDENCE VERIFIED", "wb-badge--confirmed"];
    return ["STILL UNRESOLVED", "wb-badge--missing"];
  }

  function statusBadge(status) {
    if (status === "confirmed") return `<span class="wb-badge wb-badge--confirmed">Confirmed</span>`;
    if (status === "unclear") return `<span class="wb-badge wb-badge--unclear">Unclear</span>`;
    return `<span class="wb-badge wb-badge--missing">Missing</span>`;
  }

  function fieldLabel(field) {
    return (app.modules.workbenchEngine && app.modules.workbenchEngine.FIELD_LABELS[field]) || field;
  }

  function renderHighlightedSource(text, items, issues, selectedId) {
    if (!text) return `<span class="type-label">No preserved request yet.</span>`;
    const conflictItemIds = new Set(issues.filter((i) => i.type === "conflict").flatMap((i) => i.item_ids || []));

    // Collect valid spans sorted by start asc, end desc
    const spans = items
      .filter((i) => i.evidence && i.decision.state !== "removed" && i.evidence.end > i.evidence.start)
      .map((i) => ({
        id: i.id,
        start: Math.max(0, Math.min(text.length, i.evidence.start)),
        end: Math.max(0, Math.min(text.length, i.evidence.end)),
        status: i.status,
        isSelected: i.id === selectedId,
        isConflict: conflictItemIds.has(i.id)
      }))
      .sort((a, b) => (a.start - b.start) || (b.end - a.end));

    // Render selected span on top if overlapping; build non-overlapping display slices
    const selectedSpan = spans.find((s) => s.isSelected);
    const chosen = selectedSpan ? [selectedSpan] : [];
    spans.forEach((sp) => {
      if (sp.isSelected) return;
      if (!chosen.some((c) => sp.start < c.end && c.start < sp.end)) {
        chosen.push(sp);
      }
    });
    chosen.sort((a, b) => a.start - b.start);

    let html = "";
    let cursor = 0;
    chosen.forEach((sp) => {
      if (sp.start > cursor) html += esc(text.slice(cursor, sp.start));
      const cls = ["src-mark"];
      if (sp.status === "unclear") cls.push("src-mark--unclear");
      if (sp.isConflict) cls.push("src-mark--conflict");
      if (sp.isSelected) cls.push("is-selected");
      html += `<mark class="${cls.join(" ")}" data-src-item="${esc(sp.id)}" tabindex="0" role="button" title="Jump to requirement">${esc(text.slice(sp.start, sp.end))}</mark>`;
      cursor = sp.end;
    });
    if (cursor < text.length) html += esc(text.slice(cursor));
    return html;
  }

  function renderCognition(wb) {
    const ta = doc.getElementById("intake-request-text");
    const titleEl = doc.getElementById("intake-project-title");
    const lockBar = doc.getElementById("intake-lock-banner");
    const charsEl = doc.querySelector("[data-intake-chars]");
    const wordsEl = doc.querySelector("[data-intake-words]");
    const stateEl = doc.querySelector("[data-intake-state]");
    const runBtn = doc.getElementById("intake-run-btn");
    const aiRow = doc.getElementById("intake-ai-row");
    const aiCheck = doc.getElementById("intake-ai-toggle");
    const engineNote = doc.querySelector("[data-intake-engine-note]");

    if (ta && !wb.sourceLocked && doc.activeElement !== ta && ta.value !== wb.draftText) {
      ta.value = wb.draftText;
    }
    if (ta) {
      ta.readOnly = wb.sourceLocked;
      if (wb.sourceLocked) ta.value = wb.originalText;
    }
    if (titleEl && doc.activeElement !== titleEl && titleEl.value !== wb.title) {
      titleEl.value = wb.title;
    }
    if (lockBar) lockBar.hidden = !wb.sourceLocked;

    const currentText = wb.sourceLocked ? wb.originalText : (ta ? ta.value : wb.draftText);
    const charCount = currentText.length;
    const wordCount = currentText.trim() ? currentText.trim().split(/\s+/).length : 0;
    if (charsEl) charsEl.textContent = String(charCount).toLocaleString();
    if (wordsEl) wordsEl.textContent = String(wordCount).toLocaleString();
    if (stateEl) {
      stateEl.textContent = wb.busy
        ? "REQUEST / PROCESSING"
        : wb.analysis
          ? "CANDIDATES / READY"
          : charCount >= 12
            ? "DRAFT / READY"
            : "IDLE";
    }
    if (runBtn) {
      runBtn.disabled = wb.busy;
      runBtn.innerHTML = wb.busy
        ? `<span>Processing request...</span><span class="btn__arrow">■</span>`
        : `<span>Analyse request</span><span class="btn__arrow" aria-hidden="true">→</span>`;
    }
    if (aiRow) aiRow.hidden = !wb.aiAvailable;
    if (aiCheck) aiCheck.checked = Boolean(wb.useAi && wb.aiAvailable);
    if (engineNote) {
      engineNote.textContent = wb.mode === "api"
        ? (wb.aiAvailable ? `Connected to FastAPI backend (${wb.aiHost || "AI"} + deterministic rules).` : "Connected to FastAPI backend (deterministic rule engine active; no API key).")
        : "Static mode — built-in deterministic rule engine active. Start FastAPI backend to enable optional AI extraction.";
    }

    doc.querySelectorAll("[data-wb-engine-label]").forEach((el) => {
      el.textContent = wb.busy ? "REQUEST / PROCESSING" : wb.healthNote;
    });
    doc.querySelectorAll("[data-wb-engine-dot]").forEach((dot) => {
      dot.classList.toggle("is-api", wb.mode === "api" && !wb.busy);
      dot.classList.toggle("is-busy", wb.busy);
    });
  }

  function renderSignals(wb) {
    const emptyEl = doc.getElementById("signals-empty");
    const wsEl = doc.getElementById("signals-workspace");
    const lowerEl = doc.getElementById("signals-lower");
    const mobileTabs = doc.getElementById("signals-mobile-tabs");
    const statusNotice = doc.getElementById("signals-notice");

    if (!wb.analysis) {
      if (emptyEl) emptyEl.hidden = false;
      if (wsEl) wsEl.hidden = true;
      if (lowerEl) lowerEl.hidden = true;
      if (mobileTabs) mobileTabs.hidden = true;
      if (statusNotice) statusNotice.hidden = true;
      return;
    }

    if (emptyEl) emptyEl.hidden = true;
    if (wsEl) wsEl.hidden = false;
    if (lowerEl) lowerEl.hidden = false;
    if (mobileTabs) mobileTabs.hidden = false;

    const a = wb.analysis;
    const activeItems = a.items.filter((i) => i.decision.state !== "removed");
    const confCount = activeItems.filter((i) => i.status === "confirmed").length;
    const uncCount = activeItems.filter((i) => i.status === "unclear").length;
    const missCount = activeItems.filter((i) => i.status === "missing").length;
    const flagCount = a.issues.length;

    const setTxt = (sel, v) => {
      const el = doc.querySelector(sel);
      if (el) el.textContent = String(v);
    };
    setTxt("[data-sig-confirmed]", confCount);
    setTxt("[data-sig-unclear]", uncCount);
    setTxt("[data-sig-missing]", missCount);
    setTxt("[data-sig-flags]", flagCount);
    setTxt("[data-sig-state-label]", flagCount > 0 ? "EVIDENCE / FLAGGED" : "EVIDENCE / VERIFIED");

    if (statusNotice) {
      statusNotice.hidden = !a.notice;
      statusNotice.textContent = a.notice || "";
    }

    // Mobile active pane switching
    doc.querySelectorAll("[data-sig-col]").forEach((col) => {
      col.classList.toggle("is-mobile-active", col.dataset.sigCol === wb.mobileSignalsPane);
    });
    doc.querySelectorAll("[data-mobile-pane]").forEach((btn) => {
      const act = btn.dataset.mobilePane === wb.mobileSignalsPane;
      btn.classList.toggle("is-active", act);
      btn.setAttribute("aria-selected", String(act));
    });

    // Col A: Verbatim Original Request
    const srcViewer = doc.getElementById("signals-source-viewer");
    if (srcViewer) {
      srcViewer.innerHTML = renderHighlightedSource(wb.originalText, a.items, a.issues, wb.selectedItemId);
    }

    // Col B: Candidate filter buttons + cards
    const conflictedIds = new Set(a.issues.filter((i) => i.type === "conflict").flatMap((i) => i.item_ids || []));
    doc.querySelectorAll("[data-cand-filter]").forEach((btn) => {
      const act = btn.dataset.candFilter === wb.candidateFilter;
      btn.classList.toggle("is-active", act);
      btn.setAttribute("aria-pressed", String(act));
    });

    const filtered = a.items.filter((i) => {
      if (wb.candidateFilter === "all") return true;
      if (wb.candidateFilter === "flagged") return conflictedIds.has(i.id);
      return i.status === wb.candidateFilter;
    });

    const candList = doc.getElementById("signals-cand-list");
    if (candList) {
      if (!filtered.length) {
        candList.innerHTML = `<div class="evidence-box"><span class="type-label">No candidates match this filter</span></div>`;
      } else {
        candList.innerHTML = filtered
          .map((item) => {
            const isSel = item.id === wb.selectedItemId;
            const isRem = item.decision.state === "removed";
            const isConf = conflictedIds.has(item.id);
            const [provTxt, provCls] = provenanceLabel(item);
            const spanTxt = item.evidence ? `@${item.evidence.start}–${item.evidence.end}` : "NO SPAN";
            return `
              <article class="cand-card ${isSel ? "is-selected" : ""} ${isRem ? "is-removed" : ""}" data-select-cand="${esc(item.id)}" tabindex="0" role="button" aria-pressed="${isSel}">
                <div class="cand-card__top">
                  <div class="cand-card__badges">
                    <span class="wb-badge wb-badge--subtle">${esc(fieldLabel(item.field))}</span>
                    ${statusBadge(item.status)}
                    ${isConf ? `<span class="wb-badge wb-badge--conflict">Conflict</span>` : ""}
                  </div>
                  <span class="type-coords">${esc(spanTxt)}</span>
                </div>
                <h4 class="cand-card__title">${esc(item.requirement)}</h4>
                <div class="cand-card__quote">${item.evidence ? `&ldquo;${esc(item.evidence.text)}&rdquo;` : "Not present in original request."}</div>
                <div class="cand-card__actions">
                  <span class="wb-badge ${provCls}">${esc(provTxt)}</span>
                  <div class="cand-card__btn-row">
                    <button type="button" class="micro-btn" data-jump-archive="${esc(item.id)}">Review</button>
                    <button type="button" class="micro-btn ${isRem ? "" : "micro-btn--danger"}" data-toggle-remove="${esc(item.id)}">${isRem ? "Restore" : "Remove"}</button>
                  </div>
                </div>
              </article>`;
          })
          .join("");
      }
    }

    // Col C: Evidence Gate inspector & issue flags
    const evPane = doc.getElementById("signals-evidence-panel");
    if (evPane) {
      const sel = a.items.find((i) => i.id === wb.selectedItemId) || a.items[0];
      const relatedIssues = sel ? a.issues.filter((iss) => (iss.item_ids || []).includes(sel.id)) : [];
      const globalIssues = a.issues.filter((iss) => iss.type === "unsupported" || iss.type === "conflict" || iss.type === "warning");

      let selHtml = `<div class="evidence-box"><span class="type-label">Select a candidate requirement in Column B to inspect its evidence.</span></div>`;
      if (sel) {
        const [provTxt, provCls] = provenanceLabel(sel);
        const canConfirm = sel.status === "confirmed" || Boolean((sel.decision.value || "").trim());
        selHtml = `
          <div class="evidence-box ${sel.status === "missing" || relatedIssues.length ? "evidence-box--signal" : ""}">
            <div class="u-flex u-justify-between u-items-center u-wrap u-gap-2">
              <span class="type-label type-label--void">${esc(fieldLabel(sel.field))} · GATE</span>
              ${statusBadge(sel.status)}
            </div>
            <h4 class="cand-card__title">${esc(sel.requirement)}</h4>
            ${sel.evidence
              ? `<div class="evidence-quote">&ldquo;${esc(sel.evidence.text)}&rdquo;</div><span class="type-coords">VERIFIED SUBSTRING · CHAR ${sel.evidence.start}–${sel.evidence.end}</span>`
              : `<div class="evidence-quote">No matching quotation exists in the original request.</div>`}
            <p class="type-body-sm">${esc(sel.explanation)}</p>
            <div class="u-flex u-wrap u-items-center u-gap-2">
              <span class="wb-badge ${provCls}">${esc(provTxt)}</span>
              ${sel.decision.state === "agreed"
                ? `<button type="button" class="micro-btn" data-quick-pending="${esc(sel.id)}">Re-open</button>`
                : `<button type="button" class="micro-btn" data-quick-confirm="${esc(sel.id)}" ${canConfirm ? "" : 'disabled title="Write the decided answer in Archive before confirming a Missing item"'}>Confirm (human)</button>`}
              <button type="button" class="micro-btn" data-jump-archive="${esc(sel.id)}">Edit in Archive →</button>
            </div>
            ${!canConfirm ? `<span class="type-coords" style="color: var(--color-signal-red);">UNCLEAR / MISSING — WRITE THE DECIDED ANSWER IN ARCHIVE TO CONFIRM.</span>` : ""}
          </div>`;
      }

      const issuesHtml = globalIssues.length
        ? `<div class="u-flex-col u-gap-2">
             <span class="type-label type-label--red">ACTIVE ISSUE FLAGS (${globalIssues.length})</span>
             ${globalIssues.map((iss) => `
               <div class="issue-card issue-card--${esc(iss.type)}">
                 <div class="u-flex u-justify-between u-items-center">
                   <span class="wb-badge wb-badge--${iss.type === "warning" ? "subtle" : esc(iss.type)}">${esc(iss.type)}</span>
                   <span class="type-coords">${esc(iss.source.toUpperCase())}</span>
                 </div>
                 <p class="type-body-sm" style="color: var(--color-void);">${esc(iss.message)}</p>
                 ${(iss.quotes || []).length ? `<div class="issue-card__quotes">${iss.quotes.map((q) => `<span class="issue-card__quote">&ldquo;${esc(q)}&rdquo;</span>`).join("")}</div>` : ""}
               </div>`).join("")}
           </div>`
        : `<div class="evidence-box"><span class="type-label type-label--ok">No conflict or unsupported-claim flags raised.</span></div>`;

      evPane.innerHTML = selHtml + issuesHtml;
    }

    // Scope Copilot thread
    const threadEl = doc.getElementById("copilot-thread");
    if (threadEl) {
      if (!wb.copilotThread.length) {
        threadEl.innerHTML = `<div class="copilot-msg copilot-msg--assistant"><span class="type-label">COPILOT / GROUNDED</span><p class="copilot-msg__answer">Ask about this request only. Every answer cites verified spans or states honestly that information is not provided.</p></div>`;
      } else {
        threadEl.innerHTML = wb.copilotThread.map((m) => {
          if (m.role === "user") {
            return `<div class="copilot-msg copilot-msg--user"><span class="type-label">Operator</span><p class="copilot-msg__answer">${esc(m.text)}</p></div>`;
          }
          const cites = (m.quotes || []).map((q) => `<button type="button" class="copilot-cite" data-cite-quote="${esc(q)}">&ldquo;${esc(q.slice(0, 48))}&rdquo;</button>`).join("");
          return `
            <div class="copilot-msg copilot-msg--assistant">
              <div class="u-flex u-justify-between u-items-center">
                <span class="type-label type-label--red">COPILOT / ${esc((m.engine || "rules").toUpperCase())}</span>
                <span class="type-coords">GROUNDED</span>
              </div>
              <p class="copilot-msg__answer">${esc(m.text)}</p>
              ${cites ? `<div class="copilot-cite-row">${cites}</div>` : ""}
              ${m.notice ? `<span class="type-coords">${esc(m.notice)}</span>` : ""}
            </div>`;
        }).join("");
        threadEl.scrollTop = threadEl.scrollHeight;
      }
    }

    // Clarification Queue (shared transparent ranking formula)
    const queueEl = doc.getElementById("signals-queue-list");
    if (queueEl) {
      if (!a.questions.length) {
        queueEl.innerHTML = `<div class="evidence-box"><span class="type-label type-label--ok">No open clarification questions remaining.</span></div>`;
      } else {
        queueEl.innerHTML = a.questions.map((q) => {
          const isConf = q.status === "conflict";
          const imp = isConf
            ? [3, 3, 3]
            : ((app.modules.workbenchEngine && app.modules.workbenchEngine.IMPACT[q.field]) || [1, 1, 1]);
          const formulaTag = isConf ? `C3 T3 X3 +1` : `C${imp[0]} T${imp[1]} X${imp[2]}`;
          return `
            <div class="queue-item ${isConf ? "queue-item--conflict" : ""}">
              <div class="queue-item__rank">
                <span class="queue-item__score">${esc(q.score)}</span>
                <span class="type-coords">${formulaTag}</span>
              </div>
              <div class="queue-item__content">
                <div class="queue-item__meta">
                  <div class="u-flex u-gap-1 u-wrap">
                    <span class="wb-badge wb-badge--subtle">${esc(fieldLabel(q.field))}</span>
                    <span class="wb-badge wb-badge--${isConf ? "conflict" : q.status === "missing" ? "missing" : "unclear"}">${esc(q.status)}</span>
                  </div>
                  ${!isConf ? `
                    <div class="u-flex u-gap-1">
                      <button type="button" class="micro-btn" data-q-defer="${esc(q.item_id)}">Defer</button>
                      <button type="button" class="micro-btn" data-jump-archive="${esc(q.item_id)}">Resolve →</button>
                    </div>` : `<button type="button" class="micro-btn" data-jump-archive="${esc(q.item_id)}">Inspect →</button>`}
                </div>
                <p class="queue-item__q">${esc(q.question)}</p>
                <p class="type-body-sm">${esc(q.reason)}</p>
              </div>
            </div>`;
        }).join("");
      }
    }
  }

  function renderArchive(wb) {
    const viewEl = doc.getElementById("archive-view");
    const reportChip = doc.querySelector("[data-report-state]");
    const reportNote = doc.querySelector("[data-report-note]");
    const retryBtn = doc.getElementById("report-retry-btn");
    const failToggle = doc.getElementById("report-sim-fail");

    if (failToggle) failToggle.checked = wb.simulateFailDownload;

    doc.querySelectorAll("[data-archive-tab]").forEach((tab) => {
      const act = tab.dataset.archiveTab === wb.archiveView;
      tab.classList.toggle("is-active", act);
      tab.setAttribute("aria-selected", String(act));
    });

    const countScope = wb.analysis ? wb.analysis.items.filter((i) => i.decision.state !== "removed").length : 0;
    const countQ = wb.analysis ? wb.analysis.questions.length : 0;
    const countOpen = wb.analysis ? wb.analysis.readiness.open : 0;
    const countTrace = wb.analysis ? wb.analysis.traceability.length : 0;
    const setTab = (id, v) => { const el = doc.querySelector(id); if (el) el.textContent = String(v).padStart(2, "0"); };
    setTab("[data-tab-cnt-scope]", countScope);
    setTab("[data-tab-cnt-questions]", countQ);
    setTab("[data-tab-cnt-readiness]", countOpen);
    setTab("[data-tab-cnt-trace]", countTrace);

    // Download state chip (exact required labels from PDF 4.3!)
    if (reportChip) {
      reportChip.className = "report-state-chip";
      if (!wb.analysis) {
        reportChip.textContent = "No confirmed scope yet";
        reportChip.classList.add("report-state-chip--warn");
      } else if (wb.reportState === "preparing") {
        reportChip.textContent = "Preparing report";
      } else if (wb.reportState === "failed") {
        reportChip.textContent = "Download failed";
        reportChip.classList.add("report-state-chip--error");
      } else if (wb.reportState === "no-confirmed") {
        reportChip.textContent = "No confirmed scope yet";
        reportChip.classList.add("report-state-chip--warn");
      } else {
        reportChip.textContent = "Report ready";
        reportChip.classList.add("report-state-chip--ok");
      }
    }
    if (reportNote) {
      reportNote.textContent = wb.reportState === "failed"
        ? wb.reportError
        : (!wb.analysis
          ? "Analyse a client request in Cognition first. Unresolved items stay clearly marked inside exported drafts."
          : wb.analysis.readiness.agreed === 0
            ? "You can still preview or download the draft right now — it will be labelled \"Draft — human review required\" with all Unclear/Missing/conflict items preserved."
            : "Draft report includes original request, evidence spans, conflicts, prioritised questions, human review log and full traceability chain.");
    }
    if (retryBtn) retryBtn.hidden = wb.reportState !== "failed";

    if (!viewEl) return;
    if (!wb.analysis) {
      viewEl.innerHTML = `
        <div class="evidence-box">
          <span class="type-label type-label--red">WORKBENCH / EMPTY</span>
          <h3 class="type-statement">No scope draft generated yet.</h3>
          <p class="type-body-sm">Paste an informal client request in Section 02 / Cognition and click Analyse request to populate the editable scope draft, question list, readiness breakdown and traceability chain.</p>
          <div><a href="#cognition" class="btn-secondary">Go to 02 Cognition →</a></div>
        </div>`;
      return;
    }

    const a = wb.analysis;

    if (wb.archiveView === "scope") {
      viewEl.innerHTML = `
        <div class="scope-list">
          ${a.items.map((item, idx) => {
            const [provTxt, provCls] = provenanceLabel(item);
            const isRem = item.decision.state === "removed";
            const isAgreed = item.decision.state === "agreed";
            const isOpen = item.status !== "confirmed" && !isAgreed && !isRem;
            return `
              <div class="scope-row ${isRem ? "is-removed" : ""} ${isAgreed ? "is-agreed" : ""} ${isOpen ? "is-open" : ""}" id="archive-row-${esc(item.id)}">
                <div class="scope-row__num">${String(idx + 1).padStart(2, "0")}</div>
                <div class="scope-row__main">
                  <div class="u-flex u-wrap u-gap-1 u-items-center">
                    <span class="wb-badge wb-badge--subtle">${esc(fieldLabel(item.field))}</span>
                    ${statusBadge(item.status)}
                    <span class="wb-badge ${provCls}">${esc(provTxt)}</span>
                  </div>
                  <input type="text" class="scope-inline-input" data-edit-req="${esc(item.id)}" value="${esc(item.requirement)}" aria-label="Requirement wording for ${esc(fieldLabel(item.field))}" ${isRem ? "disabled" : ""}>
                  <span class="type-coords">${item.evidence ? `SOURCE: "${esc(item.evidence.text)}"` : "SOURCE: (NOT IN REQUEST)"}</span>
                </div>
                <div class="scope-row__decision">
                  <label class="type-label" for="dec-${esc(item.id)}">Human decision / answer</label>
                  <input id="dec-${esc(item.id)}" type="text" class="scope-inline-input" data-edit-decision="${esc(item.id)}" value="${esc(item.decision.value || "")}" placeholder="${item.status === "missing" ? "Write agreed answer to confirm..." : "Optional refined decision / note"}" ${isRem ? "disabled" : ""}>
                  <label class="type-label" for="acc-${esc(item.id)}">Acceptance check</label>
                  <input id="acc-${esc(item.id)}" type="text" class="scope-inline-input" data-edit-accept="${esc(item.id)}" value="${esc(item.decision.acceptance_check || "")}" placeholder="How will we verify this is done?" ${isRem ? "disabled" : ""}>
                </div>
                <div class="scope-row__actions">
                  ${isRem
                    ? `<button type="button" class="micro-btn" data-toggle-remove="${esc(item.id)}">Restore item</button>`
                    : `
                      <button type="button" class="micro-btn" data-save-row="${esc(item.id)}">Save edits</button>
                      ${isAgreed
                        ? `<button type="button" class="micro-btn" data-quick-pending="${esc(item.id)}">Keep as Unclear / Pending</button>`
                        : `<button type="button" class="micro-btn" data-confirm-row="${esc(item.id)}">Confirm (human)</button>`}
                      <button type="button" class="micro-btn" data-q-defer="${esc(item.id)}">Defer for later</button>
                      <button type="button" class="micro-btn micro-btn--danger" data-toggle-remove="${esc(item.id)}">Remove</button>`}
                </div>
              </div>`;
          }).join("")}
        </div>`;
    } else if (wb.archiveView === "questions") {
      const clientMsg = app.modules.workbenchEngine.buildBrief(wb.title, wb.originalText, a).client_message;
      viewEl.innerHTML = `
        <div class="arch-q-head">
          <div>
            <span class="type-label">IMPACT-RANKED · 3×COST + 2×TIMING + 1×COMPLEXITY (+1 CONFLICT)</span>
            <p class="type-body-sm">${a.questions.length} open clarification question${a.questions.length === 1 ? "" : "s"} remaining.</p>
          </div>
          <button type="button" class="btn-tertiary" id="copy-client-msg-btn">Copy client message</button>
        </div>
        <div class="arch-q-list">
          ${a.questions.length ? a.questions.map((q) => `
            <div class="queue-item ${q.status === "conflict" ? "queue-item--conflict" : ""}">
              <div class="queue-item__rank">
                <span class="queue-item__score">${esc(q.score)}</span>
                <span class="type-coords">SCORE</span>
              </div>
              <div class="queue-item__content">
                <div class="queue-item__meta">
                  <span class="wb-badge wb-badge--subtle">${esc(fieldLabel(q.field))} · ${esc(q.status)}</span>
                  <button type="button" class="micro-btn" data-jump-scope="${esc(q.item_id)}">Edit answer in Scope →</button>
                </div>
                <p class="queue-item__q">${esc(q.question)}</p>
                <p class="type-body-sm">${esc(q.reason)}</p>
              </div>
            </div>`).join("") : `<div class="evidence-box"><span class="type-label type-label--ok">All client questions resolved.</span></div>`}
        </div>
        <div class="u-mt-4">
          <span class="type-label">Ready-to-send client message preview</span>
          <pre class="report-preview-pre u-mt-2">${esc(clientMsg)}</pre>
        </div>`;
    } else if (wb.archiveView === "readiness") {
      const r = a.readiness;
      const active = a.items.filter((i) => i.decision.state !== "removed");
      const confItems = active.filter((i) => i.status === "confirmed").length;
      const uncItems = active.filter((i) => i.status === "unclear").length;
      const missItems = active.filter((i) => i.status === "missing").length;
      viewEl.innerHTML = `
        <div class="readiness-grid">
          <div class="readiness-tile readiness-tile--ok"><span class="type-label">Areas Agreed</span><span class="readiness-tile__num">${r.agreed}/${r.total}</span></div>
          <div class="readiness-tile"><span class="type-label">Stated (Unapproved)</span><span class="readiness-tile__num">${r.stated}</span></div>
          <div class="readiness-tile readiness-tile--warn"><span class="type-label">Open Areas</span><span class="readiness-tile__num">${r.open}</span></div>
          <div class="readiness-tile readiness-tile--red"><span class="type-label">Critical Open</span><span class="readiness-tile__num">${r.critical_open}</span></div>
        </div>
        <p class="type-coords u-mt-2" style="margin-bottom: var(--space-3);">EXACT ITEM COUNTS: ${confItems} CONFIRMED · ${uncItems} UNCLEAR · ${missItems} MISSING · ${a.issues.length} FLAGS. NO OPAQUE AI READINESS PREDICTION.</p>
        <div class="dimension-grid">
          ${r.dimensions.map((d) => `
            <div class="dimension-row">
              <div>
                <span class="cand-card__title">${esc(d.label)}</span>
                ${d.critical ? `<span class="type-coords" style="display:block;color:var(--color-signal-red);">CRITICAL DECISION</span>` : `<span class="type-coords" style="display:block;">STANDARD AREA</span>`}
              </div>
              <span class="wb-badge wb-badge--${d.state === "agreed" ? "agreed" : d.state === "stated" ? "confirmed" : "missing"}">${esc(d.state)}</span>
            </div>`).join("")}
        </div>`;
    } else if (wb.archiveView === "traceability") {
      viewEl.innerHTML = `
        <div class="trace-table-wrap">
          <table class="trace-table">
            <thead>
              <tr>
                <th>Source phrase</th>
                <th>→ Requirement</th>
                <th>→ Decision</th>
                <th>→ Acceptance check</th>
              </tr>
            </thead>
            <tbody>
              ${a.traceability.map((row) => `
                <tr>
                  <td>${esc(row.source_phrase)}</td>
                  <td><strong>${esc(row.requirement)}</strong></td>
                  <td>${esc(row.decision)}</td>
                  <td>${esc(row.acceptance_check)}</td>
                </tr>`).join("")}
            </tbody>
          </table>
        </div>`;
    }
  }

  function renderAll(wb) {
    renderCognition(wb);
    renderSignals(wb);
    renderArchive(wb);
  }

  function bindEvents() {
    const store = app.modules.workbenchStore;
    const wb = store.state;

    // Cognition editor input
    const ta = doc.getElementById("intake-request-text");
    const titleEl = doc.getElementById("intake-project-title");
    const errEl = doc.getElementById("intake-error");
    const warnBar = doc.getElementById("intake-warning-bar");

    if (ta) {
      ta.addEventListener("input", () => {
        if (wb.sourceLocked) return;
        wb.draftText = ta.value;
        if (errEl) errEl.hidden = true;
        renderCognition(wb);
      });
    }
    if (titleEl) {
      titleEl.addEventListener("input", () => {
        wb.title = titleEl.value;
      });
    }

    const aiCheck = doc.getElementById("intake-ai-toggle");
    if (aiCheck) {
      aiCheck.addEventListener("change", () => {
        wb.useAi = aiCheck.checked;
      });
    }

    // Sample preset buttons with unsaved-replacement warning (PDF 2.3)
    doc.querySelectorAll("[data-sample-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.sampleKey;
        const sample = store.SAMPLES[key];
        if (!sample) return;
        const current = (ta ? ta.value : "").trim();
        const isDifferentFromSample = current.length > 0 && !Object.values(store.SAMPLES).some((s) => s.text.trim() === current);
        if (isDifferentFromSample && !wb.sourceLocked) {
          wb.dirtyReplaceTarget = sample;
          if (warnBar) warnBar.hidden = false;
          return;
        }
        wb.sourceLocked = false;
        wb.title = sample.title;
        wb.draftText = sample.text;
        if (ta) ta.value = sample.text;
        if (titleEl) titleEl.value = sample.title;
        if (errEl) errEl.hidden = true;
        if (warnBar) warnBar.hidden = true;
        renderCognition(wb);
        store.toast(`Loaded sample: ${sample.title}`);
      });
    });

    const confirmReplace = doc.getElementById("intake-replace-yes");
    const cancelReplace = doc.getElementById("intake-replace-no");
    if (confirmReplace) {
      confirmReplace.addEventListener("click", () => {
        if (wb.dirtyReplaceTarget) {
          wb.sourceLocked = false;
          wb.title = wb.dirtyReplaceTarget.title;
          wb.draftText = wb.dirtyReplaceTarget.text;
          if (ta) ta.value = wb.draftText;
          if (titleEl) titleEl.value = wb.title;
          wb.dirtyReplaceTarget = null;
        }
        if (warnBar) warnBar.hidden = true;
        renderCognition(wb);
      });
    }
    if (cancelReplace) {
      cancelReplace.addEventListener("click", () => {
        wb.dirtyReplaceTarget = null;
        if (warnBar) warnBar.hidden = true;
      });
    }

    const unlockBtn = doc.getElementById("intake-unlock-btn");
    if (unlockBtn) {
      unlockBtn.addEventListener("click", () => {
        store.unlockSource();
        if (ta) ta.focus();
      });
    }

    const runBtn = doc.getElementById("intake-run-btn");
    if (runBtn) {
      runBtn.addEventListener("click", async () => {
        const textVal = wb.sourceLocked ? wb.originalText : (ta ? ta.value : wb.draftText);
        const res = await store.analyse(textVal, titleEl ? titleEl.value : wb.title);
        if (!res.ok) {
          if (errEl) {
            errEl.textContent = res.error;
            errEl.hidden = false;
          }
          if (ta) ta.focus();
          return;
        }
        if (errEl) errEl.hidden = true;
        store.toast("Analysis complete — review evidence in 03 / Signals");
        const sig = doc.getElementById("signals");
        if (sig) sig.scrollIntoView({ behavior: app.state.reducedMotion ? "auto" : "smooth", block: "start" });
      });
    }

    // Mobile Signals tabs
    doc.querySelectorAll("[data-mobile-pane]").forEach((btn) => {
      btn.addEventListener("click", () => store.setMobilePane(btn.dataset.mobilePane));
    });

    // Candidate filter buttons
    doc.querySelectorAll("[data-cand-filter]").forEach((btn) => {
      btn.addEventListener("click", () => store.setCandidateFilter(btn.dataset.candFilter));
    });

    // Custom Evidence Gate tester (AT-07)
    const gateForm = doc.getElementById("gate-test-form");
    if (gateForm) {
      gateForm.addEventListener("submit", (evt) => {
        evt.preventDefault();
        const claim = doc.getElementById("gate-claim-input").value;
        const quote = doc.getElementById("gate-quote-input").value;
        const out = doc.getElementById("gate-test-result");
        const r = store.testCustomClaim(claim, quote);
        if (out) {
          out.hidden = false;
          out.textContent = r.message;
          out.className = "wb-badge " + (r.ok ? "wb-badge--confirmed" : "wb-badge--unsupported");
          out.style.whiteSpace = "normal";
          out.style.padding = "6px 8px";
        }
      });
    }

    // Scope Copilot form & chips
    const copilotForm = doc.getElementById("copilot-form");
    const copilotInput = doc.getElementById("copilot-input");
    if (copilotForm && copilotInput) {
      copilotForm.addEventListener("submit", (evt) => {
        evt.preventDefault();
        const q = copilotInput.value.trim();
        if (!q) return;
        copilotInput.value = "";
        store.askCopilot(q);
      });
    }
    doc.querySelectorAll("[data-copilot-chip]").forEach((chip) => {
      chip.addEventListener("click", () => store.askCopilot(chip.dataset.copilotChip));
    });

    // Archive tabs
    doc.querySelectorAll("[data-archive-tab]").forEach((tab) => {
      tab.addEventListener("click", () => store.setArchiveView(tab.dataset.archiveTab));
    });

    // Report actions
    const previewBtn = doc.getElementById("report-preview-btn");
    const dlBtn = doc.getElementById("report-download-btn");
    const copyBtn = doc.getElementById("report-copy-btn");
    const retryBtn = doc.getElementById("report-retry-btn");
    const failToggle = doc.getElementById("report-sim-fail");
    const modal = doc.getElementById("report-modal");
    const modalPre = doc.getElementById("report-preview-pre");
    const modalClose = doc.getElementById("report-modal-close");
    const modalDl = doc.getElementById("report-modal-download");
    const modalCopy = doc.getElementById("report-modal-copy");

    const openPreview = async () => {
      if (!wb.analysis) { store.toast("Analyse a request first."); return; }
      const rpt = await store.buildReport();
      if (modalPre && rpt) modalPre.textContent = rpt.markdown;
      if (modal) {
        modal.classList.add("is-open");
        modal.setAttribute("aria-hidden", "false");
        app.state.modalOpen = true;
        doc.body.style.overflow = "hidden";
        if (modalClose) modalClose.focus();
      }
    };
    const closePreview = () => {
      if (!modal) return;
      modal.classList.remove("is-open");
      modal.setAttribute("aria-hidden", "true");
      app.state.modalOpen = false;
      doc.body.style.overflow = "";
    };

    if (previewBtn) previewBtn.addEventListener("click", openPreview);
    if (dlBtn) dlBtn.addEventListener("click", () => store.downloadReport());
    if (retryBtn) retryBtn.addEventListener("click", () => { wb.simulateFailDownload = false; store.downloadReport(); });
    if (copyBtn) copyBtn.addEventListener("click", async () => {
      if (!wb.analysis) { store.toast("Analyse a request first."); return; }
      const rpt = await store.buildReport();
      store.copyText(rpt.markdown, "Draft report");
    });
    if (failToggle) failToggle.addEventListener("change", () => { wb.simulateFailDownload = failToggle.checked; });
    if (modalClose) modalClose.addEventListener("click", closePreview);
    if (modalDl) modalDl.addEventListener("click", () => store.downloadReport());
    if (modalCopy) modalCopy.addEventListener("click", async () => {
      const rpt = wb.lastReport || await store.buildReport();
      if (rpt) store.copyText(rpt.markdown, "Draft report");
    });
    if (modal) {
      modal.addEventListener("click", (evt) => { if (evt.target === modal) closePreview(); });
      doc.addEventListener("keydown", (evt) => { if (evt.key === "Escape" && modal.classList.contains("is-open")) closePreview(); });
    }

    // Delegated clicks across dynamically rendered Signals & Archive containers
    doc.addEventListener("click", (evt) => {
      const t = evt.target;
      if (!(t instanceof Element)) return;

      const citeBtn = t.closest("[data-cite-quote]");
      if (citeBtn && wb.analysis) {
        const qTxt = citeBtn.dataset.citeQuote;
        const match = wb.analysis.items.find((i) => i.evidence && i.evidence.text === qTxt);
        if (match) {
          store.setSelected(match.id);
          const src = doc.querySelector(`[data-src-item="${match.id}"]`);
          if (src) src.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        return;
      }

      const srcMark = t.closest("[data-src-item]");
      if (srcMark) {
        store.setSelected(srcMark.dataset.srcItem);
        return;
      }

      const remBtn = t.closest("[data-toggle-remove]");
      if (remBtn) {
        evt.stopPropagation();
        store.updateItem(remBtn.dataset.toggleRemove, (it) => {
          it.decision.state = it.decision.state === "removed" ? "pending" : "removed";
        });
        return;
      }

      const quickConfirm = t.closest("[data-quick-confirm]");
      if (quickConfirm) {
        evt.stopPropagation();
        store.updateItem(quickConfirm.dataset.quickConfirm, (it) => {
          it.decision.state = "agreed";
          it._provenance = "confirmed";
        });
        store.toast("Confirmed by human reviewer");
        return;
      }

      const quickPending = t.closest("[data-quick-pending]");
      if (quickPending) {
        evt.stopPropagation();
        store.updateItem(quickPending.dataset.quickPending, (it) => {
          it.decision.state = "pending";
        });
        return;
      }

      const deferBtn = t.closest("[data-q-defer]");
      if (deferBtn) {
        evt.stopPropagation();
        store.updateItem(deferBtn.dataset.qDefer, (it) => {
          it.decision.state = "deferred";
        });
        store.toast("Marked deferred for later");
        return;
      }

      const saveRow = t.closest("[data-save-row]");
      if (saveRow) {
        const id = saveRow.dataset.saveRow;
        const reqIn = doc.querySelector(`[data-edit-req="${id}"]`);
        const decIn = doc.querySelector(`[data-edit-decision="${id}"]`);
        const accIn = doc.querySelector(`[data-edit-accept="${id}"]`);
        store.updateItem(id, (it) => {
          if (reqIn && reqIn.value.trim()) it.requirement = reqIn.value.trim();
          if (decIn) it.decision.value = decIn.value.trim();
          if (accIn) it.decision.acceptance_check = accIn.value.trim();
          it._edited = true;
        });
        store.toast("Edits saved to scope draft");
        return;
      }

      const confirmRow = t.closest("[data-confirm-row]");
      if (confirmRow) {
        const id = confirmRow.dataset.confirmRow;
        const reqIn = doc.querySelector(`[data-edit-req="${id}"]`);
        const decIn = doc.querySelector(`[data-edit-decision="${id}"]`);
        const accIn = doc.querySelector(`[data-edit-accept="${id}"]`);
        const current = wb.analysis && wb.analysis.items.find((i) => i.id === id);
        if (current && current.status !== "confirmed" && (!decIn || !decIn.value.trim())) {
          store.toast("Write the agreed answer first to confirm an Unclear/Missing item.");
          if (decIn) decIn.focus();
          return;
        }
        store.updateItem(id, (it) => {
          if (reqIn && reqIn.value.trim()) it.requirement = reqIn.value.trim();
          if (decIn) it.decision.value = decIn.value.trim();
          if (accIn) it.decision.acceptance_check = accIn.value.trim();
          it.decision.state = "agreed";
          it._edited = true;
        });
        store.toast("Human confirmation recorded");
        return;
      }

      const jumpArch = t.closest("[data-jump-archive], [data-jump-scope]");
      if (jumpArch) {
        evt.stopPropagation();
        const id = jumpArch.dataset.jumpArchive || jumpArch.dataset.jumpScope;
        store.setArchiveView("scope");
        const arch = doc.getElementById("archive");
        if (arch) arch.scrollIntoView({ behavior: app.state.reducedMotion ? "auto" : "smooth", block: "start" });
        setTimeout(() => {
          const row = doc.getElementById(`archive-row-${id}`);
          if (row) {
            row.scrollIntoView({ behavior: "smooth", block: "center" });
            row.style.outline = "2px solid var(--color-signal-red)";
            setTimeout(() => { row.style.outline = ""; }, 1400);
          }
        }, 350);
        return;
      }

      if (t.id === "copy-client-msg-btn" && wb.analysis) {
        const msg = app.modules.workbenchEngine.buildBrief(wb.title, wb.originalText, wb.analysis).client_message;
        store.copyText(msg, "Client message");
        return;
      }

      const selCard = t.closest("[data-select-cand]");
      if (selCard) {
        store.setSelected(selCard.dataset.selectCand);
        const mark = doc.querySelector(`[data-src-item="${selCard.dataset.selectCand}"]`);
        if (mark) mark.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
  }

  app.modules.workbenchRender = {
    init() {
      if (!doc.getElementById("intake-request-text")) return;
      const store = app.modules.workbenchStore;
      store.load();
      store.subscribe(renderAll);
      bindEvents();
      renderAll(store.state);
      store.checkHealth();
    }
  };
})(window, document);
