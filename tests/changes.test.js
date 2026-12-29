const { test } = require("node:test");
const assert = require("node:assert");
global.window = { Synthopsis: { modules: {} } };
require("../frontend/js/21-workbench-engine.js");
require("../frontend/js/27-changes.js");
const { workbenchEngine: eng, changes } = window.Synthopsis.modules;

const text = "Build a 4-page website. Budget is ₹45,000. No online payments.";
const approved = { text, items: eng.analyse(text).items.filter((i) => i.status !== "missing") };
const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

test("labels New, Changed and Conflicting without touching the approved copy", () => {
  const before = JSON.stringify(approved);
  const found = changes.compare(eng, approved, "Make it 6 pages. Please add online payments and a blog.");
  const types = found.map((f) => f.type);
  for (const t of ["New", "Changed", "Conflicting"]) assert.ok(types.includes(t), t);
  assert.ok(found.find((f) => f.type === "Changed").oldQuote.includes("4-page"));
  assert.strictEqual(JSON.stringify(approved), before);
});
test("same message gives no finding", () => assert.deepStrictEqual(changes.compare(eng, approved, text), []));
test("approving appends, delete clears only this ID", () => {
  const s = store(), state = { title: "t", originalText: text, analysis: eng.analyse(text) };
  changes.approve(s, "a", state, "2026-01-01");
  changes.approve(s, "a", state, "2026-01-02");
  changes.approve(s, "b", state, "2026-01-03");
  assert.strictEqual(changes.copies(s, "a").length, 2);
  changes.erase(s, "a");
  assert.strictEqual(changes.copies(s, "a").length, 0);
  assert.strictEqual(changes.copies(s, "b").length, 1);
});
test("print layout keeps the label and escapes text", () => {
  const html = changes.printHtml("# T\n<img>");
  assert.ok(html.includes("Draft, human review required") && !html.includes("<img>"));
});
