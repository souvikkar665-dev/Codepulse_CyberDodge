/* 06-progress-rail.js — Fixed vertical scroll & section progress indicator */

(function (win) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  function updateScroll(pct) {
    if (app.dom.progressFill) {
      app.dom.progressFill.style.setProperty("--scroll-progress", pct.toFixed(1) + "%");
    }
  }

  function updateActive(id, num) {
    if (app.dom.progressLabel) {
      app.dom.progressLabel.textContent = num + " / 05";
    }
    if (app.dom.progressSteps.length) {
      app.dom.progressSteps.forEach((step) => {
        step.classList.toggle("is-active", step.dataset.progressStep === id);
      });
    }
  }

  app.modules.progressRail = {
    updateScroll,
    updateActive,
    init() {
      if (!app.dom.progressRail) return;
      app.dom.progressSteps.forEach((step) => {
        step.addEventListener("click", () => {
          const targetId = step.dataset.progressStep;
          if (app.modules.navigation) {
            app.modules.navigation.scrollToSection(targetId);
          }
        });
      });
    }
  };
})(window);
