/* 02-navigation.js — Active section highlighting, smooth anchor scrolling & URL sync */

(function (win) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  const SECTION_META = {
    origin: { num: "01", label: "ORIGIN" },
    cognition: { num: "02", label: "COGNITION" },
    signals: { num: "03", label: "SIGNALS" },
    archive: { num: "04", label: "ARCHIVE" },
    contact: { num: "05", label: "CONTACT" }
  };

  function scrollToSection(id) {
    const target = document.getElementById(id);
    if (!target) return false;
    const behavior = app.state.reducedMotion ? "auto" : "smooth";
    target.scrollIntoView({ behavior, block: "start" });
    return true;
  }

  function setActiveSection(id) {
    if (!id || !SECTION_META[id]) return;
    app.state.activeSection = id;
    const meta = SECTION_META[id];

    app.dom.navLinks.forEach((link) => {
      const match = link.dataset.navTarget === id;
      link.classList.toggle("is-active", match);
      if (match) {
        link.setAttribute("aria-current", "location");
      } else {
        link.removeAttribute("aria-current");
      }
    });

    app.dom.menuLinks.forEach((link) => {
      link.classList.toggle("is-active", link.dataset.menuTarget === id);
    });

    app.dom.sections.forEach((sec) => {
      sec.classList.toggle("is-active", sec.dataset.sectionId === id);
    });

    if (app.dom.navCurrentNum) app.dom.navCurrentNum.textContent = meta.num;
    if (app.dom.navCurrentLabel) app.dom.navCurrentLabel.textContent = meta.label;

    if (app.modules.progressRail) {
      app.modules.progressRail.updateActive(id, meta.num);
    }

    if (app.modules.analyticsHooks) {
      app.modules.analyticsHooks.track("section_view", { section: id, index: meta.num });
    }
  }

  app.modules.navigation = {
    SECTION_META,
    scrollToSection,
    setActiveSection,
    init() {
      const anchorTriggers = document.querySelectorAll('a[href^="#"], button[data-scroll-to]');
      anchorTriggers.forEach((el) => {
        el.addEventListener("click", (evt) => {
          const id = el.dataset.scrollTo || (el.getAttribute("href") || "").slice(1);
          if (!id || !SECTION_META[id]) return;
          if (!document.getElementById(id)) return;
          evt.preventDefault();
          scrollToSection(id);
          setActiveSection(id);
          if (win.history && win.history.replaceState) {
            win.history.replaceState(null, "", "#" + id);
          }
          if (app.state.menuOpen && app.modules.menuController) {
            app.modules.menuController.close();
          }
        });
      });

      const initialHash = (win.location.hash || "").replace("#", "");
      if (SECTION_META[initialHash]) {
        setActiveSection(initialHash);
      } else if (app.dom.sections.length) {
        setActiveSection(app.dom.sections[0].dataset.sectionId);
      }
    }
  };
})(window);
