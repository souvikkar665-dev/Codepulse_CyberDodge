/* 09-signals-controller.js — Expandable instrument modules with live state toggles */

(function (win) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  function setActiveSignal(moduleId) {
    const modules = app.dom.signalModules;
    if (!modules.length) return;

    app.state.activeSignalId = moduleId;

    modules.forEach((mod) => {
      const isAct = mod.dataset.signalModule === moduleId;
      mod.classList.toggle("is-active", isAct);
      const btn = mod.querySelector("[data-signal-open]");
      if (btn) {
        btn.setAttribute("aria-expanded", String(isAct));
        btn.textContent = isAct ? "Signal open ■" : "Open signal →";
      }
      const badge = mod.querySelector("[data-signal-status]");
      if (badge) {
        badge.textContent = isAct ? "LIVE / LOCKED" : "STANDBY";
        badge.classList.toggle("type-label--red", isAct);
      }
    });

    if (app.modules.signalReadout) {
      app.modules.signalReadout.sync(moduleId);
    }

    if (app.modules.analyticsHooks) {
      app.modules.analyticsHooks.track("signal_open", { signal: moduleId });
    }
  }

  app.modules.signalsController = {
    setActiveSignal,
    init() {
      const modules = app.dom.signalModules;
      if (!modules.length) return;

      modules.forEach((mod) => {
        const id = mod.dataset.signalModule;
        const btn = mod.querySelector("[data-signal-open]");
        if (btn) {
          btn.addEventListener("click", () => {
            setActiveSignal(id);
          });
        }

        // Mode controls inside expanded information layer
        const modeBtns = mod.querySelectorAll("[data-signal-mode]");
        modeBtns.forEach((mBtn) => {
          mBtn.addEventListener("click", () => {
            modeBtns.forEach((b) => {
              b.classList.remove("is-selected");
              b.setAttribute("aria-pressed", "false");
            });
            mBtn.classList.add("is-selected");
            mBtn.setAttribute("aria-pressed", "true");

            const mode = mBtn.dataset.signalMode;
            const noteEl = mod.querySelector("[data-signal-mode-note]");
            if (noteEl && mBtn.dataset.modeNote) {
              noteEl.textContent = mBtn.dataset.modeNote;
            }
            if (app.modules.signalReadout) {
              app.modules.signalReadout.setMode(id, mode);
            }
          });
        });
      });

      setActiveSignal(modules[0].dataset.signalModule);
    }
  };
})(window);
