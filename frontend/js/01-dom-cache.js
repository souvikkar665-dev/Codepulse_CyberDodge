/* 01-dom-cache.js — Centralized DOM element queries to avoid repeated traversal */

(function (win, doc) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  app.modules.domCache = {
    init() {
      app.dom = {
        html: doc.documentElement,
        body: doc.body,
        loader: doc.getElementById("system-loader"),
        loaderFill: doc.querySelector("[data-loader-fill]"),
        loaderPct: doc.querySelector("[data-loader-pct]"),
        loaderStatus: doc.querySelector("[data-loader-status]"),
        nav: doc.getElementById("floating-nav"),
        navLinks: Array.from(doc.querySelectorAll("[data-nav-target]")),
        navCurrentNum: doc.querySelector("[data-nav-current-num]"),
        navCurrentLabel: doc.querySelector("[data-nav-current-label]"),
        menuToggle: doc.getElementById("nav-toggle"),
        menuPanel: doc.getElementById("mobile-menu"),
        menuClose: doc.getElementById("mobile-menu-close"),
        menuLinks: Array.from(doc.querySelectorAll("[data-menu-target]")),
        progressRail: doc.getElementById("progress-rail"),
        progressFill: doc.querySelector("[data-progress-fill]"),
        progressLabel: doc.querySelector("[data-progress-label]"),
        progressSteps: Array.from(doc.querySelectorAll("[data-progress-step]")),
        sections: Array.from(doc.querySelectorAll("section[data-section-id]")),
        originSection: doc.getElementById("origin"),
        originRedPanel: doc.querySelector(".origin-red-panel"),
        cognitionPanels: Array.from(doc.querySelectorAll("[data-cognition-panel]")),
        cognitionIndicator: doc.querySelector("[data-cognition-indicator]"),
        signalModules: Array.from(doc.querySelectorAll("[data-signal-module]")),
        archiveFilters: Array.from(doc.querySelectorAll("[data-archive-filter]")),
        archiveCards: Array.from(doc.querySelectorAll("[data-archive-card]")),
        archiveEmpty: doc.getElementById("archive-empty"),
        archiveCount: doc.querySelector("[data-archive-count]"),
        archiveReset: doc.querySelector("[data-archive-reset]"),
        archiveModal: doc.getElementById("archive-modal"),
        contactForm: doc.getElementById("contact-form"),
        contactConfirmation: doc.getElementById("form-confirmation"),
        motionToggle: doc.querySelectorAll("[data-motion-toggle]"),
        parallaxEls: Array.from(doc.querySelectorAll("[data-parallax]")),
        lazyImages: Array.from(doc.querySelectorAll("img[data-lazy]")),
        cursor: doc.getElementById("lab-cursor")
      };
    }
  };
})(window, document);
