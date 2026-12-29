/* 27-changes.js — approved copy, change detection, PDF print, delete my data */
(function (win) {
  "use strict";
  const app = win.Synthopsis;
  const WORK = "synthopsis_briefready_state_v1", APPROVED = "synthopsis_briefready_approved_v1";
  const LABEL = "Draft, human review required";
  const SINGLE = ["page_count", "budget", "deadline", "hosting"];
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9₹$]+/g, " ").trim();
  const name = (i) => norm(i.requirement.replace(/^Excluded:\s*/i, ""));
  const kind = (i) => i.field + (/^Named pages/.test(i.requirement) ? ":named" : "");
  const agreed = (i) => (i.decision && i.decision.state === "agreed" && i.decision.value) || i.requirement;
  function signature(field, s) {
    if (field === "page_count" || field === "budget") {
      const n = String(s).replace(/,/g, "").match(/\d+/g);
      if (n && !/^Named/.test(s)) return n.join(" ");
    }
    return norm(s).replace(/\b(timing|budget|is|by|before|on)\b/g, "").replace(/\s+/g, " ").trim();
  }
  // The client's whole sentence around a verified quote, copied verbatim
  function sentence(eng, text, item) {
    const hit = item.evidence && eng.locateQuote(text, item.evidence.text);
    if (!hit) return "(no client quote)";
    const before = text.slice(0, hit.start).split(/[.!?](?=\s)|\n/).pop();
    const after = text.slice(hit.end).match(/^[\s\S]*?([.!?](?=\s|$)|\n|$)/)[0];
    return (before + text.slice(hit.start, hit.end) + after).trim();
  }
  // Reads the approved copy only; always rule-based, so no AI key is needed
  function compare(eng, approved, later) {
    const found = eng.review(later, eng.analyse(later, "").items, []).items.filter((i) => i.status !== "missing");
    const out = [];
    found.forEach((n) => {
      const olds = approved.items.filter((o) => kind(o) === kind(n));
      const same = olds.filter((o) => name(o) === name(n));
      let type = "New", old = null;
      if (same.length && same.every((o) => Boolean(o.excluded) !== Boolean(n.excluded))) { type = "Conflicting"; old = same[0]; }
      else if (SINGLE.includes(n.field) && olds.length) {
        if (olds.some((o) => Boolean(o.excluded) === Boolean(n.excluded) && signature(n.field, agreed(o)) === signature(n.field, n.requirement))) return;
        type = "Changed"; old = olds[0];
      } else if (same.length) return;
      out.push({
        type, field: n.field,
        oldValue: old ? agreed(old) : "", newValue: n.requirement,
        oldQuote: old ? sentence(eng, approved.text, old) : "Not in the approved copy",
        newQuote: sentence(eng, later, n)
      });
    });
    return out;
  }

  function copies(storage, user) {
    try { const v = JSON.parse(storage.getItem(APPROVED + "::" + user)); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  // Appends a copy. Earlier copies are never edited or replaced.
  function approve(storage, user, state, date) {
    const list = copies(storage, user);
    list.push({ approvedAt: date, title: state.title, text: state.originalText,
      items: JSON.parse(JSON.stringify(state.analysis.items.filter((i) => i.status !== "missing"))) });
    storage.setItem(APPROVED + "::" + user, JSON.stringify(list));
  }
  function erase(storage, user) {
    const read = (k, d) => { try { return JSON.parse(storage.getItem(k)) || d; } catch (e) { return d; } };
    const users = read("synthopsis_users_v1", []);
    const profiles = read("synthopsis_profiles_v1", {});
    const first = String(users[0] || "").toLowerCase() === user;
    delete profiles["id:" + user];
    storage.setItem("synthopsis_profiles_v1", JSON.stringify(profiles));
    storage.setItem("synthopsis_users_v1", JSON.stringify(users.filter((u) => u.toLowerCase() !== user)));
    [WORK, APPROVED, "synthopsis_tour_v1"].forEach((k) => storage.removeItem(k + "::" + user));
    if (first) storage.removeItem(WORK); // pre-login draft that the first ID inherited
  }
  const escape = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  function printHtml(markdown) {
    return `<p><strong>${LABEL}</strong></p>` + markdown.split("\n").filter((l) => l.trim() && !/^```/.test(l) && !/^[\s|:-]+$/.test(l)).map((l) => {
      const h = l.match(/^(#{1,3})\s+(.*)/);
      const t = escape((h ? h[2] : l).replace(/\*\*|`/g, "").replace(/^>\s*/, "").replace(/^\||\|$/g, "").replace(/\|/g, " · "));
      return h ? `<h${h[1].length}>${t}</h${h[1].length}>` : `<p>${t}</p>`;
    }).join("");
  }

  app.modules.changes = { compare, approve, copies, erase, printHtml };

  const doc = win.document;
  if (!doc) return;
  const $ = (id) => doc.getElementById(id);
  const store = app.modules.workbenchStore, eng = app.modules.workbenchEngine;
  if (!store || !$("change-approve")) return;
  const user = () => (app.gate ? app.gate.userKey() : "");
  const local = () => win.localStorage;
  const el = (tag, cls, text) => { const n = doc.createElement(tag); n.className = cls; n.textContent = text || ""; return n; };
  const latest = () => { try { return copies(local(), user()).pop(); } catch (e) { return null; } };

  function refresh() {
    const copy = latest();
    $("change-approve").disabled = !store.state.analysis;
    $("change-compare").disabled = !copy;
    $("change-status").textContent = copy
      ? `Comparing with "${copy.title}", approved ${new Date(copy.approvedAt).toLocaleString()} (locked).`
      : "No approved copy yet. Analyse a request, review it, then mark it as approved.";
  }
  $("change-approve").addEventListener("click", () => {
    if (!store.state.analysis) return;
    try {
      approve(local(), user(), store.state, new Date().toISOString());
      $("change-results").textContent = "";
      store.toast("Approved copy saved in this browser.");
    } catch (e) { store.toast("Could not save: browser storage is unavailable."); }
    refresh();
  });
  $("change-compare").addEventListener("click", () => {
    const box = $("change-results"), text = $("change-text").value.trim(), copy = latest();
    box.textContent = "";
    if (!copy) return;
    if (!text) { box.textContent = "Paste the later client message first."; return; }
    const found = compare(eng, copy, text);
    if (!found.length) box.textContent = "No change detected. The rules match known English phrases only, so read the message yourself too.";
    found.forEach((f) => {
      const card = el("article", "change-card");
      card.appendChild(el("h4", "type-mono", `${f.type}: ${eng.FIELD_LABELS[f.field] || f.field}`));
      [["Approved", f.oldValue, f.oldQuote], ["Later message", f.newValue, f.newQuote]].forEach(([head, value, quote]) => {
        const col = el("div", "");
        col.append(el("strong", "", head), el("p", "type-body-sm", value), el("blockquote", "type-body-sm", quote));
        card.appendChild(col);
      });
      box.appendChild(card);
    });
  });

  $("report-pdf-btn").addEventListener("click", () => {
    const s = store.state;
    if (!s.analysis) return store.toast("Analyse a request first.");
    const sheet = $("print-sheet") || doc.body.appendChild(el("div", ""));
    sheet.id = "print-sheet";
    sheet.innerHTML = printHtml(eng.buildBrief(s.title, s.originalText, s.analysis,
      { date: s.analysisDate, version: `v1.${s.draftVersion}-draft` }).markdown);
    doc.body.classList.add("is-printing-report");
    win.print();
  });
  win.addEventListener("afterprint", () => doc.body.classList.remove("is-printing-report"));

  const ask = (open) => { $("data-confirm").hidden = !open; };
  $("data-delete").addEventListener("click", () => ask(true));
  $("data-cancel").addEventListener("click", () => ask(false));
  $("data-yes").addEventListener("click", () => {
    try { erase(local(), user()); win.location.reload(); }
    catch (e) { store.toast("Could not delete: browser storage is unavailable."); }
  });

  store.subscribe(refresh);
  if (app.gate) app.gate.ready.then(() => win.setTimeout(refresh, 0));
  refresh();
})(window);
