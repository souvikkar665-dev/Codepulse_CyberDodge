/* 24-guide-chat.js — floating guide: answers doubts, walks users through the workbench, listens and speaks.
   Question understanding and source links live in 24-guide-brain.js. */
(function (win, doc) {
  "use strict";
  const app = win.Synthopsis;
  if (!app || !app.gate || !app.guideBrain) return;

  const NOTICE = "Security reminder: never type or say passwords, OTPs, API keys, card or ID numbers here. Questions may be sent to the server and an AI service, and your browser may process your voice online.";

  function el(tag, props, parent) {
    const node = Object.assign(doc.createElement(tag), props);
    if (parent) parent.appendChild(node);
    return node;
  }

  function build() {
    const synth = win.speechSynthesis;
    let voice = Boolean(synth);
    try { if (win.localStorage.getItem("synthopsis_guide_voice") === "off") voice = false; } catch (e) { /* default on */ }

    const fab = el("button", { type: "button", className: "btn-primary btn-primary--signal guide-fab", textContent: "Ask the guide" }, doc.body);
    const panel = el("section", { id: "guide-panel", className: "guide", hidden: true }, doc.body);
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "BriefReady guide");
    fab.setAttribute("aria-controls", "guide-panel");
    fab.setAttribute("aria-expanded", "false");

    const head = el("div", { className: "guide__head" }, panel);
    el("img", { src: "assets/logos/syn-logo.png", alt: "" }, head);
    el("h2", { textContent: "BriefReady guide" }, head);
    const close = el("button", { type: "button", className: "btn-tertiary", textContent: "Close" }, head);
    const log = el("div", { className: "guide__log", tabIndex: 0 }, panel);
    log.setAttribute("role", "log");
    const tools = el("div", { className: "guide__tools" }, panel);
    const form = el("form", { className: "guide__form" }, panel);
    const input = el("input", { type: "text", maxLength: 500, placeholder: "Type your question", autocomplete: "off" }, form);
    input.setAttribute("aria-label", "Your question");
    const mic = el("button", { type: "button", className: "btn-tertiary", textContent: "Speak" }, form);
    el("button", { type: "submit", className: "btn-tertiary", textContent: "Send" }, form);
    const status = el("p", { className: "guide__status" }, panel);
    status.setAttribute("role", "status");

    function add(text, who, go, sources, suggest) {
      const msg = el("div", { className: "guide__msg" + (who === "You" ? " guide__msg--user" : "") }, log);
      el("span", { textContent: who + ": " + text }, msg);
      if (go) {
        const jump = el("button", { type: "button", className: "btn-tertiary", textContent: "Take me there" }, msg);
        jump.addEventListener("click", () => {
          if (win.innerWidth < 700) toggle(false);
          const target = doc.getElementById(go);
          if (target) target.scrollIntoView({ behavior: app.state.reducedMotion ? "auto" : "smooth" });
        });
      }
      // Links sit outside the spoken text, so read-aloud never spells out an address
      if (sources && sources.length) {
        const box = el("div", { className: "guide__sources" }, msg);
        el("strong", { textContent: "Sources (open in a new tab)" }, box);
        const list = el("ul", {}, box);
        sources.forEach((src) => el("a", { href: src.url, target: "_blank", rel: "noopener noreferrer", textContent: src.title }, el("li", {}, list)));
      }
      if (suggest) {
        const row = el("div", { className: "guide__chips" }, msg);
        suggest.forEach(([label, q]) => el("button", { type: "button", className: "btn-tertiary", textContent: label }, row).addEventListener("click", () => ask(q)));
      }
      // Show the start of a long answer, not its end
      log.scrollTop = who === "Guide" ? msg.offsetTop - log.offsetTop - 8 : log.scrollHeight;
    }

    let last = "", topic = null;   // topic lets "tell me more" and "source?" follow on
    // Short commands, so the guide can be driven by voice
    function command(q) {
      const said = q.toLowerCase().replace(/[.!?]+$/, "");
      if (/^(stop|stop (talking|speaking)|be quiet|quiet)$/.test(said)) { if (synth) synth.cancel(); return true; }
      if (/^(repeat|repeat that|say (that )?again)$/.test(said)) { if (synth && last) app.speak(last); return true; }
      if (/^close( the)?( guide| chat)?$/.test(said)) { toggle(false); return true; }
      if (/^(start|replay|show( me)?)( the)? tour$/.test(said) && app.startTour) { toggle(false); app.startTour(); return true; }
      const to = said.match(/^(?:go|take me|open|show)(?: me)?(?: to)?(?: the)? (origin|home|cognition|signals?|archive|contact)(?: section| page)?$/);
      if (!to) return false;
      const id = { home: "origin", signal: "signals" }[to[1]] || to[1];
      doc.getElementById(id).scrollIntoView({ behavior: app.state.reducedMotion ? "auto" : "smooth" });
      reply_({ a: "Opening " + id + "." });
      return true;
    }

    function reply_(reply) {
      last = reply.a;
      if (reply.id) topic = reply.id;
      add(reply.a, "Guide", reply.go, reply.sources, reply.suggest);
      if (voice && !panel.hidden) app.speak(reply.a);
    }

    async function ask(question) {
      const q = question.trim();
      if (!q) return;
      input.value = "";
      add(q, "You");
      if (command(q)) return;
      const reply = app.guideBrain.respond(q, topic);
      const wb = app.workbench;
      // Core project facts and source links are never left to the AI
      if (!reply.fixed && wb && wb.aiAvailable && wb.useAi) {
        status.textContent = "Thinking…";
        try {
          const res = await win.fetch((win.BRIEFREADY_API_URL || "") + "/api/chat", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: q })
          });
          if (res.ok) { reply.a = (await res.json()).answer; reply.suggest = null; }
        } catch (e) { /* keep the built-in answer */ }
        status.textContent = "";
      }
      reply_(reply);
      if (reply.act === "tour" && /\b(start|replay|show)\b/i.test(q) && app.startTour) { toggle(false); app.startTour(); }
    }

    const voiceBtn = el("button", { type: "button", className: "btn-tertiary" }, tools);
    function showVoice() {
      voiceBtn.textContent = "Voice replies: " + (voice ? "on" : "off");
      voiceBtn.setAttribute("aria-pressed", String(voice));
    }
    voiceBtn.hidden = !synth;
    voiceBtn.addEventListener("click", () => {
      voice = !voice;
      if (!voice) synth.cancel();
      try { win.localStorage.setItem("synthopsis_guide_voice", voice ? "on" : "off"); } catch (e) { /* this visit only */ }
      showVoice();
    });
    showVoice();
    [["What can you do?", "What can you do?"], ["How to start", "How do I start?"], ["Statuses", "What do Confirmed, Unclear and Missing mean?"], ["Sources", "What research supports this project?"], ["Is my data safe?", "Is my data safe?"]].forEach(([label, q]) => {
      el("button", { type: "button", className: "btn-tertiary", textContent: label }, tools).addEventListener("click", () => ask(q));
    });

    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    let rec = null, listening = false;
    mic.hidden = !Recognition;
    if (!Recognition) status.textContent = "Voice input isn't supported in this browser. You can type instead.";
    mic.setAttribute("aria-pressed", "false");
    function setListening(on) {
      listening = on;
      mic.textContent = on ? "Stop" : "Speak";
      mic.classList.toggle("is-active", on);
      mic.setAttribute("aria-pressed", String(on));
      status.textContent = on ? "Listening… ask your question." : "";
    }
    mic.addEventListener("click", () => {
      if (listening) return rec.stop();
      if (synth) synth.cancel();
      rec = new Recognition();
      rec.lang = "en-IN";
      rec.interimResults = true;
      let problem = "", heard = "";
      rec.onresult = (e) => {
        heard = input.value = Array.from(e.results).map((r) => r[0].transcript).join("");
        if (e.results[e.results.length - 1].isFinal) { ask(heard); heard = ""; }
      };
      rec.onerror = (e) => {
        problem = e.error === "not-allowed" ? "Microphone is blocked. Allow it in your browser settings." : "I didn't catch that. Try again or type.";
      };
      rec.onend = () => {
        setListening(false);
        if (problem) status.textContent = problem;
        else if (heard && !panel.hidden) ask(heard);   // some browsers never mark the result final
      };
      rec.start();
      setListening(true);
    });

    function toggle(open) {
      panel.hidden = !open;
      fab.setAttribute("aria-expanded", String(open));
      fab.textContent = open ? "Close guide" : "Ask the guide";
      if (open) {
        if (!log.childElementCount) {
          el("p", { className: "guide__note", textContent: NOTICE }, log).setAttribute("role", "note");
          add("Hello. Type your question, or press Speak and ask aloud.", "Guide");
          last = NOTICE;
          if (voice) app.speak(NOTICE);
        }
        return input.focus();
      }
      if (rec) rec.abort();
      if (synth) synth.cancel();
      fab.focus();
    }
    fab.addEventListener("click", () => toggle(panel.hidden));
    close.addEventListener("click", () => toggle(false));
    panel.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); toggle(false); } });
    form.addEventListener("submit", (e) => { e.preventDefault(); ask(input.value); });
  }

  app.gate.ready.then(build);
})(window, document);
