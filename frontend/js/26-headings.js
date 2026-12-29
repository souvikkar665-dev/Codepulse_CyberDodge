/* 26-headings.js — main-panel headings slide in on scroll, type themselves out, and draw a red rule as you scroll.
   The full text is always available to screen readers; the page's own markup is restored after typing. */
(function (win, doc) {
  "use strict";
  const app = win.Synthopsis;
  if (!app || !app.gate) return;

  const HEADINGS = "#main-content .section-header__index .type-mono, .origin-statement-module__title, #main-content .cognition-intro-strip h2, " +
    "#main-content .signals-empty h2, #main-content .report-chamber h3, #main-content .contact-invitation h2";
  const RULED = "h2, h3, .origin-statement-module__title";

  // Wrap each letter without changing the layout: words stay whole, hidden letters keep their space
  function split(node) {
    const chars = [];
    Array.from(node.childNodes).forEach((child) => {
      if (child.nodeType !== 3) { if (child.nodeType === 1) chars.push(...split(child)); return; }
      const frag = doc.createDocumentFragment();
      child.textContent.split(/(\s+)/).forEach((word) => {
        if (!word) return;
        if (/^\s+$/.test(word)) { frag.appendChild(doc.createTextNode(" ")); return; }
        const box = doc.createElement("span");
        box.className = "tw-word";
        Array.from(word).forEach((c) => {
          const ch = doc.createElement("span");
          ch.className = "tw-char";
          ch.textContent = c;
          box.appendChild(ch);
          chars.push(ch);
        });
        frag.appendChild(box);
      });
      child.replaceWith(frag);
    });
    return chars;
  }

  function type(el) {
    const original = el.innerHTML;
    const text = el.textContent.replace(/\s+/g, " ").trim();
    const hidden = doc.createElement("span");
    hidden.setAttribute("aria-hidden", "true");
    while (el.firstChild) hidden.appendChild(el.firstChild);
    const spoken = doc.createElement("span");
    spoken.className = "sr-only";
    spoken.textContent = text;
    el.append(spoken, hidden);
    const chars = split(hidden);
    el.classList.add("is-in");

    const duration = Math.min(1500, Math.max(500, chars.length * 34));
    let began = 0, shown = 0;
    function step(now) {
      began = began || now;
      const want = Math.ceil(Math.min(1, (now - began) / duration) * chars.length);
      while (shown < want) chars[shown++].classList.add("is-on");
      chars.forEach((c, i) => c.classList.toggle("is-caret", i === shown - 1 && shown < chars.length));
      if (shown < chars.length) return win.requestAnimationFrame(step);
      el.classList.add("is-caret-end");
      win.setTimeout(() => {
        el.classList.remove("type-head", "is-in", "is-caret-end");
        el.innerHTML = original;
      }, 900);
    }
    win.requestAnimationFrame(step);
  }

  function start() {
    if (app.state.reducedMotion || typeof IntersectionObserver !== "function") return;
    const heads = Array.from(doc.querySelectorAll(HEADINGS));

    const rules = heads.filter((h) => h.matches(RULED)).map((h) => {
      const rule = doc.createElement("span");
      rule.className = "type-rule";
      rule.setAttribute("aria-hidden", "true");
      h.after(rule);
      return rule;
    });
    let queued = false;
    function draw() {
      queued = false;
      const vh = win.innerHeight;
      const atEnd = win.scrollY + vh >= doc.documentElement.scrollHeight - 2;
      rules.forEach((rule) => {
        const top = rule.getBoundingClientRect().top;
        // 0 when the rule enters at the bottom of the screen, 1 by the time it is 60% up
        const p = app.state.reducedMotion || atEnd ? 1 : Math.max(0, Math.min(1, (vh - top) / (vh * 0.4)));
        rule.style.setProperty("--scroll-draw", p.toFixed(3));
      });
    }
    const queue = () => { if (!queued) { queued = true; win.requestAnimationFrame(draw); } };
    win.addEventListener("scroll", queue, { passive: true });
    win.addEventListener("resize", queue);
    draw();

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        type(entry.target);
        queue();
      });
    }, { threshold: 0.35, rootMargin: "0px 0px -8% 0px" });
    heads.forEach((h) => { h.classList.add("type-head"); observer.observe(h); });
  }

  app.gate.revealed.then(start);
})(window, document);
