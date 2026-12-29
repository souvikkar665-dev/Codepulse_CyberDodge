/* 03-menu-controller.js — Full-height mobile paper menu panel & focus handling */

(function (win, doc) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  let lastFocused = null;

  function open() {
    if (!app.dom.menuPanel || app.state.menuOpen) return;
    lastFocused = doc.activeElement;
    app.state.menuOpen = true;
    app.dom.menuPanel.classList.add("is-open");
    app.dom.menuPanel.setAttribute("aria-hidden", "false");
    if (app.dom.menuToggle) app.dom.menuToggle.setAttribute("aria-expanded", "true");
    doc.body.style.overflow = "hidden";
    if (app.dom.menuClose) {
      setTimeout(() => app.dom.menuClose.focus(), 60);
    }
  }

  function close() {
    if (!app.dom.menuPanel || !app.state.menuOpen) return;
    app.state.menuOpen = false;
    app.dom.menuPanel.classList.remove("is-open");
    app.dom.menuPanel.setAttribute("aria-hidden", "true");
    if (app.dom.menuToggle) app.dom.menuToggle.setAttribute("aria-expanded", "false");
    doc.body.style.overflow = "";
    if (lastFocused && typeof lastFocused.focus === "function") {
      lastFocused.focus();
    }
  }

  app.modules.menuController = {
    open,
    close,
    init() {
      if (!app.dom.menuPanel || !app.dom.menuToggle) return;
      app.dom.menuToggle.addEventListener("click", () => {
        if (app.state.menuOpen) close();
        else open();
      });
      if (app.dom.menuClose) {
        app.dom.menuClose.addEventListener("click", close);
      }
      win.addEventListener("resize", () => {
        if (win.innerWidth >= 768 && app.state.menuOpen) close();
      });
    }
  };
})(window, document);
