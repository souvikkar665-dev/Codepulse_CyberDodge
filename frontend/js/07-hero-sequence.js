/* 07-hero-sequence.js — Controlled three-state wordmark reveal & one-shot signal pulse */

(function (win) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  app.modules.heroSequence = {
    init() {
      const origin = app.dom.originSection;
      if (!origin) return;

      if (app.state.reducedMotion) {
        origin.classList.add("hero-is-settled");
        return;
      }

      origin.classList.add("hero-is-fragment");

      setTimeout(() => {
        origin.classList.remove("hero-is-fragment");
        origin.classList.add("hero-is-resolving");
      }, 140);

      setTimeout(() => {
        origin.classList.remove("hero-is-resolving");
        origin.classList.add("hero-is-settled");
        if (app.dom.originRedPanel) {
          app.dom.originRedPanel.classList.add("is-pulsing");
        }
      }, 540);
    }
  };
})(window);
