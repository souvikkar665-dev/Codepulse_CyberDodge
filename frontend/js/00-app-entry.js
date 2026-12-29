/* 00-app-entry.js — Startup coordination and page-level initialization */

(function (win, doc) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.state = Object.assign(
    {
      activeSection: "origin",
      menuOpen: false,
      modalOpen: false,
      reducedMotion: false,
      scrollProgress: 0,
      activeCognitionIndex: 0,
      activeSignalId: "sig-01",
      activeArchiveFilter: "all",
      activeArtifactIndex: 0
    },
    app.state || {}
  );
  app.modules = app.modules || {};
  app.dom = app.dom || {};

  function init() {
    doc.documentElement.classList.remove("no-js");
    doc.documentElement.classList.add("js-ready");

    // 1. Cache shared DOM references
    if (app.modules.domCache) app.modules.domCache.init();

    // 2. Respect reduced motion before animations run
    if (app.modules.motionPreferences) app.modules.motionPreferences.init();

    // 3. Loading rail completes quickly and never blocks content
    if (app.modules.loadingState) app.modules.loadingState.init();

    // 4. Orientation: navigation, mobile menu, scroll state, observer, progress rail
    if (app.modules.navigation) app.modules.navigation.init();
    if (app.modules.menuController) app.modules.menuController.init();
    if (app.modules.scrollState) app.modules.scrollState.init();
    if (app.modules.sectionObserver) app.modules.sectionObserver.init();
    if (app.modules.progressRail) app.modules.progressRail.init();

    // 5. Section-specific controllers (only activate if their section exists)
    if (app.modules.heroSequence) app.modules.heroSequence.init();
    if (app.modules.cognitionPanels) app.modules.cognitionPanels.init();
    if (app.modules.signalsController) app.modules.signalsController.init();
    if (app.modules.signalReadout) app.modules.signalReadout.init();
    if (app.modules.archiveFilter) app.modules.archiveFilter.init();
    if (app.modules.archiveModal) app.modules.archiveModal.init();
    if (app.modules.contactForm) app.modules.contactForm.init();
    if (app.modules.workbenchRender) app.modules.workbenchRender.init();

    // 6. Progressive enhancements & accessibility utilities
    if (app.modules.cursorSystem) app.modules.cursorSystem.init();
    if (app.modules.lazyMedia) app.modules.lazyMedia.init();
    if (app.modules.keyboardControls) app.modules.keyboardControls.init();
    if (app.modules.analyticsHooks) app.modules.analyticsHooks.init();

    // Reveal elements already inside viewport
    if (typeof IntersectionObserver === "function") {
      const revealEls = doc.querySelectorAll(".reveal-item");
      const revObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-revealed");
              revObserver.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.08, rootMargin: "0px 0px -24px 0px" }
      );
      revealEls.forEach((el) => revObserver.observe(el));
    } else {
      doc.querySelectorAll(".reveal-item").forEach((el) => el.classList.add("is-revealed"));
    }
  }

  // On the main page, wait until a name ID has signed in
  const start = () => (app.gate ? app.gate.ready.then(init) : init());

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})(window, document);
