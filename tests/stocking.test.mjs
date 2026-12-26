// Hand-verified examples for the estimate, the toy capacity and the treat layout.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { countChars, approxTokens, measure, fallenOut, treatSpots, INSIDE, SPILL_SPOTS, FULL_TREATS, CAPACITY_TOKENS, CHARS_PER_TOKEN } from "../stocking.js";

test("characters are code points, not UTF-16 units", () => {
  assert.equal(countChars(""), 0);
  assert.equal(countChars("abc def\n"), 8);
  assert.equal(countChars("\u{1F381}\u{1F381}"), 2);
  assert.equal(countChars("\u0928\u092E"), 2);
});

test("approximate tokens are characters divided by 4, rounded up", () => {
  assert.equal(CHARS_PER_TOKEN, 4);
  for (const [chars, tokens] of [[0, 0], [1, 1], [4, 1], [5, 2], [2000, 500], [2001, 501], [2345, 587]]) assert.equal(approxTokens(chars), tokens);
});

test("worked examples: empty, filling, exactly full, overflowing", () => {
  assert.deepEqual(measure(""), { chars: 0, tokens: 0, over: 0, percent: 0, treats: 0, spill: 0, state: "empty" });
  assert.deepEqual(measure("a".repeat(1000)), { chars: 1000, tokens: 250, over: 0, percent: 50, treats: 25, spill: 0, state: "filling" });
  assert.deepEqual(measure("a".repeat(2000)), { chars: 2000, tokens: 500, over: 0, percent: 100, treats: 50, spill: 0, state: "full" });
  assert.deepEqual(measure("a".repeat(2345)), { chars: 2345, tokens: 587, over: 87, percent: 117, treats: 50, spill: 9, state: "over" });
});

test("a huge paste caps the treats and the spill", () => {
  const m = measure("a".repeat(400000));
  assert.equal(m.tokens, 100000);
  assert.equal(m.treats, FULL_TREATS);
  assert.equal(m.spill, SPILL_SPOTS.length);
});

test("the oldest text is what falls out", () => {
  assert.equal(fallenOut("a".repeat(2000)), "");
  assert.equal(fallenOut("OLD" + "a".repeat(2000)), "OLD");
  assert.equal(fallenOut("first\n\nline " + "b".repeat(1999)), "first line");
  assert.equal(fallenOut("x".repeat(5000)), `\u2026${"x".repeat(90)}`);
});

test("the fallen sample moves on as more text is added", () => {
  const words = Array.from({ length: 600 }, (_, i) => `w${i}`).join(" ");
  const before = fallenOut(words);
  const after = fallenOut(`${words} ${"more ".repeat(60)}`);
  assert.notEqual(after, before);
  assert.match(before, /^\u2026w\d+ /);
  const last = (s) => Number(s.match(/w(\d+)/g).at(-1).slice(1));
  assert.ok(last(after) > last(before), "later words have now dropped out");
  assert.equal(fallenOut("\u{1F381}".repeat(2100)), `\u2026${"\u{1F381}".repeat(90)}`);
});

test("the toy stocking has a spot for every treat, filled from the toe up", () => {
  const spots = treatSpots();
  assert.equal(CAPACITY_TOKENS, 500);
  assert.ok(spots.length >= FULL_TREATS && spots.length <= FULL_TREATS + 2, `${spots.length} spots`);
  for (let i = 1; i < spots.length; i++) assert.ok(spots[i][1] <= spots[i - 1][1]);
  const xs = INSIDE.map((p) => p[0]);
  for (const [x] of spots) assert.ok(x > Math.min(...xs) && x < Math.max(...xs));
  for (const [i, a] of spots.entries()) for (const b of spots.slice(i + 1)) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) >= 22.9, "treats do not collide");
});

test("copy labels the count approximate and names no model, limit or price", () => {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  const html = read("index.html");
  assert.match(html, /class="count-unit">tokens, approximately</);
  for (const f of ["index.html", "app.js", "README.md", "og/og.svg"]) {
    const t = read(f);
    assert.doesNotMatch(t, /\b(gpt|chatgpt|claude|gemini|llama|mistral|copilot|openai|anthropic|sonnet|opus|grok|deepseek|qwen)\b|\bgpt-?\d/i, f);
    assert.doesNotMatch(t, /(context window|token limit) (of|is) (about )?\d|\d[\d,.]*\s?(k|m|million|thousand)[- ]?tokens?\b|\d[\d,.]*[- ]tokens? (context|window|limit)|\$\s?\d|\bpric(e|es|ing)\b|per (million|thousand) tokens/i, f);
  }
});

test("the visible page text quotes no large token figures", () => {
  const limit = /\d{1,3}(,\d{3})+|\b\d{4,}\b|\b\d+(\.\d+)?\s?([km]\b|thousand|million)/i;
  const visible = readFileSync(new URL("../index.html", import.meta.url), "utf8")
    .replace(/<!--[\s\S]*?-->|<svg[\s\S]*?<\/svg>/g, " ")
    .replace(/<[^>]+>/g, " ");
  assert.doesNotMatch(visible, limit);
  for (const bad of ["128K context window", "up to 200,000", "8192 tokens", "1M tokens"]) assert.match(bad, limit);
});

test("pasted text is not stored or sent", () => {
  const src = ["app.js", "stocking.js"].map((f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8")).join("\n");
  assert.doesNotMatch(src, /localStorage|sessionStorage|indexedDB|document\.cookie|fetch\(|XMLHttpRequest|sendBeacon|WebSocket|innerHTML/);
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /<textarea[^>]+autocomplete="off"[^>]+spellcheck="false"/);
});
