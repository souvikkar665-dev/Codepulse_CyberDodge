/* 08-cognition-panels.js — Interactive & scroll-coupled focus locking for the 3 idea panels */

(function (win) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  function activatePanel(idx) {
    const panels = app.dom.cognitionPanels;
    if (!panels.length) return;
    const bounded = Math.max(0, Math.min(panels.length - 1, idx));
    app.state.activeCognitionIndex = bounded;

    panels.forEach((panel, i) => {
      const isAct = i === bounded;
      panel.classList.toggle("is-active", isAct);
      const trigger = panel.querySelector("[data-cognition-trigger]");
      if (trigger) trigger.setAttribute("aria-pressed", String(isAct));
    });

    if (app.dom.cognitionIndicator) {
      app.dom.cognitionIndicator.style.top = (bounded * 33.3333).toFixed(2) + "%";
    }
  }

  app.modules.cognitionPanels = {
    activatePanel,
    init() {
      const panels = app.dom.cognitionPanels;
      if (!panels.length) return;

      panels.forEach((panel, i) => {
        const trigger = panel.querySelector("[data-cognition-trigger]") || panel;
        trigger.addEventListener("click", () => {
          activatePanel(i);
          if (app.modules.analyticsHooks) {
            app.modules.analyticsHooks.track("cognition_focus", { panel: i + 1 });
          }
        });
      });

      if (typeof IntersectionObserver === "function") {
        const obs = new IntersectionObserver(
          (entries) => {
            const best = entries
              .filter((e) => e.isIntersecting)
              .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
            if (best.length) {
              const idx = panels.indexOf(best[0].target);
              if (idx >= 0) activatePanel(idx);
            }
          },
          { rootMargin: "-28% 0px -38% 0px", threshold: [0.35, 0.65] }
        );
        panels.forEach((p) => obs.observe(p));
      }

      activatePanel(0);
    }
  };
})(window);
