/* 13-contact-form.js — Form submission, calm confirmation panel & reset flow */

(function (win) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  app.modules.contactForm = {
    init() {
      const form = app.dom.contactForm;
      const confirmation = app.dom.contactConfirmation;
      if (!form) return;

      if (app.modules.formValidation) {
        app.modules.formValidation.attach(form);
      }

      form.addEventListener("submit", (evt) => {
        evt.preventDefault();

        const valid = app.modules.formValidation
          ? app.modules.formValidation.validateForm(form)
          : form.checkValidity();

        if (!valid) return;

        const name = (form.elements.name.value || "").trim();
        const email = (form.elements.email.value || "").trim();
        const reason = form.elements.reason.value || "Collaboration";
        let refId = "kept in this browser only, not sent";

        const submitBtn = form.querySelector('button[type="submit"]');
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.innerHTML = '<span>Logging inquiry</span><span class="btn__arrow">→</span>';
        }

        const message = (form.elements.message.value || "").trim();
        const send = app.post ? app.post("/api/contact", { name, email, reason, message }) : Promise.resolve(null);
        send.then((res) => {
          if (res && res.ok === false) {
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.innerHTML = '<span>Not sent. Try again</span><span class="btn__arrow">→</span>';
            }
            if (app.modules.workbenchStore && res.error) {
              app.modules.workbenchStore.toast(res.error);
            }
            return;
          }
          const savedOnServer = Boolean(res && res.ref);
          if (savedOnServer) refId = res.ref;
          form.hidden = true;
          if (confirmation) {
            const setField = (sel, val) => {
              const el = confirmation.querySelector(sel);
              if (el) el.textContent = val;
            };
            setField("[data-confirm-name]", name);
            setField("[data-confirm-email]", email);
            setField("[data-confirm-reason]", reason);
            setField("[data-confirm-ref]", refId);
            setField(
              "[data-confirm-note]",
              savedOnServer
                ? "Your message has been saved on the server under this reference number. Next step: return to the BriefReady workbench or submit another inquiry."
                : "Backend server was unavailable, so this message was kept in this browser session only and not sent."
            );
            confirmation.hidden = false;
            confirmation.focus();
          }

          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<span>Start a conversation</span><span class="btn__arrow">→</span>';
          }

          if (app.modules.analyticsHooks) {
            app.modules.analyticsHooks.track("contact_submit", { reason, refId });
          }
        });
      });

      const resetBtn = confirmation && confirmation.querySelector("[data-confirm-reset]");
      if (resetBtn) {
        resetBtn.addEventListener("click", () => {
          form.reset();
          form.querySelectorAll(".form-field").forEach((f) => {
            f.classList.remove("is-error", "is-valid");
            const msg = f.querySelector("[data-field-msg]");
            if (msg) {
              msg.textContent = "";
              msg.removeAttribute("data-prefix");
            }
          });
          confirmation.hidden = true;
          form.hidden = false;
          if (form.elements.name) form.elements.name.focus();
        });
      }
    }
  };
})(window);
