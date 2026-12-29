"use strict";

const $ = (id) => document.getElementById(id);
const STORE = "briefready.v1";
const API = (window.API_BASE || "").replace(/\/$/, "");
let state = null; // { text, analysis, title, brief, clientMessage }
let version = 0; // ignores replies that arrive after a newer change

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function say(message) { $("msg").textContent = message || ""; }

function save() {
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { /* storage is optional */ }
}

async function api(path, body) {
  let response;
  try {
    response = await fetch(API + path, body && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (e) {
    throw new Error("Cannot reach the server. Is it still running?");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error((data && data.detail) || "Server error " + response.status);
  return data;
}

function payload(extra) {
  const a = state.analysis;
  return Object.assign({
    text: state.text,
    items: a.items,
    ai_issues: a.issues.filter((i) => i.type === "duplicate" || i.type === "unsupported" || i.source === "ai"),
  }, extra);
}

async function run(button, task) {
  button.disabled = true;
  say("");
  try { await task(); } catch (e) { say(e.message); } finally { button.disabled = false; }
}

// cards = false leaves the requirement cards untouched, so a tap on a card button
// is not lost when leaving a text box triggers this refresh.
async function review(cards = true) {
  const mine = ++version;
  save();
  if (cards) render();
  try {
    const result = await api("/api/review", payload());
    if (mine !== version) return;
    // Keep what the user is typing; take statuses and derived data from the server.
    const typed = new Map(state.analysis.items.map((i) => [i.id, i.decision]));
    let changed = cards;
    result.items.forEach((i) => {
      const local = typed.get(i.id);
      if (!local || local.state !== i.decision.state) changed = true;
      if (local) { i.decision.value = local.value; i.decision.acceptance_check = local.acceptance_check; }
    });
    result.engine = state.analysis.engine;
    state.analysis = result;
    save();
    render(changed);
    if ($("brief").value) say("Decisions changed. Press \"Create / refresh brief\" to update the brief.");
  } catch (e) { say(e.message); }
}

// Offsets from the server count Unicode characters, so split with Array.from (emoji safe).
function renderOriginal() {
  const chars = Array.from(state.text);
  const box = $("original");
  box.textContent = "";
  const spans = state.analysis.items
    .filter((i) => i.evidence && i.decision.state !== "removed")
    .map((i) => ({ start: i.evidence.start, end: i.evidence.end, status: i.status }))
    .sort((a, b) => a.start - b.start || b.end - a.end);
  let at = 0;
  for (const s of spans) {
    if (s.start < at) continue;
    box.append(chars.slice(at, s.start).join(""));
    box.append(el("mark", chars.slice(s.start, s.end).join(""), s.status));
    at = s.end;
  }
  box.append(chars.slice(at).join(""));
}

function field(item, key, placeholder) {
  const input = el("input");
  input.value = item.decision[key];
  input.placeholder = placeholder;
  input.setAttribute("aria-label", placeholder);
  input.dataset.key = key;
  input.maxLength = 1000;
  input.addEventListener("input", () => {
    // Look the item up again: a server reply may have replaced the object.
    const current = state.analysis.items.find((i) => i.id === item.id) || item;
    current.decision[key] = input.value;
    save();
  });
  input.addEventListener("change", () => review(false));
  return input;
}

function setDecision(id, next) {
  const item = state.analysis.items.find((i) => i.id === id);
  if (!item) return;
  if (next === "agreed" && item.status !== "confirmed" && !item.decision.value.trim()) {
    say("Write what was decided for \"" + item.requirement + "\" before agreeing.");
    return;
  }
  say("");
  item.decision.state = next;
  review();
}

function renderItems() {
  const box = $("items");
  // Remember which text box has the cursor so a refresh does not steal it.
  const active = box.contains(document.activeElement) && document.activeElement.dataset.key
    ? { id: document.activeElement.closest(".item").dataset.id, key: document.activeElement.dataset.key,
        at: document.activeElement.selectionStart } : null;
  box.textContent = "";
  for (const item of state.analysis.items) {
    const removed = item.decision.state === "removed";
    const card = el("div", undefined, "item " + item.status + (removed ? " removed" : ""));
    card.dataset.id = item.id;
    card.append(el("b", item.status.toUpperCase()), " " + item.requirement);
    card.append(el("div", item.evidence ? "Source: \"" + item.evidence.text + "\"" : "Source: not provided"));
    card.append(el("div", item.explanation + (item.source === "ai" ? " (AI suggested)" : "")));
    card.append(el("div", "Your decision: " + item.decision.state));
    if (!removed) {
      card.append(field(item, "value", item.status === "confirmed" ? "Edit wording (optional)" : "What was decided?"));
      card.append(field(item, "acceptance_check", "Acceptance check (how will you test it?)"));
    }
    const choices = removed ? [["Restore", "pending"]]
      : [["Agree", "agreed"], ["Defer", "deferred"], ["Remove", "removed"], ["Reset", "pending"]];
    for (const [label, next] of choices) {
      const button = el("button", label);
      button.addEventListener("click", () => setDecision(item.id, next));
      card.append(button);
    }
    box.append(card);
  }
  if (active) {
    const input = box.querySelector('[data-id="' + CSS.escape(active.id) + '"] [data-key="' + active.key + '"]');
    if (input) { input.focus(); input.setSelectionRange(active.at, active.at); }
  }
}

function render(cards = true) {
  if (!state || !state.analysis) { $("results").hidden = true; return; }
  const a = state.analysis;
  $("results").hidden = false;
  $("mode").textContent = a.engine === "ai+rules" ? "Analysis: AI + rule checks" : "Analysis: rule checks only";

  const r = a.readiness;
  const readiness = $("readiness");
  readiness.textContent = "";
  readiness.append(el("p", r.agreed + " of " + r.total + " areas agreed, " + r.stated + " stated, " + r.open + " open (" + r.critical_open + " critical)."));
  readiness.append(el("p", r.dimensions.map((d) => d.label + ": " + d.state + (d.critical && d.state === "open" ? " (critical)" : "")).join(" | ")));

  if (cards) {
    renderOriginal();
    renderItems();
  }

  const issues = $("issues");
  issues.textContent = "";
  if (!a.issues.length) issues.append(el("p", "None detected."));
  for (const i of a.issues) {
    const quotes = i.quotes.length ? " [" + i.quotes.join(" / ") + "]" : "";
    issues.append(el("p", i.type.toUpperCase() + ": " + i.message + quotes));
  }

  const list = $("questions");
  list.textContent = "";
  for (const q of a.questions) {
    const li = el("li", q.question);
    li.append(el("div", q.reason + " Score " + q.score + "."));
    list.append(li);
  }

  const table = $("trace");
  table.textContent = "";
  const rows = [["Source phrase", "Requirement", "Decision", "Acceptance check"]].concat(
    a.traceability.map((t) => [t.source_phrase, t.requirement, t.decision, t.acceptance_check]));
  rows.forEach((cells, n) => {
    const tr = el("tr");
    cells.forEach((c) => tr.append(el(n ? "td" : "th", c)));
    table.append(tr);
  });
}

$("analyze").addEventListener("click", () => run($("analyze"), async () => {
  const text = $("text").value;
  if (!text.trim()) throw new Error("Paste a client request first.");
  if (state && state.analysis && state.analysis.items.some((i) => i.decision.state !== "pending")
      && !confirm("Analyzing again discards your current decisions. Continue?")) return;
  const mine = ++version;
  $("mode").textContent = "Analyzing...";
  try {
    const analysis = await api("/api/analyze", { text, use_ai: $("useAi").checked });
    if (mine !== version) return;
    state = { text, analysis, title: $("title").value, brief: "", clientMessage: "" };
    $("brief").value = "";
    $("answer").textContent = "";
    save();
    render();
    say(analysis.notice);
  } finally {
    if ($("mode").textContent === "Analyzing...") $("mode").textContent = "";
  }
}));

$("clear").addEventListener("click", () => {
  if (state && !confirm("Delete this request and all decisions from this browser?")) return;
  version++;
  state = null;
  try { localStorage.removeItem(STORE); } catch (e) { /* ignore */ }
  for (const id of ["text", "brief", "title", "ask"]) $(id).value = "";
  $("answer").textContent = $("mode").textContent = "";
  say("");
  render();
});

async function ask() {
  const question = $("ask").value.trim();
  if (!question || !state) return;
  await run($("askBtn"), async () => {
    $("answer").textContent = "Thinking...";
    try {
      const reply = await api("/api/copilot", payload({ question, use_ai: $("useAi").checked }));
      const quotes = reply.quotes.length ? "\n\nEvidence: " + reply.quotes.map((q) => "\"" + q + "\"").join(", ") : "";
      $("answer").textContent = (reply.notice ? reply.notice + "\n\n" : "") + reply.answer + quotes;
    } catch (e) { $("answer").textContent = ""; throw e; }
  });
}
$("askBtn").addEventListener("click", ask);
$("ask").addEventListener("keydown", (e) => { if (e.key === "Enter") ask(); });

async function makeBrief() {
  const result = await api("/api/brief", payload({ title: $("title").value || "Project scope draft" }));
  state.brief = $("brief").value = result.markdown;
  state.clientMessage = result.client_message;
  state.title = $("title").value;
  save();
}
$("makeBrief").addEventListener("click", () => run($("makeBrief"), makeBrief));
$("brief").addEventListener("input", () => { if (state) { state.brief = $("brief").value; save(); } });

// navigator.clipboard only works on https or localhost, so phones on a LAN need the fallback.
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch (e) {
    const box = el("textarea");
    box.value = text;
    document.body.append(box);
    box.select();
    const ok = document.execCommand("copy");
    box.remove();
    if (!ok) throw new Error("Copy failed. Select the text and copy it by hand.");
  }
  say("Copied.");
}

$("copyBrief").addEventListener("click", () => run($("copyBrief"), async () => {
  if (!$("brief").value) await makeBrief();
  await copy($("brief").value);
}));
$("copyQuestions").addEventListener("click", () => run($("copyQuestions"), async () => {
  const result = await api("/api/brief", payload({}));
  await copy(result.client_message);
}));
$("download").addEventListener("click", () => run($("download"), async () => {
  if (!$("brief").value) await makeBrief();
  const url = URL.createObjectURL(new Blob([$("brief").value], { type: "text/markdown" }));
  const link = el("a");
  link.href = url;
  link.download = "scope-brief.md";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}));
if (navigator.share) {
  $("share").hidden = false;
  $("share").addEventListener("click", async () => {
    if (!$("brief").value) { say("Create the brief first."); return; }
    try { await navigator.share({ title: "Scope draft", text: $("brief").value }); } catch (e) { /* cancelled */ }
  });
}

async function start() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (saved && saved.text && saved.analysis && Array.isArray(saved.analysis.items)) {
      state = saved;
      $("text").value = state.text;
      $("title").value = state.title || "";
      $("brief").value = state.brief || "";
      render();
    }
  } catch (e) { state = null; }
  try {
    const health = await api("/api/health");
    $("aiRow").hidden = !health.ai_enabled;
    $("useAi").checked = health.ai_enabled;
    $("aiHost").textContent = health.ai_host;
  } catch (e) { say(e.message); }
}
start();
