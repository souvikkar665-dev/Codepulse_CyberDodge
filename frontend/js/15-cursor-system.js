/* 15-cursor-system.js — Optional desktop precision crosshair with clean fallback */

(function (win, doc) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  app.modules.cursorSystem = {
    init() {
      const cursor = app.dom.cursor;
      if (!cursor) return;

      const isFinePointer = win.matchMedia && win.matchMedia("(pointer: fine)").matches;
      if (!isFinePointer || app.state.reducedMotion) {
        cursor.remove();
        return;
      }

      let x = -100;
      let y = -100;

      doc.addEventListener(
        "mousemove",
        (evt) => {
          x = evt.clientX;
          y = evt.clientY;
          cursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;
          cursor.classList.add("is-visible");
        },
        { passive: true }
      );

      doc.addEventListener("mouseleave", () => {
        cursor.classList.remove("is-visible");
      });

      const interactiveSel = "a, button, input, select, textarea, [role='button']";
      doc.addEventListener("mouseover", (evt) => {
        if (evt.target && evt.target.closest && evt.target.closest(interactiveSel)) {
          cursor.classList.add("is-hovering");
        }
      });
      doc.addEventListener("mouseout", (evt) => {
        if (evt.target && evt.target.closest && evt.target.closest(interactiveSel)) {
          cursor.classList.remove("is-hovering");
        }
      });
    }
  };
})(window, document);
