/* auth-gate.js — intro film → name-ID login → workspace.
   Name IDs live in this browser's localStorage. They separate workspaces; they are not password security. */
(function (win, doc) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  const gate = doc.getElementById("entry-gate");
  if (!gate) return;

  const USERS = "synthopsis_users_v1";
  const SKIP_ONCE = "synthopsis_skip_intro";
  const WORKSPACE = "synthopsis_briefready_state_v1";
  const INTROS = ["assets/intro/introvideo.mp4", "assets/intro/introvideo.mp3"];
  const $ = (id) => doc.getElementById(id);

  let users = [];
  try {
    const stored = JSON.parse(win.localStorage.getItem(USERS) || "[]");
    if (Array.isArray(stored)) users = stored.filter((u) => typeof u === "string");
  } catch (e) { /* storage blocked or corrupt: start empty */ }

  // Calm mode is read here because the motion module only starts after sign-in
  function calm() {
    try {
      const stored = win.localStorage.getItem("synthopsis-reduced-motion");
      if (stored !== null) return stored === "true";
    } catch (e) { /* follow the system setting */ }
    return Boolean(win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  let current = "";
  let mode = users.length ? "enter" : "register";
  let signIn;
  const ready = new Promise((resolve) => { signIn = resolve; });
  let reveal;
  const revealed = new Promise((resolve) => { reveal = resolve; });   // after the opening transition
  app.gate = { ready, revealed, cinematic: false, userKey: () => current.toLowerCase() };

  const find = (id) => users.find((u) => u.toLowerCase() === id.toLowerCase());

  // Keep the page behind the gate out of reach of keyboard and screen readers
  const behind = Array.from(doc.body.children).filter((el) => el !== gate && el.tagName !== "SCRIPT");
  behind.forEach((el) => { el.inert = true; });

  /* ---------- Intro ---------- */
  const intro = $("gate-intro");
  const video = $("gate-video");
  const play = $("gate-play");
  let introDone = false;
  let skip = false;
  let source = 0;

  /* Picture and sound fade in at the start and out before the end */
  const FADE = 1.2;   // seconds
  let frame = 0;
  function fadeLoop() {
    if (introDone || video.paused) return;
    const left = (video.duration || Infinity) - video.currentTime;
    intro.classList.toggle("is-ending", left <= FADE);
    video.volume = Math.max(0, Math.min(1, video.currentTime / FADE, left / FADE));
    frame = win.requestAnimationFrame(fadeLoop);
  }

  function stopVideo() {
    win.cancelAnimationFrame(frame);
    video.pause();
    video.removeAttribute("src");
    video.load();
  }

  function showLogin() {
    if (introDone) return;
    introDone = true;
    win.cancelAnimationFrame(frame);
    const login = $("gate-login");
    const open = () => {
      login.hidden = false;
      render();
      $("gate-id").focus({ preventScroll: true });
    };
    if (calm() || skip) {
      stopVideo();
      intro.hidden = true;
      return open();
    }
    // Fade to black, then dissolve the black away to show the login page
    intro.classList.add("is-leaving");
    const startVolume = video.volume, began = win.performance.now();
    const quiet = win.setInterval(() => {
      const t = (win.performance.now() - began) / 600;
      video.volume = Math.max(0, startVolume * (1 - t));
      if (t >= 1) win.clearInterval(quiet);
    }, 40);
    win.setTimeout(() => {
      win.clearInterval(quiet);
      stopVideo();
      login.classList.add("is-entering");
      open();
      intro.classList.add("is-gone");
      win.setTimeout(() => { intro.hidden = true; }, 800);
    }, 650);
  }

  function startVideo() {
    const attempt = video.play();
    if (attempt) attempt.catch((err) => {
      // Browsers block autoplay with sound until the visitor clicks
      if (err.name === "NotAllowedError" && !introDone) play.hidden = false;
    });
  }

  function loadIntro() {
    video.src = INTROS[source];
    startVideo();
  }

  video.addEventListener("error", () => {
    if (introDone) return;
    source += 1;
    if (source < INTROS.length) loadIntro();
    else showLogin();
  });
  video.addEventListener("loadedmetadata", () => { $("gate-title").hidden = video.videoWidth > 0; });
  video.addEventListener("playing", () => {
    play.hidden = true;
    intro.classList.add("is-live");
    win.cancelAnimationFrame(frame);
    fadeLoop();
  });
  video.addEventListener("ended", showLogin);
  play.addEventListener("click", startVideo);
  $("gate-skip").addEventListener("click", showLogin);
  doc.addEventListener("keydown", (e) => { if (e.key === "Escape") showLogin(); });

  /* ---------- Login / register ---------- */
  const PROFILES = "synthopsis_profiles_v1";
  let profiles = {};
  try { profiles = JSON.parse(win.localStorage.getItem(PROFILES) || "{}") || {}; } catch (e) { profiles = {}; }
  const profile = (name) => profiles["id:" + name.toLowerCase()];

  function say(text, inputId) {
    $("gate-error").textContent = text || "";
    ["gate-id", "gate-email", "gate-terms"].forEach((id) => $(id).setAttribute("aria-invalid", String(id === inputId)));
    if (inputId) $(inputId).focus();
  }

  // Email and terms are asked from new IDs, and once from IDs made before they existed
  function fields() {
    const saved = find($("gate-id").value.trim());
    const needs = mode === "register" || Boolean(saved && !profile(saved));
    $("gate-email-field").hidden = !needs;
    $("gate-terms-row").hidden = !needs;
    const known = mode === "enter" && saved && profile(saved);
    $("gate-updates-row").hidden = $("gate-updates-note").hidden = !(needs || known);
    $("gate-updates").checked = Boolean(known && profile(saved).updates);
  }

  function render() {
    const registering = mode === "register";
    [["gate-tab-enter", !registering], ["gate-tab-register", registering]].forEach(([id, on]) => {
      $(id).classList.toggle("is-active", on);
      $(id).setAttribute("aria-pressed", String(on));
    });
    $("gate-submit").textContent = registering ? "Register and enter" : "Enter workspace";
    $("gate-message").textContent = "3–24 characters: letters, numbers, dot, dash or underscore.";
    say("");
    fields();

    const list = $("gate-saved");
    list.textContent = "";
    list.hidden = registering || !users.length;
    users.forEach((name) => {
      const chip = doc.createElement("button");
      chip.type = "button";
      chip.className = "btn-tertiary";
      chip.textContent = name;
      chip.addEventListener("click", () => {
        $("gate-id").value = name;
        fields();
        if (profile(name)) return $("gate-form").requestSubmit();
        say("Add your email and accept the terms to continue.", "gate-email");
      });
      list.appendChild(chip);
    });
  }

  function register(name) {
    const first = !users.length;
    users.push(name);
    try {
      win.localStorage.setItem(USERS, JSON.stringify(users));
      // The first registered ID inherits any draft made before login existed
      const old = win.localStorage.getItem(WORKSPACE);
      if (first && old) win.localStorage.setItem(WORKSPACE + "::" + name.toLowerCase(), old);
    } catch (e) { /* storage blocked: ID lasts for this visit only */ }
  }

  function saveProfile(name, data) {
    profiles["id:" + name.toLowerCase()] = data;
    try { win.localStorage.setItem(PROFILES, JSON.stringify(profiles)); } catch (e) { /* this visit only */ }
  }

  function enter(name) {
    current = name;
    if (win.speechSynthesis) win.speechSynthesis.cancel();
    if (calm()) { openWorkspace(name); return reveal(); }
    cinematicEntry(name);
  }

  // Drafting-paper shutters close over the login page, name the workspace, then part
  function cinematicEntry(name) {
    app.gate.cinematic = true;
    const curtain = doc.createElement("div");
    curtain.className = "curtain";
    curtain.innerHTML = '<div class="curtain__leaf curtain__leaf--top"></div><div class="curtain__leaf curtain__leaf--bottom"></div>' +
      '<div class="curtain__seam" aria-hidden="true"></div><div class="curtain__badge" role="status">' +
      '<img src="assets/logos/syn-logo.png" alt="" width="180" height="72"><p class="curtain__label">Opening workspace</p>' +
      '<p class="curtain__name"></p><div class="curtain__rail" aria-hidden="true"><i></i></div></div>';
    curtain.querySelector(".curtain__name").textContent = name;
    doc.body.appendChild(curtain);
    gate.classList.add("is-departing");

    win.setTimeout(() => {          // fully covered: swap pages unseen
      openWorkspace(name);
      win.scrollTo(0, 0);
    }, 750);
    win.setTimeout(() => {
      curtain.classList.add("is-opening");
      doc.body.classList.add("is-arriving");
    }, 1750);
    win.setTimeout(() => {
      curtain.remove();
      doc.body.classList.remove("is-arriving");
      reveal();
    }, 3100);
  }

  function openWorkspace(name) {
    gate.hidden = true;
    behind.forEach((el) => { el.inert = false; });
    doc.querySelectorAll("[data-sign-out]").forEach((btn) => {
      btn.textContent = "Sign out " + name;
      btn.addEventListener("click", () => {
        try { win.sessionStorage.setItem(SKIP_ONCE, "1"); } catch (e) { /* intro will replay */ }
        win.location.reload();
      });
    });
    signIn(name);
  }

  app.speak = (text) => {
    const synth = win.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    // Short chunks: some browsers cut off long utterances
    (text.match(/[^.!?\n]+[.!?]*/g) || []).forEach((part) => synth.speak(new win.SpeechSynthesisUtterance(part)));
  };

  const dialog = $("gate-dialog");
  $("gate-read").addEventListener("click", () => dialog.showModal());
  $("gate-close").addEventListener("click", () => dialog.close());
  $("gate-agree").addEventListener("click", () => { $("gate-terms").checked = true; say(""); dialog.close(); });
  $("gate-aloud").addEventListener("click", () => app.speak($("gate-dialog-text").innerText));
  $("gate-aloud").hidden = !win.speechSynthesis;
  dialog.addEventListener("close", () => { if (win.speechSynthesis) win.speechSynthesis.cancel(); });

  $("gate-id").addEventListener("input", fields);
  $("gate-tab-enter").addEventListener("click", () => { mode = "enter"; render(); });
  $("gate-tab-register").addEventListener("click", () => { mode = "register"; render(); });
  // Resolves to null when there is no backend (static hosting or file://)
  app.post = async (path, body) => {
    try {
      const res = await win.fetch((win.BRIEFREADY_API_URL || "") + path, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
      });
      if ([404, 405, 501].includes(res.status)) return null;
      const data = await res.json();
      return res.ok ? data : { ok: false, error: data.detail };
    } catch (e) { return null; }
  };

  $("gate-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("gate-id").value.trim();
    if (!/^[A-Za-z0-9._-]{3,24}$/.test(name)) return say("Use 3–24 letters, numbers, dots, dashes or underscores.", "gate-id");
    const saved = find(name);
    const taken = "That name ID is taken. Choose Enter workspace to use it.";
    const unknown = "That name ID isn’t registered. Choose New register to create it.";
    if (mode === "register" && saved) return say(taken, "gate-id");

    let data = saved && profile(saved);
    const needs = !$("gate-email-field").hidden;
    const email = needs ? $("gate-email").value.trim() : (data && data.email) || "";
    if (needs && (!email || !$("gate-email").checkValidity())) return say("Enter a valid email address, like name@example.com.", "gate-email");
    if (needs && !$("gate-terms").checked) return say("Tick the box to agree to the terms before you continue.", "gate-terms");
    const updates = $("gate-updates-row").hidden ? null : $("gate-updates").checked;

    $("gate-submit").disabled = true;
    const res = await app.post("/api/account", { name, mode, email, agreed: needs || Boolean(data), updates });
    $("gate-submit").disabled = false;

    if (res && !res.ok) {
      if (res.error === "unknown" && saved) {
        delete profiles["id:" + saved.toLowerCase()];
        fields();
        return say("Add your email and accept the terms to continue.", "gate-email");
      }
      const text = { taken, unknown, consent: "Check your email address and accept the terms." }[res.error];
      return say(text || String(res.error), "gate-id");
    }
    if (!res && mode === "enter" && !saved) return say(unknown, "gate-id");

    const id = saved || (res && res.name) || name;
    data = Object.assign({ email, agreedAt: new Date().toISOString() }, data);
    data.updates = res ? res.updates : updates === null ? Boolean(data.updates) : updates;
    if (!saved) register(id);
    saveProfile(id, data);
    enter(id);
  });

  try {
    skip = win.sessionStorage.getItem(SKIP_ONCE) === "1";
    win.sessionStorage.removeItem(SKIP_ONCE);
  } catch (e) { /* play the intro */ }
  if (skip) showLogin();   // signed out: straight to the login page
  else loadIntro();
})(window, document);
