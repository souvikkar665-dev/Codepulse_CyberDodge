/* 25-tour.js — first-visit tour of every section, plus a replay button.
   Zooms into each target; works with touch, swipe, keyboard, screen readers and read-aloud. */
(function (win, doc) {
  "use strict";
  const app = win.Synthopsis;
  if (!app || !app.gate) return;

  // [targets (first visible wins), title, how to get there, what you can do]
  const STEPS = [
    [[], "Welcome to BriefReady", "", "BriefReady turns one client message into a scope draft you can check and edit. This short tour shows each section and how to open it. Next time, choose Enter workspace and use the same name ID."],
    [[".floating-nav__bar"], "Moving around", "Select a section name, press keys 1 to 5, or use Menu on a phone.", "Sections 02, 03 and 04 are the workbench. Use them in that order."],
    [[".origin-red-panel"], "01 Origin: the start page", "Select Origin in the top bar.", "Read what the app does. Analyse a request takes you straight to the workbench."],
    [[".intake-source"], "02 Cognition: add the request", "Select Cognition, or Open workbench on the start page.", "Paste a client message, or load a sample if this is your first try."],
    [["#intake-run-btn"], "Run the analysis", "The button is below the request box in Cognition.", "Select Analyse request. This unlocks the results in Signals and Archive."],
    [["#signals-workspace", "#signals-empty"], "03 Signals: check the evidence", "Select Signals after you analyse a request.", "See what is confirmed, unclear or missing, match each item to the client’s words, ask Scope Copilot and review the question queue."],
    [[".archive-tabs"], "04 Archive: edit the draft", "Select Archive in the top bar.", "Switch between Scope draft, Question list, Readiness view and Traceability."],
    [[".report-chamber"], "04 Archive: export", "Scroll to the bottom of Archive.", "Preview, copy or download the draft report. Check it before you send it."],
    [[".change-panel"], "04 Archive: check for changes", "Scroll below the export buttons.", "Mark as approved, then compare a later client message. Findings are rule-based, so check them yourself. Delete my data is here too."],
    [["#contact-form", "#form-confirmation"], "05 Contact: reach the team", "Select Contact in the top bar.", "Send feedback, report a problem or ask for a demonstration."],
    [[".guide-fab"], "Ask the guide", "The button stays in the bottom right corner.", "Ask in your own words, by typing or speaking. Ask for sources to see the research behind the project."],
    [[".tour-replay"], "Replay this tour", "The button stays in the bottom left corner.", "Open it whenever you want the walkthrough again."]
  ];

  function el(tag, props, parent) {
    const node = Object.assign(doc.createElement(tag), props);
    if (parent) parent.appendChild(node);
    return node;
  }
  const stored = (key, value) => {
    try {
      if (value === undefined) return win.localStorage.getItem(key);
      win.localStorage.setItem(key, value);
    } catch (e) { /* this visit only */ }
    return null;
  };

  function build(name) {
    const key = "synthopsis_tour_v1::" + name.toLowerCase();
    const replay = el("button", { type: "button", className: "tour-replay", textContent: "Replay tour" }, doc.body);
    const dialog = el("dialog", { className: "tour" }, doc.body);
    dialog.setAttribute("aria-labelledby", "tour-title");
    dialog.setAttribute("aria-describedby", "tour-body");
    const ring = el("div", { className: "tour__ring" }, dialog);
    ring.setAttribute("aria-hidden", "true");
    const card = el("div", { className: "tour__card" }, dialog);

    const progress = el("div", { className: "tour__progress" }, card);
    progress.setAttribute("aria-hidden", "true");
    const fill = el("i", {}, progress);
    const tools = el("div", { className: "tour__tools" }, card);
    const count = el("p", { className: "tour__count" }, tools);
    const speakBtn = el("button", { type: "button" }, tools);
    const sizeBtn = el("button", { type: "button" }, tools);

    const body = el("div", { id: "tour-body", className: "tour__body" }, card);
    body.setAttribute("aria-live", "polite");
    body.setAttribute("aria-atomic", "true");
    const title = el("h2", { id: "tour-title" }, body);
    const how = el("p", { className: "tour__how" }, body);
    const what = el("p", {}, body);

    const dots = el("div", { className: "tour__dots" }, card);
    dots.setAttribute("role", "group");
    dots.setAttribute("aria-label", "Jump to a tour step");
    const dot = STEPS.map((step, n) => {
      const b = el("button", { type: "button" }, dots);
      b.setAttribute("aria-label", `Step ${n + 1}: ${step[1]}`);
      b.addEventListener("click", () => show(n));
      return b;
    });

    const row = el("div", { className: "tour__row" }, card);
    const skip = el("button", { type: "button", textContent: "Skip tour" }, row);
    const back = el("button", { type: "button", textContent: "Back" }, row);
    const next = el("button", { type: "button", className: "tour__next" }, row);

    let i = 0, startY = 0, finished = false, zoomed = null, settle = 0, closing = 0;
    let reading = false;
    let large = stored("synthopsis_tour_large") === "on";

    const calm = () => app.state.reducedMotion;
    const target = () => STEPS[i][0].map((s) => doc.querySelector(s)).find((n) => n && n.getClientRects().length);
    const stuck = (node) => {
      for (let n = node; n && n !== doc.body; n = n.parentElement) {
        if (/fixed|sticky/.test(win.getComputedStyle(n).position)) return true;
      }
      return false;
    };

    function unzoom() {
      if (!zoomed) return;
      zoomed.classList.remove("tour-zoom");
      zoomed = null;
    }

    // Where the target is (ignoring any zoom already on it)
    function box(node) {
      const r = node.getBoundingClientRect();
      const s = parseFloat(win.getComputedStyle(node).scale) || 1;
      const width = r.width / s, height = r.height / s;
      return { width, height, left: r.left + (r.width - width) / 2, top: r.top + (r.height - height) / 2 };
    }

    function place(scroll) {
      const node = target();
      card.classList.remove("is-top");
      dialog.classList.toggle("is-plain", !node);
      if (node !== zoomed) unzoom();
      if (!node) { ring.style.cssText = ""; return; }

      const vw = doc.documentElement.clientWidth, vh = win.innerHeight;
      let r = box(node);
      if (scroll && !stuck(node)) {
        const max = doc.documentElement.scrollHeight - vh;
        const to = Math.max(0, Math.min(max, r.top + win.scrollY - 96));
        r.top -= to - win.scrollY;    // where it will be once the scroll ends
        win.scrollTo({ top: to, behavior: calm() ? "instant" : "smooth" });
      }

      // Zoom in: small controls grow noticeably, large panels just enough to lift off the page
      const room = vh - card.offsetHeight - 40;
      const most = r.width < 260 ? 1.18 : 1.05;
      const scale = calm() ? 1 : Math.max(1, Math.min(most, (vw - 12) / r.width, Math.max(room, 120) / r.height));
      node.style.setProperty("--tour-scale", scale.toFixed(3));
      node.classList.add("tour-zoom");
      zoomed = node;

      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const w = r.width * scale, h = r.height * scale;
      const atTop = cy - h / 2 > vh * 0.5;
      card.classList.toggle("is-top", atTop);
      const top = Math.max(cy - h / 2 - 6, 4);
      const left = Math.max(cx - w / 2 - 6, 4);
      const limit = atTop ? vh - 4 : vh - card.offsetHeight - 28;
      ring.style.cssText = `top:${top}px;left:${left}px;width:${Math.min(w + 12, vw - left - 4)}px;height:${Math.max(Math.min(cy + h / 2 + 6, limit) - top, 40)}px`;
    }

    function say() {
      if (reading && app.speak) app.speak(`${STEPS[i][1]}. ${STEPS[i][2]} ${STEPS[i][3]}`);
    }

    function show(step) {
      i = step;
      count.textContent = `Step ${i + 1} of ${STEPS.length}`;
      title.textContent = STEPS[i][1];
      how.textContent = STEPS[i][2];
      how.hidden = !STEPS[i][2];
      what.textContent = STEPS[i][3];
      back.disabled = i === 0;
      next.textContent = i === STEPS.length - 1 ? "Start with Cognition" : "Next";
      fill.style.width = `${((i + 1) / STEPS.length) * 100}%`;
      dot.forEach((b, n) => {
        b.classList.toggle("is-done", n < i);
        if (n === i) b.setAttribute("aria-current", "step");
        else b.removeAttribute("aria-current");
      });
      body.classList.remove("is-new");
      void body.offsetWidth;            // restart the entry animation
      body.classList.add("is-new");
      place(true);
      win.clearTimeout(settle);
      settle = win.setTimeout(() => { if (dialog.open) place(false); }, 700);
      say();
    }

    function options() {
      speakBtn.textContent = reading ? "Read aloud: on" : "Read aloud: off";
      speakBtn.setAttribute("aria-pressed", String(reading));
      sizeBtn.textContent = large ? "Text: large" : "Text: normal";
      sizeBtn.setAttribute("aria-pressed", String(large));
      card.classList.toggle("is-large", large);
    }
    speakBtn.hidden = !win.speechSynthesis;
    speakBtn.addEventListener("click", () => {
      reading = !reading;
      if (!reading) win.speechSynthesis.cancel();
      options();
      say();
    });
    sizeBtn.addEventListener("click", () => {
      large = !large;
      stored("synthopsis_tour_large", large ? "on" : "off");
      options();
      place(false);
    });
    options();

    function open() {
      if (dialog.open) return;
      startY = win.scrollY;
      finished = false;
      doc.body.classList.add("tour-open");
      dialog.classList.remove("is-closing");
      // Open out of the Replay button when it was pressed, otherwise from the centre
      dialog.showModal();
      // Start the spotlight as the whole screen, so the first target is zoomed into
      ring.style.cssText = `top:0;left:0;width:100%;height:100%`;
      void ring.offsetWidth;
      show(0);
      next.focus({ preventScroll: true });
    }

    function close() {
      if (closing) return;
      if (calm()) return dialog.close();
      dialog.classList.add("is-closing");
      unzoom();
      closing = win.setTimeout(() => { closing = 0; dialog.close(); }, 260);
    }

    next.addEventListener("click", () => {
      if (i < STEPS.length - 1) return show(i + 1);
      finished = true;
      close();
    });
    back.addEventListener("click", () => show(i - 1));
    skip.addEventListener("click", close);
    replay.addEventListener("click", open);
    app.startTour = open;

    dialog.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
    dialog.addEventListener("keydown", (e) => {
      e.stopPropagation(); // keeps the 1–5 section keys from firing behind the tour
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: STEPS.length - 1 }[e.key];
      if (to !== undefined && to >= 0 && to < STEPS.length && to !== i) { e.preventDefault(); show(to); }
    });

    // Swipe on the card (phones and tablets)
    let fromX = 0, fromY = 0;
    card.addEventListener("touchstart", (e) => { fromX = e.touches[0].clientX; fromY = e.touches[0].clientY; }, { passive: true });
    card.addEventListener("touchend", (e) => {
      const dx = e.changedTouches[0].clientX - fromX, dy = e.changedTouches[0].clientY - fromY;
      if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      const to = i + (dx < 0 ? 1 : -1);
      if (to >= 0 && to < STEPS.length) show(to);
    }, { passive: true });

    dialog.addEventListener("close", () => {
      win.clearTimeout(settle);
      unzoom();
      doc.body.classList.remove("tour-open");
      if (reading && win.speechSynthesis) win.speechSynthesis.cancel();
      stored(key, "seen");
      if (finished) doc.getElementById("cognition").scrollIntoView({ block: "start" });
      else win.scrollTo({ top: startY, behavior: "instant" });
    });
    win.addEventListener("resize", () => { if (dialog.open) place(false); });

    if (stored(key) !== "seen") win.setTimeout(open, 500);
  }

  // Wait for the opening transition, so the tour never starts behind it
  Promise.all([app.gate.ready, app.gate.revealed]).then(([name]) => build(name));
})(window, document);
