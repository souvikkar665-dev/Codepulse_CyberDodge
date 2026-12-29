/* 16-motion-preferences.js — System reduced-motion detection & manual calm mode toggle */

(function (win, doc) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  function apply(reduced) {
    app.state.reducedMotion = Boolean(reduced);
    doc.documentElement.classList.toggle("is-reduced-motion", app.state.reducedMotion);
    app.dom.motionToggle.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(app.state.reducedMotion));
      btn.textContent = app.state.reducedMotion ? "Motion: Calm" : "Motion: Full";
    });
    if (app.state.reducedMotion && app.dom.parallaxEls.length) {
      app.dom.parallaxEls.forEach((el) => {
        el.style.transform = "none";
      });
    }
  }

  app.modules.motionPreferences = {
    apply,
    init() {
      const mql = win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)");
      let stored = null;
      try {
        stored = win.localStorage.getItem("synthopsis-reduced-motion");
      } catch (e) {
        stored = null;
      }

      if (stored !== null) {
        apply(stored === "true");
      } else {
        apply(Boolean(mql && mql.matches));
      }

      if (mql && typeof mql.addEventListener === "function") {
        mql.addEventListener("change", (evt) => apply(evt.matches));
      }

      app.dom.motionToggle.forEach((btn) => {
        btn.addEventListener("click", () => {
          const next = !app.state.reducedMotion;
          apply(next);
          try {
            win.localStorage.setItem("synthopsis-reduced-motion", String(next));
          } catch (e) {
            /* Storage unavailable in restricted modes */
          }
        });
      });
    }
  };
})(window, document);
