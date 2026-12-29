/* 11-archive-filter.js — Archive category filtering (max 3 filters + All) & empty state */

(function (win) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  function applyFilter(category) {
    const cards = app.dom.archiveCards;
    const filters = app.dom.archiveFilters;
    if (!cards.length) return;

    app.state.activeArchiveFilter = category;
    let visibleCount = 0;

    filters.forEach((btn) => {
      const active = btn.dataset.archiveFilter === category;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    cards.forEach((card) => {
      const match = category === "all" || card.dataset.category === category;
      card.hidden = !match;
      if (match) visibleCount += 1;
    });

    if (app.dom.archiveEmpty) {
      app.dom.archiveEmpty.hidden = visibleCount > 0;
    }

    if (app.dom.archiveCount) {
      app.dom.archiveCount.textContent = String(visibleCount).padStart(2, "0") + " ITEMS";
    }

    if (app.modules.analyticsHooks) {
      app.modules.analyticsHooks.track("archive_filter", { category, count: visibleCount });
    }
  }

  app.modules.archiveFilter = {
    applyFilter,
    init() {
      if (!app.dom.archiveFilters.length) return;
      app.dom.archiveFilters.forEach((btn) => {
        btn.addEventListener("click", () => {
          applyFilter(btn.dataset.archiveFilter || "all");
        });
      });

      if (app.dom.archiveReset) {
        app.dom.archiveReset.addEventListener("click", () => applyFilter("all"));
      }

      applyFilter("all");
    }
  };
})(window);
