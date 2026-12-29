/* 17-lazy-media.js — Below-the-fold lazy loading with graceful fallback states */

(function (win) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  function loadImage(img) {
    const src = img.getAttribute("data-src");
    if (src) {
      img.setAttribute("src", src);
      img.removeAttribute("data-src");
    }
    const markLoaded = () => img.classList.add("is-loaded");
    if (img.complete) {
      markLoaded();
    } else {
      img.addEventListener("load", markLoaded, { once: true });
      img.addEventListener("error", markLoaded, { once: true });
    }
  }

  app.modules.lazyMedia = {
    init() {
      const imgs = app.dom.lazyImages;
      if (!imgs.length) return;

      if (typeof IntersectionObserver !== "function") {
        imgs.forEach(loadImage);
        return;
      }

      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              loadImage(entry.target);
              io.unobserve(entry.target);
            }
          });
        },
        { rootMargin: "200px 0px" }
      );

      imgs.forEach((img) => {
        if (img.getAttribute("src")) {
          img.classList.add("is-loaded");
        } else {
          io.observe(img);
        }
      });
    }
  };
})(window);
