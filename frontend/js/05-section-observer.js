/* 05-section-observer.js — Tracks visible section and updates orientation signals */

(function (win) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  app.modules.sectionObserver = {
    init() {
      if (!app.dom.sections.length || typeof IntersectionObserver !== "function") return;

      const observer = new IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter((entry) => entry.isIntersecting)
            .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

          if (visible.length && app.modules.navigation) {
            const topId = visible[0].target.dataset.sectionId;
            if (topId && topId !== app.state.activeSection) {
              app.modules.navigation.setActiveSection(topId);
            }
          }
        },
        {
          rootMargin: "-22% 0px -48% 0px",
          threshold: [0.05, 0.25, 0.5, 0.75]
        }
      );

      app.dom.sections.forEach((sec) => observer.observe(sec));
    }
  };
})(window);
