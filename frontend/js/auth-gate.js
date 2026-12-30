/* auth-gate.js — intro film → password-protected name-ID login → workspace.
   With the backend running, passwords are verified on the server (salted PBKDF2-SHA256).
   In static/offline mode, salted hashes are stored in localStorage (never plain text). */
(function (win, doc) {
  "use strict";

  const app = (win.Synthopsis = win.Synthopsis || {});
  const gate = doc.getElementById("entry-gate");
  if (!gate) return;

  const USERS = "synthopsis_users_v1";
  const SKIP_ONCE = "synthopsis_skip_intro";
  const FRESH_LOGIN = "synthopsis_fresh_login";
  const WORKSPACE = "synthopsis_briefready_state_v1";
  const INTROS = ["assets/intro/introvideo.mp4", "assets/intro/introvideo.mp3"];
  const MIN_PASSWORD_LEN = 6;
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
  let currentDisplayName = "";
  let mode = users.length ? "enter" : "register";
  let passwordSetup = false;
  let signIn;
  const ready = new Promise((resolve) => { signIn = resolve; });
  let reveal;
  const revealed = new Promise((resolve) => { reveal = resolve; });   // after the opening transition
  app.gate = {
    ready,
    revealed,
    cinematic: false,
    userKey: () => current.toLowerCase(),
    displayName: () => currentDisplayName || current
  };

  const find = (id) => users.find((u) => u.toLowerCase() === id.toLowerCase());

  // Keep the page behind the gate out of reach of keyboard and screen readers
  const behind = Array.from(doc.body.children).filter((el) => el !== gate && el.tagName !== "SCRIPT");
  behind.forEach((el) => { el.inert = true; });

  /* ---------- Password hashing (offline/static fallback) ---------- */
  const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const fromHex = (hex) => {
    const out = new Uint8Array(Math.floor(hex.length / 2));
    for (let i = 0; i < out.length; i += 1) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return out;
  };
  function randomSaltHex() {
    const bytes = new Uint8Array(16);
    if (win.crypto && win.crypto.getRandomValues) {
      win.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    return toHex(bytes);
  }
  function timingSafeEqual(a, b) {
    if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }
  // Minimal FIPS 180-4 SHA-256 fallback for non-secure contexts (e.g. file:// or plain HTTP LAN)
  function sha256HexFallback(input) {
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const bytes = new TextEncoder().encode(input);
    const bitLen = bytes.length * 8;
    const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
    const buf = new Uint8Array(paddedLen);
    buf.set(bytes);
    buf[bytes.length] = 0x80;
    const view = new DataView(buf.buffer);
    view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
    view.setUint32(paddedLen - 4, bitLen >>> 0, false);
    const r = (n, x) => (x >>> n) | (x << (32 - n));
    const W = new Uint32Array(64);
    for (let i = 0; i < paddedLen; i += 64) {
      for (let t = 0; t < 16; t += 1) W[t] = view.getUint32(i + t * 4, false);
      for (let t = 16; t < 64; t += 1) {
        const s0 = r(7, W[t - 15]) ^ r(18, W[t - 15]) ^ (W[t - 15] >>> 3);
        const s1 = r(17, W[t - 2]) ^ r(19, W[t - 2]) ^ (W[t - 2] >>> 10);
        W[t] = (W[t - 16] + s0 + W[t - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let t = 0; t < 64; t += 1) {
        const S1 = r(6, e) ^ r(11, e) ^ r(25, e);
        const ch = (e & f) ^ (~e & g);
        const T1 = (h + S1 + ch + K[t] + W[t]) >>> 0;
        const S0 = r(2, a) ^ r(13, a) ^ r(22, a);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const T2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + T1) >>> 0; d = c; c = b; b = a; a = (T1 + T2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map((v) => v.toString(16).padStart(8, "0")).join("");
  }
  async function pbkdf2Hex(password, saltHex, iterations) {
    const enc = new TextEncoder();
    const key = await win.crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await win.crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: fromHex(saltHex), iterations, hash: "SHA-256" },
      key,
      256
    );
    return toHex(new Uint8Array(bits));
  }
  function iteratedSha256Hex(password, saltHex, iterations) {
    let acc = saltHex + ":" + password;
    for (let i = 0; i < iterations; i += 1) acc = sha256HexFallback(acc + ":" + saltHex);
    return acc;
  }
  async function hashLocalPassword(password) {
    const saltHex = randomSaltHex();
    if (win.crypto && win.crypto.subtle) {
      const iterations = 100000;
      const digest = await pbkdf2Hex(password, saltHex, iterations);
      return `pbkdf2_sha256$${iterations}$${saltHex}$${digest}`;
    }
    const iterations = 250;
    const digest = iteratedSha256Hex(password, saltHex, iterations);
    return `sha256_iter$${iterations}$${saltHex}$${digest}`;
  }
  async function verifyLocalPassword(password, stored) {
    if (typeof stored !== "string") return false;
    const parts = stored.split("$");
    if (parts.length !== 4) return false;
    const [scheme, iterStr, saltHex, expected] = parts;
    const iterations = Number(iterStr);
    if (!Number.isInteger(iterations) || iterations <= 0 || !saltHex || !expected) return false;
    if (scheme === "pbkdf2_sha256" && win.crypto && win.crypto.subtle) {
      const actual = await pbkdf2Hex(password, saltHex, iterations);
      return timingSafeEqual(actual, expected);
    }
    if (scheme === "sha256_iter") {
      const actual = iteratedSha256Hex(password, saltHex, iterations);
      return timingSafeEqual(actual, expected);
    }
    return false;
  }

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
    if (!video.muted) {
      video.volume = Math.max(0, Math.min(1, video.currentTime / FADE, left / FADE));
    }
    frame = win.requestAnimationFrame(fadeLoop);
  }

  function stopVideo() {
    win.cancelAnimationFrame(frame);
    video.pause();
    video.removeAttribute("src");
    video.load();
  }

  function releaseIntroLock() {
    gate.classList.remove("is-intro");
    doc.body.classList.remove("is-gate-intro");
  }

  function showLogin() {
    if (introDone) return;
    introDone = true;
    win.cancelAnimationFrame(frame);
    const login = $("gate-login");
    const open = () => {
      releaseIntroLock();
      login.hidden = false;
      render();
      if (freshLogin) {
        clearLoginForm();
        login.classList.add("is-entering");
      }
      $("gate-full-name").focus({ preventScroll: true });
    };
    if (calm() || skip) {
      stopVideo();
      intro.hidden = true;
      return open();
    }
    // Fade to black, then dissolve the black away to show the login page
    intro.classList.add("is-leaving");
    const startVolume = video.muted ? 0 : video.volume, began = win.performance.now();
    const quiet = win.setInterval(() => {
      const t = (win.performance.now() - began) / 600;
      if (!video.muted) video.volume = Math.max(0, startVolume * (1 - t));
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

  function startVideo(allowMutedFallback) {
    if (introDone) return;
    const attempt = video.play();
    if (attempt) attempt.then(() => {
      if (video.muted) {
        play.textContent = "Unmute intro";
        play.hidden = false;
      } else {
        play.hidden = true;
      }
    }).catch((err) => {
      if (introDone) return;
      if (err.name === "NotAllowedError") {
        // Browsers block autoplay with sound; fall back to muted autoplay so the video always starts first
        if (allowMutedFallback && !video.muted) {
          video.muted = true;
          startVideo(false);
          return;
        }
        play.textContent = "Play intro";
        play.hidden = false;
      }
    });
  }

  function loadIntro() {
    gate.classList.add("is-intro");
    doc.body.classList.add("is-gate-intro");
    intro.hidden = false;
    video.src = INTROS[source];
    startVideo(true);
  }

  video.addEventListener("error", () => {
    if (introDone) return;
    source += 1;
    if (source < INTROS.length) loadIntro();
    else showLogin();
  });
  video.addEventListener("playing", () => {
    intro.classList.add("is-live");
    if (!video.muted) play.hidden = true;
    win.cancelAnimationFrame(frame);
    fadeLoop();
  });
  video.addEventListener("ended", showLogin);
  play.addEventListener("click", () => {
    if (video.muted) {
      video.muted = false;
      video.volume = 1;
      play.hidden = true;
      if (video.paused) startVideo(false);
    } else {
      startVideo(false);
    }
  });
  $("gate-skip").addEventListener("click", showLogin);
  doc.addEventListener("keydown", (e) => { if (e.key === "Escape" && !introDone) showLogin(); });

  /* ---------- Login / register ---------- */
  const PROFILES = "synthopsis_profiles_v1";
  let profiles = {};
  try { profiles = JSON.parse(win.localStorage.getItem(PROFILES) || "{}") || {}; } catch (e) { profiles = {}; }
  const profile = (name) => profiles["id:" + name.toLowerCase()];

  function say(text, inputId) {
    $("gate-error").textContent = text || "";
    ["gate-full-name", "gate-id", "gate-password", "gate-password-confirm", "gate-email", "gate-terms"].forEach((id) => {
      $(id).setAttribute("aria-invalid", String(id === inputId));
    });
    if (inputId) $(inputId).focus();
  }

  // Email and terms are asked from new IDs, and once from IDs made before they existed.
  // Confirm password is asked when registering or when setting a password on a legacy ID.
  function fields() {
    const saved = find($("gate-id").value.trim());
    const needsProfile = mode === "register" || Boolean(saved && !profile(saved));
    const needsConfirm = mode === "register" || (mode === "enter" && passwordSetup);
    $("gate-email-field").hidden = !needsProfile;
    $("gate-terms-row").hidden = !needsProfile;
    $("gate-password-confirm-field").hidden = !needsConfirm;
    $("gate-password").setAttribute("autocomplete", needsConfirm ? "new-password" : "current-password");
    $("gate-password-message").textContent = needsConfirm
      ? `At least ${MIN_PASSWORD_LEN} characters.`
      : "";
    const known = mode === "enter" && saved && profile(saved);
    $("gate-updates-row").hidden = $("gate-updates-note").hidden = !(needsProfile || known);
    $("gate-updates").checked = Boolean(known && profile(saved).updates);
  }

  function clearLoginForm() {
    $("gate-full-name").value = "";
    $("gate-id").value = "";
    $("gate-password").value = "";
    $("gate-password-confirm").value = "";
    $("gate-email").value = "";
    $("gate-terms").checked = false;
    $("gate-updates").checked = false;
    passwordSetup = false;
    say("");
    fields();
  }

  function render() {
    const registering = mode === "register";
    passwordSetup = false;
    [["gate-tab-enter", !registering], ["gate-tab-register", registering]].forEach(([id, on]) => {
      $(id).classList.toggle("is-active", on);
      $(id).setAttribute("aria-pressed", String(on));
    });
    $("gate-submit").textContent = registering ? "Register and enter" : "Enter workspace";
    $("gate-full-name-message").textContent = "Shown as your greeting before entering the workspace.";
    $("gate-message").textContent = "3–24 characters: letters, numbers, dot, dash or underscore.";
    $("gate-password").value = "";
    $("gate-password-confirm").value = "";
    $("gate-password").type = "password";
    $("gate-password-toggle").textContent = "Show";
    $("gate-password-toggle").setAttribute("aria-label", "Show password");
    $("gate-password-toggle").setAttribute("aria-pressed", "false");
    say("");
    fields();

    // Never expose one-click login chips: every member (including existing) must enter their ID and password.
    const list = $("gate-saved");
    list.textContent = "";
    list.hidden = true;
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

  function enter(name, displayName) {
    current = name;
    currentDisplayName = displayName || name;
    if (win.speechSynthesis) win.speechSynthesis.cancel();
    if (calm()) { openWorkspace(name); return reveal(); }
    cinematicEntry(name, currentDisplayName);
  }

  // Drafting-paper shutters close over the login page, greet the user, then part
  function cinematicEntry(name, displayName) {
    app.gate.cinematic = true;
    const curtain = doc.createElement("div");
    curtain.className = "curtain";
    curtain.innerHTML = '<div class="curtain__leaf curtain__leaf--top"></div><div class="curtain__leaf curtain__leaf--bottom"></div>' +
      '<div class="curtain__seam" aria-hidden="true"></div><div class="curtain__badge" role="status">' +
      '<img src="assets/logos/syn-logo.png" alt="" width="180" height="72"><p class="curtain__label">Welcome,</p>' +
      '<p class="curtain__name"></p><p class="curtain__id"><sub></sub></p><div class="curtain__rail" aria-hidden="true"><i></i></div></div>';
    curtain.querySelector(".curtain__name").textContent = displayName || name;
    curtain.querySelector(".curtain__id sub").textContent = name;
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

  function performLogout(withFade) {
    try {
      win.sessionStorage.setItem(SKIP_ONCE, "1");
      win.sessionStorage.setItem(FRESH_LOGIN, "1");
    } catch (e) { /* intro will replay */ }
    if (!withFade || calm()) {
      win.location.reload();
      return;
    }
    const veil = doc.createElement("div");
    veil.className = "logout-fade";
    veil.setAttribute("aria-hidden", "true");
    doc.body.appendChild(veil);
    void veil.offsetWidth;
    veil.classList.add("is-visible");
    win.setTimeout(() => win.location.reload(), 580);
  }

  function wireLogoutConfirmation() {
    const modal = $("logout-dialog");
    const openDialog = () => {
      if (modal && typeof modal.showModal === "function") modal.showModal();
      else if (win.confirm("Do you want to really log out?")) performLogout(true);
    };

    if (modal && modal.dataset.wired !== "1") {
      modal.dataset.wired = "1";
      const cancel = $("logout-cancel");
      const closeBtn = $("logout-close");
      const confirm = $("logout-confirm");
      if (cancel) cancel.addEventListener("click", () => modal.close());
      if (closeBtn) closeBtn.addEventListener("click", () => modal.close());
      modal.addEventListener("click", (evt) => {
        if (evt.target === modal) modal.close();
      });
      if (confirm) confirm.addEventListener("click", () => {
        confirm.disabled = true;
        modal.close();
        if (app.modules.menuController) app.modules.menuController.close();
        performLogout(true);
      });
    }

    const mobileBtn = $("mobile-logout-btn");
    if (mobileBtn && mobileBtn.dataset.wired !== "1") {
      mobileBtn.dataset.wired = "1";
      mobileBtn.addEventListener("click", openDialog);
    }

    doc.querySelectorAll("[data-sign-out]").forEach((btn) => {
      if (btn.dataset.wired === "1") return;
      btn.dataset.wired = "1";
      btn.addEventListener("click", openDialog);
    });
  }

  function openWorkspace(name) {
    releaseIntroLock();
    gate.hidden = true;
    behind.forEach((el) => { el.inert = false; });
    const operatorName = currentDisplayName || name;
    doc.querySelectorAll("[data-operator-name]").forEach((el) => {
      el.textContent = operatorName;
    });
    doc.querySelectorAll("[data-operator-id]").forEach((el) => {
      el.textContent = "ID: " + name;
    });
    doc.querySelectorAll("[data-sign-out]").forEach((btn) => {
      btn.textContent = "Sign out " + name;
    });
    wireLogoutConfirmation();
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

  $("gate-password-toggle").addEventListener("click", () => {
    const input = $("gate-password");
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    $("gate-password-toggle").textContent = show ? "Hide" : "Show";
    $("gate-password-toggle").setAttribute("aria-label", show ? "Hide password" : "Show password");
    $("gate-password-toggle").setAttribute("aria-pressed", String(show));
  });

  $("gate-id").addEventListener("input", () => {
    passwordSetup = false;
    $("gate-submit").textContent = mode === "register" ? "Register and enter" : "Enter workspace";
    fields();
  });
  $("gate-tab-enter").addEventListener("click", () => { mode = "enter"; render(); });
  $("gate-tab-register").addEventListener("click", () => { mode = "register"; render(); });

  // Shared API helpers used across auth-gate, contact form, workbench store, and guide chat.
  // Resolves to null when there is no backend (static hosting or unreachable server).
  app.apiBase = () => String(win.BRIEFREADY_API_URL || "").replace(/\/$/, "");
  app.apiGet = async (path, options) => {
    try {
      const res = await win.fetch(app.apiBase() + path, options);
      if ([404, 405, 501].includes(res.status)) return null;
      const data = await res.json();
      return res.ok ? data : { ok: false, error: data.detail || `HTTP ${res.status}`, status: res.status };
    } catch (e) { return null; }
  };
  app.post = async (path, body) => {
    try {
      const res = await win.fetch(app.apiBase() + path, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
      });
      if ([404, 405, 501].includes(res.status)) return null;
      const data = await res.json();
      return res.ok ? data : { ok: false, error: data.detail || `HTTP ${res.status}`, status: res.status };
    } catch (e) { return null; }
  };

  function promptPasswordSetup() {
    passwordSetup = true;
    fields();
    $("gate-submit").textContent = "Set password and enter";
    return say("This existing ID needs a password. Enter and confirm a new password (6+ characters) to continue.", "gate-password");
  }

  $("gate-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const displayName = $("gate-full-name").value.trim().replace(/\s+/g, " ");
    if (!displayName) return say("Enter your name before you continue.", "gate-full-name");
    const name = $("gate-id").value.trim();
    if (!/^[A-Za-z0-9._-]{3,24}$/.test(name)) return say("Use 3–24 letters, numbers, dots, dashes or underscores.", "gate-id");
    const password = $("gate-password").value;
    const confirm = $("gate-password-confirm").value;
    const saved = find(name);
    const taken = "That name ID is taken. Choose Enter workspace to use it.";
    const unknown = "That name ID isn’t registered. Choose New register to create it.";
    const wrongCreds = "Incorrect name ID or password.";
    const weakPassword = `Use a password of at least ${MIN_PASSWORD_LEN} characters.`;

    if (mode === "register" && saved) return say(taken, "gate-id");
    if (mode === "enter" && !passwordSetup && !password) return say("Enter your password to access the workspace.", "gate-password");

    const needsConfirm = mode === "register" || (mode === "enter" && passwordSetup);
    if (needsConfirm) {
      if (password.length < MIN_PASSWORD_LEN) return say(weakPassword, "gate-password");
      if (password !== confirm) return say("Passwords do not match.", "gate-password-confirm");
    }

    let data = saved && profile(saved);
    const needsProfile = !$("gate-email-field").hidden;
    const email = needsProfile ? $("gate-email").value.trim() : (data && data.email) || "";
    if (needsProfile && (!email || !$("gate-email").checkValidity())) return say("Enter a valid email address, like name@example.com.", "gate-email");
    if (needsProfile && !$("gate-terms").checked) return say("Tick the box to agree to the terms before you continue.", "gate-terms");
    const updates = $("gate-updates-row").hidden ? null : $("gate-updates").checked;

    $("gate-submit").disabled = true;
    const res = await app.post("/api/account", {
      name,
      display_name: displayName,
      mode,
      password,
      setup_password: mode === "enter" && passwordSetup,
      email,
      agreed: needsProfile || Boolean(data),
      updates
    });
    $("gate-submit").disabled = false;

    if (res && !res.ok) {
      if (res.error === "password_setup") return promptPasswordSetup();
      if (res.error === "password_weak") return say(weakPassword, "gate-password");
      if (res.error === "invalid_credentials") {
        $("gate-password").value = "";
        return say(wrongCreds, "gate-password");
      }
      if (res.error === "unknown" && saved && mode === "register") {
        delete profiles["id:" + saved.toLowerCase()];
        fields();
        return say("Add your email and accept the terms to continue.", "gate-email");
      }
      const text = { taken, unknown, consent: "Check your email address and accept the terms." }[res.error];
      return say(text || String(res.error), "gate-id");
    }

    // Offline / static fallback verification using salted hash in localStorage
    if (!res) {
      if (mode === "enter") {
        if (!saved) return say(unknown, "gate-id");
        if (!data || !data.passwordHash) {
          if (!passwordSetup) return promptPasswordSetup();
        } else {
          const ok = await verifyLocalPassword(password, data.passwordHash);
          if (!ok) {
            $("gate-password").value = "";
            return say(wrongCreds, "gate-password");
          }
        }
      }
    }

    const id = saved || (res && res.name) || name;
    const greetingName = displayName || (res && res.display_name) || (data && data.displayName) || id;
    data = Object.assign({ email, agreedAt: new Date().toISOString() }, data);
    data.displayName = greetingName;
    data.updates = res ? res.updates : updates === null ? Boolean(data.updates) : updates;
    if (!res && needsConfirm) {
      data.passwordHash = await hashLocalPassword(password);
    } else if (res) {
      // Server owns password verification; never keep password hashes in localStorage when online
      delete data.passwordHash;
    }
    if (!saved) register(id);
    saveProfile(id, data);
    $("gate-password").value = "";
    $("gate-password-confirm").value = "";
    enter(id, greetingName);
  });

  let freshLogin = false;
  try {
    skip = win.sessionStorage.getItem(SKIP_ONCE) === "1";
    freshLogin = win.sessionStorage.getItem(FRESH_LOGIN) === "1";
    win.sessionStorage.removeItem(SKIP_ONCE);
    win.sessionStorage.removeItem(FRESH_LOGIN);
  } catch (e) { /* play the intro */ }
  if (skip) showLogin();   // signed out: straight to the login page
  else loadIntro();
})(window, document);
