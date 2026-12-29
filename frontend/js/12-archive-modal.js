/* 12-archive-modal.js — Wide artifact inspection overlay with prev/next & focus return */

(function (win, doc) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  let lastTrigger = null;

  function getVisibleCards() {
    return app.dom.archiveCards.filter((card) => !card.hidden);
  }

  function renderArtifact(card) {
    const modal = app.dom.archiveModal;
    if (!modal || !card) return;

    const img = card.querySelector("img");
    const fields = {
      id: modal.querySelector("[data-modal-id]"),
      status: modal.querySelector("[data-modal-status]"),
      title: modal.querySelector("[data-modal-title]"),
      desc: modal.querySelector("[data-modal-desc]"),
      detail: modal.querySelector("[data-modal-detail]"),
      year: modal.querySelector("[data-modal-year]"),
      cat: modal.querySelector("[data-modal-category]"),
      source: modal.querySelector("[data-modal-source]"),
      format: modal.querySelector("[data-modal-format]"),
      image: modal.querySelector("[data-modal-img]"),
      pos: modal.querySelector("[data-modal-position]")
    };

    const visible = getVisibleCards();
    const posIdx = visible.indexOf(card);
    app.state.activeArtifactIndex = posIdx >= 0 ? posIdx : 0;

    if (fields.id) fields.id.textContent = card.dataset.artifactId || "ARCHIVE / 00";
    if (fields.status) fields.status.textContent = card.dataset.status || "CONCEPTUAL";
    if (fields.title) fields.title.textContent = card.dataset.title || "";
    if (fields.desc) fields.desc.textContent = card.dataset.desc || "";
    if (fields.detail) fields.detail.textContent = card.dataset.detail || "";
    if (fields.year) fields.year.textContent = card.dataset.year || "2026";
    if (fields.cat) fields.cat.textContent = (card.dataset.category || "").toUpperCase();
    if (fields.source) fields.source.textContent = card.dataset.source || "SYNTHOPSIS LAB";
    if (fields.format) fields.format.textContent = card.dataset.format || "ARCHIVAL PLATE";
    if (fields.pos) {
      fields.pos.textContent =
        String(app.state.activeArtifactIndex + 1).padStart(2, "0") +
        " / " +
        String(visible.length).padStart(2, "0");
    }
    if (fields.image && img) {
      fields.image.src = img.getAttribute("data-full-src") || img.getAttribute("src") || "";
      fields.image.alt = img.getAttribute("alt") || card.dataset.title || "Archive artifact";
    }
  }

  function open(card, triggerEl) {
    const modal = app.dom.archiveModal;
    if (!modal || !card) return;
    lastTrigger = triggerEl || doc.activeElement;
    renderArtifact(card);
    app.state.modalOpen = true;
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    doc.body.style.overflow = "hidden";

    const closeBtn = modal.querySelector("[data-modal-close]");
    if (closeBtn) {
      setTimeout(() => closeBtn.focus(), 60);
    }

    if (app.modules.analyticsHooks) {
      app.modules.analyticsHooks.track("archive_open", { id: card.dataset.artifactId });
    }
  }

  function close() {
    const modal = app.dom.archiveModal;
    if (!modal || !app.state.modalOpen) return;
    app.state.modalOpen = false;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    doc.body.style.overflow = "";
    if (lastTrigger && typeof lastTrigger.focus === "function") {
      lastTrigger.focus();
    }
  }

  function step(delta) {
    const visible = getVisibleCards();
    if (!visible.length) return;
    const nextIdx = (app.state.activeArtifactIndex + delta + visible.length) % visible.length;
    renderArtifact(visible[nextIdx]);
  }

  app.modules.archiveModal = {
    open,
    close,
    step,
    init() {
      const modal = app.dom.archiveModal;
      if (!modal || !app.dom.archiveCards.length) return;

      app.dom.archiveCards.forEach((card) => {
        const trigger = card.querySelector("[data-open-artifact]") || card;
        trigger.addEventListener("click", () => open(card, trigger));
      });

      const closeBtn = modal.querySelector("[data-modal-close]");
      const prevBtn = modal.querySelector("[data-modal-prev]");
      const nextBtn = modal.querySelector("[data-modal-next]");

      if (closeBtn) closeBtn.addEventListener("click", close);
      if (prevBtn) prevBtn.addEventListener("click", () => step(-1));
      if (nextBtn) nextBtn.addEventListener("click", () => step(1));

      modal.addEventListener("click", (evt) => {
        if (evt.target === modal) close();
      });
    }
  };
})(window, document);
