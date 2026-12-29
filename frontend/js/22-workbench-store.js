/* 22-workbench-store.js — BriefReady workbench state store, FastAPI connector & persistence */

(function (win) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  // One saved workspace per name ID
  const storageKey = () =>
    "synthopsis_briefready_state_v1" + (app.gate ? "::" + app.gate.userKey() : "");

  const SAMPLES = {
    vague: {
      title: "Studio Website Redesign",
      text: "Hi team, we need a modern website built quickly for our architecture studio. It should look premium and clean, work on mobile, and have a contact form and photo gallery. We will provide the logo later. Let us know when you can start!"
    },
    conflict: {
      title: "E-Commerce Launch Brief",
      text: "We want a static website with 5 pages: home, about, shop, blog and contact. Actually keep it to 1 page if possible. Please include user login and online payments via Razorpay. We need it ready by 15 January 2027, and final launch must be within 2 weeks. We will send the product photos, and you will provide all product photos and descriptions. Do not include a blog."
    },
    detailed: {
      title: "Clinic Booking Portal",
      text: "Build a responsive 4-page clinic website (home, doctors, booking, contact pages) with an online booking form and WhatsApp button. Our team will supply all text and photos before kickoff. We already have hosting on Netlify and a domain name. Target delivery is 30 January 2027. Done when all 4 pages load under 2 seconds on mobile and a test booking emails reception. Budget is ₹45,000. No online payments."
    }
  };

  const wb = (app.workbench = {
    mode: "checking", // "api" | "local" | "checking"
    serverVersion: "",
    maxChars: 8000,
    aiAvailable: false,
    aiHost: "",
    useAi: true,
    busy: false,
    sourceLocked: false,
    dirtyReplaceTarget: null,
    title: "Project scope draft",
    originalText: "",
    draftText: "",
    analysis: null,
    aiIssues: [],
    selectedItemId: null,
    candidateFilter: "all",
    mobileSignalsPane: "source", // source | candidates | evidence
    archiveView: "scope", // scope | questions | readiness | traceability
    copilotThread: [],
    reportState: "idle", // idle | no-confirmed | preparing | ready | failed
    reportError: "",
    lastReport: null,
    simulateFailDownload: false,
    analysisDate: "",
    draftVersion: 1,
    healthNote: "Checking backend...",
    listeners: new Set()
  });

  function emit() {
    save();
    wb.listeners.forEach((fn) => {
      try { fn(wb); } catch (e) { /* listener error isolated */ }
    });
  }

  function subscribe(fn) {
    wb.listeners.add(fn);
    return () => wb.listeners.delete(fn);
  }

  function save() {
    try {
      const payload = {
        title: wb.title,
        originalText: wb.originalText,
        draftText: wb.draftText,
        sourceLocked: wb.sourceLocked,
        analysis: wb.analysis,
        aiIssues: wb.aiIssues,
        selectedItemId: wb.selectedItemId,
        archiveView: wb.archiveView,
        copilotThread: wb.copilotThread.slice(-16),
        analysisDate: wb.analysisDate,
        draftVersion: wb.draftVersion
      };
      win.localStorage.setItem(storageKey(), JSON.stringify(payload));
    } catch (e) {
      /* localStorage unavailable in private mode */
    }
  }

  function load() {
    try {
      const raw = win.localStorage.getItem(storageKey());
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d && typeof d === "object") {
        wb.title = typeof d.title === "string" ? d.title : wb.title;
        wb.originalText = typeof d.originalText === "string" ? d.originalText : "";
        wb.draftText = typeof d.draftText === "string" ? d.draftText : wb.originalText;
        wb.sourceLocked = Boolean(d.sourceLocked && d.analysis);
        wb.analysis = d.analysis || null;
        wb.aiIssues = Array.isArray(d.aiIssues) ? d.aiIssues : [];
        wb.selectedItemId = d.selectedItemId || null;
        wb.archiveView = d.archiveView || "scope";
        wb.copilotThread = Array.isArray(d.copilotThread) ? d.copilotThread : [];
        wb.analysisDate = d.analysisDate || "";
        wb.draftVersion = Number(d.draftVersion) || 1;
        syncReportBaseState();
      }
    } catch (e) {
      /* ignore corrupt storage */
    }
  }

  function syncReportBaseState() {
    if (!wb.analysis) {
      wb.reportState = "idle";
      return;
    }
    if (wb.reportState === "failed" || wb.reportState === "preparing") return;
    wb.reportState = wb.analysis.readiness.agreed === 0 ? "no-confirmed" : "ready";
  }

  function toast(msg) {
    let el = document.getElementById("wb-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "wb-toast";
      el.className = "wb-toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("is-visible");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("is-visible"), 2600);
  }

  function apiBase() {
    if (app.apiBase) return app.apiBase();
    if (win.BRIEFREADY_API_URL) return String(win.BRIEFREADY_API_URL).replace(/\/$/, "");
    return "";
  }

  async function checkHealth() {
    const base = apiBase();
    if (win.location.protocol === "file:" && !base) {
      wb.mode = "local";
      wb.aiAvailable = false;
      wb.healthNote = "LOCAL / OFFLINE RULES";
      emit();
      return;
    }
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 1600);
      const res = await fetch(`${base}/api/health`, { signal: ctrl.signal });
      clearTimeout(t);
      if (res.ok) {
        const info = await res.json();
        if (info && info.status === "ok") {
          wb.mode = "api";
          wb.serverVersion = info.version || "";
          wb.maxChars = Number(info.max_chars) || 8000;
          wb.aiAvailable = Boolean(info.ai_enabled);
          wb.aiHost = info.ai_host || "";
          wb.healthNote = wb.aiAvailable ? `API / AI + RULES` : "API / RULES ENGINE";
          emit();
          return;
        }
      }
    } catch (e) {
      /* Static host or server unreachable */
    }
    wb.mode = "local";
    wb.aiAvailable = false;
    wb.healthNote = "LOCAL / RULES ENGINE";
    emit();
  }

  function setStatusPills(engineText, isBusy) {
    document.querySelectorAll("[data-wb-engine-label]").forEach((el) => {
      el.textContent = engineText;
    });
    document.querySelectorAll("[data-wb-engine-dot]").forEach((dot) => {
      dot.classList.toggle("is-api", wb.mode === "api" && !isBusy);
      dot.classList.toggle("is-busy", Boolean(isBusy));
    });
  }

  async function analyse(text, title) {
    const cleanText = String(text || "");
    if (!cleanText.trim() || cleanText.trim().length < 12) {
      return { ok: false, error: "Please enter at least 12 characters describing the client request before running analysis." };
    }
    wb.busy = true;
    wb.title = (title || wb.title || "Project scope draft").trim().slice(0, 120);
    wb.originalText = cleanText;
    wb.draftText = cleanText;
    wb.sourceLocked = true;
    wb.analysisDate = new Date().toISOString().slice(0, 10);
    wb.draftVersion += wb.analysis ? 1 : 0;
    wb.copilotThread = [];
    setStatusPills("REQUEST / PROCESSING", true);
    emit();

    const eng = app.modules.workbenchEngine;
    let result = null;
    if (wb.mode === "api") {
      try {
        const res = await fetch(`${apiBase()}/api/analyze`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: cleanText, use_ai: wb.useAi && wb.aiAvailable })
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.detail || `HTTP ${res.status}`);
        }
        result = await res.json();
      } catch (e) {
        result = eng.analyse(cleanText, `Live backend unavailable (${e.message}). Local deterministic rule engine ran instead; your original request was preserved.`);
      }
    } else {
      await new Promise((r) => setTimeout(r, 220));
      result = eng.analyse(cleanText, "");
    }

    // Tag provenance metadata cleanly on each item
    result.items.forEach((item) => {
      item._edited = false;
      item._provenance = item.source === "ai" ? "ai" : (item.status === "missing" ? "unresolved" : "verified");
    });

    wb.analysis = result;
    wb.aiIssues = (result.issues || []).filter((i) => i.source === "ai" || i.type === "duplicate" || i.type === "unsupported");
    wb.selectedItemId = result.items.length ? result.items[0].id : null;
    wb.busy = false;
    syncReportBaseState();
    setStatusPills(wb.healthNote, false);
    emit();
    return { ok: true };
  }

  async function syncReview(mutatedItems, extraIssues) {
    if (!wb.analysis) return;
    const eng = app.modules.workbenchEngine;
    const carry = extraIssues ? [...wb.aiIssues, ...extraIssues] : wb.aiIssues;
    const metaById = Object.fromEntries(mutatedItems.map((i) => [i.id, { _edited: i._edited, _note: i._note, _provenance: i._provenance }]));
    const cleanItems = mutatedItems.map((i) => {
      const copy = JSON.parse(JSON.stringify(i));
      delete copy._edited;
      delete copy._note;
      delete copy._provenance;
      return copy;
    });

    let updated = null;
    if (wb.mode === "api") {
      try {
        const res = await fetch(`${apiBase()}/api/review`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: wb.originalText, items: cleanItems, ai_issues: carry })
        });
        if (res.ok) updated = await res.json();
      } catch (e) { /* fallback to local review */ }
    }
    if (!updated) {
      updated = eng.review(wb.originalText, cleanItems, carry);
    }
    updated.items.forEach((i) => {
      const meta = metaById[i.id] || {};
      i._edited = Boolean(meta._edited);
      i._note = meta._note || "";
      if (i.decision.state === "agreed") i._provenance = "confirmed";
      else if (meta._edited) i._provenance = "edited";
      else if (i.status === "confirmed") i._provenance = "verified";
      else if (i.source === "ai") i._provenance = "ai";
      else i._provenance = "unresolved";
    });
    wb.analysis = updated;
    wb.aiIssues = updated.issues.filter((i) => i.source === "ai" || i.type === "duplicate" || i.type === "unsupported");
    if (wb.selectedItemId && !updated.items.some((i) => i.id === wb.selectedItemId)) {
      wb.selectedItemId = updated.items.length ? updated.items[0].id : null;
    }
    syncReportBaseState();
    emit();
  }

  function testCustomClaim(claimText, quoteText) {
    if (!wb.analysis) return { ok: false, message: "Run an analysis first." };
    const eng = app.modules.workbenchEngine;
    const claim = String(claimText || "").trim();
    const quote = String(quoteText || "").trim();
    if (!claim) return { ok: false, message: "Enter a candidate claim to test." };

    const ev = eng.locateQuote(wb.originalText, quote);
    if (!ev) {
      const iss = {
        id: "unsup-custom-" + Date.now(),
        type: "unsupported",
        source: "ai",
        item_ids: [],
        quotes: quote ? [quote.slice(0, 200)] : [],
        message: `Unsupported claim rejected by Evidence Gate: "${claim.slice(0, 140)}". Quotation does not exist in the original request — cannot become Confirmed.`
      };
      wb.aiIssues.push(iss);
      syncReview(wb.analysis.items, [iss]);
      return { ok: false, message: "BLOCKED — UNSUPPORTED: quotation not found in the original request. Flagged in Issues and cannot be promoted to Confirmed." };
    }

    const extraNums = eng.unsupportedNumbers(claim, ev.text);
    if (extraNums.length) {
      const iss = {
        id: "unsup-num-" + Date.now(),
        type: "unsupported",
        source: "ai",
        item_ids: [],
        quotes: [ev.text],
        message: `Unsupported claim rejected by Evidence Gate: "${claim.slice(0, 140)}" adds number(s) (${extraNums.join(", ")}) absent from the quoted span.`
      };
      wb.aiIssues.push(iss);
      syncReview(wb.analysis.items, [iss]);
      return { ok: false, message: `BLOCKED — UNSUPPORTED: quotation does not contain number(s) ${extraNums.join(", ")}.` };
    }

    const newItem = {
      id: "custom-" + Date.now(),
      field: "other",
      requirement: claim.slice(0, 200),
      status: "unclear",
      evidence: ev,
      explanation: "Added through the Evidence Gate; human review required before confirming.",
      question: "",
      source: "ai",
      excluded: false,
      decision: { state: "pending", value: "", acceptance_check: "" },
      _edited: true,
      _provenance: "ai"
    };
    wb.selectedItemId = newItem.id;
    syncReview([...wb.analysis.items, newItem]);
    return { ok: true, message: `VERIFIED SPAN FOUND ("${ev.text}") — added as Unclear for human review.` };
  }

  function updateItem(itemId, updater) {
    if (!wb.analysis) return;
    const next = wb.analysis.items.map((item) => {
      if (item.id !== itemId) return item;
      const clone = JSON.parse(JSON.stringify(item));
      updater(clone);
      return clone;
    });
    syncReview(next);
  }

  async function askCopilot(question) {
    const q = String(question || "").trim();
    if (!q || !wb.analysis) return;
    wb.copilotThread.push({ role: "user", text: q });
    emit();

    const eng = app.modules.workbenchEngine;
    let ans = null;
    if (wb.mode === "api") {
      try {
        const cleanItems = wb.analysis.items.map((i) => {
          const c = JSON.parse(JSON.stringify(i));
          delete c._edited; delete c._note; delete c._provenance;
          return c;
        });
        const res = await fetch(`${apiBase()}/api/copilot`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: wb.originalText, items: cleanItems, ai_issues: wb.aiIssues, question: q, use_ai: wb.useAi && wb.aiAvailable })
        });
        if (res.ok) ans = await res.json();
      } catch (e) { /* fall back */ }
    }
    if (!ans) ans = eng.copilot(q, wb.analysis);
    wb.copilotThread.push({ role: "assistant", text: ans.answer, quotes: ans.quotes || [], engine: ans.engine, notice: ans.notice || "" });
    emit();
  }

  async function buildReport() {
    if (!wb.analysis) return null;
    wb.reportState = "preparing";
    emit();

    const eng = app.modules.workbenchEngine;
    const localBuilt = eng.buildBrief(wb.title, wb.originalText, wb.analysis, {
      date: wb.analysisDate || new Date().toISOString().slice(0, 10),
      version: `v1.${wb.draftVersion}-draft`
    });
    wb.lastReport = localBuilt;

    if (wb.mode === "api") {
      try {
        const cleanItems = wb.analysis.items.map((i) => {
          const c = JSON.parse(JSON.stringify(i));
          delete c._edited; delete c._note; delete c._provenance;
          return c;
        });
        const res = await fetch(`${apiBase()}/api/brief`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: wb.originalText, items: cleanItems, ai_issues: wb.aiIssues, title: wb.title })
        });
        if (res.ok) {
          const apiBrief = await res.json();
          if (apiBrief && apiBrief.markdown) wb.lastReport.markdown = apiBrief.markdown;
          wb.lastReport.client_message = (apiBrief && apiBrief.client_message) || wb.lastReport.client_message;
          wb.lastReport.checklist = (apiBrief && apiBrief.checklist) || wb.lastReport.checklist;
        }
      } catch (e) { /* use localBuilt */ }
    }

    wb.reportState = wb.analysis.readiness.agreed === 0 ? "no-confirmed" : "ready";
    emit();
    return wb.lastReport;
  }

  async function downloadReport() {
    if (!wb.analysis) {
      toast("Analyse a request first.");
      return;
    }
    const report = await buildReport();
    if (wb.simulateFailDownload) {
      wb.reportState = "failed";
      wb.reportError = "Download failed (simulated network/storage interruption). Use Retry or Copy report content below.";
      emit();
      return;
    }
    try {
      const blob = new Blob([report.markdown], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const slug = (wb.title || "synthopsis-scope").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "scope";
      a.href = url;
      a.download = `${slug}-draft-human-review-required.md`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      wb.reportState = "ready";
      wb.reportError = "";
      emit();
      toast("Draft report downloaded (.md)");
    } catch (e) {
      wb.reportState = "failed";
      wb.reportError = "Browser blocked file download. Use Copy report content as fallback.";
      emit();
    }
  }

  async function copyText(str, label) {
    try {
      await navigator.clipboard.writeText(str);
      toast(`${label} copied to clipboard`);
      return true;
    } catch (e) {
      try {
        const ta = document.createElement("textarea");
        ta.value = str;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        toast(`${label} copied to clipboard`);
        return true;
      } catch (e2) {
        toast("Copy unavailable — open Preview report and select manually.");
        return false;
      }
    }
  }

  app.modules.workbenchStore = {
    SAMPLES,
    state: wb,
    subscribe,
    load,
    checkHealth,
    analyse,
    updateItem,
    testCustomClaim,
    askCopilot,
    buildReport,
    downloadReport,
    copyText,
    toast,
    setSelected(id) {
      wb.selectedItemId = id;
      emit();
    },
    setCandidateFilter(f) {
      wb.candidateFilter = f;
      emit();
    },
    setMobilePane(p) {
      wb.mobileSignalsPane = p;
      emit();
    },
    setArchiveView(v) {
      wb.archiveView = v;
      emit();
    },
    unlockSource() {
      wb.sourceLocked = false;
      emit();
    },
    clearAll() {
      wb.originalText = "";
      wb.draftText = "";
      wb.sourceLocked = false;
      wb.analysis = null;
      wb.aiIssues = [];
      wb.selectedItemId = null;
      wb.copilotThread = [];
      wb.lastReport = null;
      wb.reportState = "idle";
      emit();
    }
  };
})(window);
