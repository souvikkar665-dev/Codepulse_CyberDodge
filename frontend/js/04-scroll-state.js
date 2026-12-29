/* 04-scroll-state.js — Header surface switch, hide/reveal on scroll & restrained parallax */

(function (win) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  let lastY = 0;
  let ticking = false;

  function update() {
    const y = win.scrollY || win.pageYOffset || 0;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - win.innerHeight);
    const pct = Math.min(100, Math.max(0, (y / maxScroll) * 100));
    app.state.scrollProgress = pct;

    if (app.dom.nav) {
      app.dom.nav.classList.toggle("is-scrolled", y > 12);
      // Reveal on upward scroll, tuck gently only after passing Origin
      if (y > 420 && y > lastY + 8 && !app.state.menuOpen && !app.state.modalOpen) {
        app.dom.nav.classList.add("is-hidden");
      } else if (y < lastY - 6 || y <= 420) {
        app.dom.nav.classList.remove("is-hidden");
      }
    }

    if (app.modules.progressRail) {
      app.modules.progressRail.updateScroll(pct);
    }

    // Restrained parallax strictly on background archival fragments
    if (!app.state.reducedMotion && app.dom.parallaxEls.length) {
      app.dom.parallaxEls.forEach((el) => {
        const speed = parseFloat(el.dataset.parallax) || 0.04;
        const rect = el.getBoundingClientRect();
        const offset = (rect.top - win.innerHeight * 0.5) * speed;
        const clamped = Math.max(-18, Math.min(18, offset));
        el.style.transform = `translate3d(0, ${clamped.toFixed(1)}px, 0)`;
      });
    }

    lastY = y;
    ticking = false;
  }

  app.modules.scrollState = {
    update,
    init() {
      win.addEventListener(
        "scroll",
        () => {
          if (!ticking) {
            win.requestAnimationFrame(update);
            ticking = true;
          }
        },
        { passive: true }
      );
      update();
    }
  };
})(window);
