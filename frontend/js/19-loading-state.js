/* 19-loading-state.js — Fast non-blocking "assembling system" progress rail */

(function (win) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  app.modules.loadingState = {
    init() {
      const loader = app.dom.loader;
      if (!loader || loader.classList.contains("system-loader--inline")) return;

      // The opening transition already covers start-up
      if ((app.gate && app.gate.cinematic) || app.state.reducedMotion || (win.location.hash && win.location.hash.length > 1)) {
        loader.classList.add("is-done");
        loader.setAttribute("aria-hidden", "true");
        loader.hidden = true;
        return;
      }

      const steps = [
        { pct: 34, text: "GRID RAILS ALIGNED" },
        { pct: 68, text: "ARCHIVAL PLATES READY" },
        { pct: 100, text: "SYSTEM / ACTIVE" }
      ];

      let i = 0;
      const tick = () => {
        const s = steps[i];
        if (!s) {
          loader.classList.add("is-done");
          loader.setAttribute("aria-hidden", "true");
          setTimeout(() => {
            loader.hidden = true;
          }, 320);
          return;
        }
        if (app.dom.loaderFill) app.dom.loaderFill.style.setProperty("--loader-pct", s.pct + "%");
        if (app.dom.loaderPct) app.dom.loaderPct.textContent = String(s.pct).padStart(3, "0") + "%";
        if (app.dom.loaderStatus) app.dom.loaderStatus.textContent = s.text;
        i += 1;
        setTimeout(tick, i === steps.length ? 160 : 120);
      };

      tick();
    }
  };
})(window);
