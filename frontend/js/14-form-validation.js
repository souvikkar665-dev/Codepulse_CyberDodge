/* 14-form-validation.js — Accessible inline validation beside every field */

(function (win) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  app.modules = app.modules || {};

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function setFieldState(input, isValid, message) {
    const field = input.closest(".form-field");
    if (!field) return isValid;
    const msgEl = field.querySelector("[data-field-msg]");
    field.classList.toggle("is-error", !isValid);
    field.classList.toggle("is-valid", isValid);
    input.setAttribute("aria-invalid", String(!isValid));
    if (msgEl) {
      msgEl.textContent = message || "";
      msgEl.setAttribute("data-prefix", isValid ? "" : "ERROR / ");
    }
    return isValid;
  }

  function validateInput(input) {
    const name = input.name;
    const value = (input.value || "").trim();

    if (name === "name") {
      if (value.length < 2) {
        return setFieldState(input, false, "Enter your name (at least 2 characters).");
      }
      return setFieldState(input, true, "");
    }

    if (name === "email") {
      if (!EMAIL_RE.test(value)) {
        return setFieldState(input, false, "Provide a valid email address so we can reply.");
      }
      return setFieldState(input, true, "");
    }

    if (name === "reason") {
      if (!value) {
        return setFieldState(input, false, "Select a reason for reaching out.");
      }
      return setFieldState(input, true, "");
    }

    if (name === "message") {
      if (value.length < 12) {
        return setFieldState(input, false, "Add a short note (at least 12 characters).");
      }
      return setFieldState(input, true, "");
    }

    return true;
  }

  function validateForm(form) {
    const inputs = Array.from(form.querySelectorAll("input, select, textarea"));
    let firstInvalid = null;
    let allValid = true;

    inputs.forEach((input) => {
      const ok = validateInput(input);
      if (!ok) {
        allValid = false;
        if (!firstInvalid) firstInvalid = input;
      }
    });

    if (firstInvalid) firstInvalid.focus();
    return allValid;
  }

  function attach(form) {
    const inputs = Array.from(form.querySelectorAll("input, select, textarea"));
    inputs.forEach((input) => {
      input.addEventListener("blur", () => {
        if ((input.value || "").trim().length > 0) {
          validateInput(input);
        }
      });
      input.addEventListener("input", () => {
        const field = input.closest(".form-field");
        if (field && field.classList.contains("is-error")) {
          validateInput(input);
        }
      });
    });
  }

  app.modules.formValidation = {
    validateInput,
    validateForm,
    attach
  };
})(window);
