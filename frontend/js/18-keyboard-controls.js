/* 18-keyboard-controls.js — Escape dismissal, modal arrow nav & cognition keys */

(function (win, doc) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  app.modules.keyboardControls = {
    init() {
      doc.addEventListener("keydown", (evt) => {
        if (evt.key === "Escape") {
          if (app.state.modalOpen && app.modules.archiveModal) {
            app.modules.archiveModal.close();
          } else if (app.state.menuOpen && app.modules.menuController) {
            app.modules.menuController.close();
          }
          return;
        }

        if (app.state.modalOpen && app.modules.archiveModal) {
          if (evt.key === "ArrowRight") {
            evt.preventDefault();
            app.modules.archiveModal.step(1);
          } else if (evt.key === "ArrowLeft") {
            evt.preventDefault();
            app.modules.archiveModal.step(-1);
          }
          return;
        }

        // Ignore shortcuts while typing in inputs
        const tag = (doc.activeElement && doc.activeElement.tagName) || "";
        if (["INPUT", "TEXTAREA", "SELECT"].includes(tag)) return;

        // Direct section jumping with keys 1..5
        const sectionKeys = { "1": "origin", "2": "cognition", "3": "signals", "4": "archive", "5": "contact" };
        if (!evt.ctrlKey && !evt.metaKey && !evt.altKey && sectionKeys[evt.key]) {
          const targetId = sectionKeys[evt.key];
          if (doc.getElementById(targetId) && app.modules.navigation) {
            app.modules.navigation.scrollToSection(targetId);
            app.modules.navigation.setActiveSection(targetId);
          }
        }
      });
    }
  };
})(window, document);
