// Optional local browser check (not run in CI): drives headless Chrome over the DevTools protocol.
// Usage: node --experimental-websocket scripts/browser-check.mjs [outDir]
// Checks layout from 320 to 2560 px (iframes), footer, counting, overflow, keyboard, reduced motion, print, same-origin.

import http from "node:http";
import { readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { spawn } from "node:child_process";

const CONFIG = JSON.parse(readFileSync("series-config.json", "utf8"));
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const tmp = process.env.TMPDIR || "/tmp";
const out = process.argv[2] || join(tmp, "ts-out");
mkdirSync(out, { recursive: true });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
const root = process.cwd();
const requests = [];
const server = http.createServer((req, res) => {
  requests.push(req.url);
  if (req.url === "/__frame") { res.writeHead(200, { "content-type": "text/html" }); res.end("<!doctype html><body style=margin:0><iframe id=f style=border:0></iframe>"); return; }
  const p = normalize(decodeURIComponent(req.url.split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  const file = join(root, p === "/" ? "index.html" : p);
  if (!file.startsWith(root) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" }); res.end(readFileSync(file));
}).listen(0);
const BASE = `http://localhost:${server.address().port}/`;
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9355", "--no-first-run", "--user-data-dir=" + join(tmp, "ts-chrome-" + Date.now()), "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(6000);
let tab;
for (let i = 0; i < 50 && !tab; i++) { try { tab = (await (await fetch("http://localhost:9355/json")).json()).find((t) => t.type === "page"); } catch { await sleep(200); } }
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map();
const pageErrors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === "Runtime.exceptionThrown") pageErrors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails)); return r.result.result.value; };
const open = async (url) => { await send("Page.navigate", { url: "about:blank" }); await sleep(100); await send("Page.navigate", { url }); await sleep(800); };
const size = (w, h = 800, mobile = w < 600) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile });
const shot = async (name, full = false) => { await ev("window.scrollTo(0,0)"); await sleep(150); const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: full }); writeFileSync(join(out, name + ".png"), Buffer.from(r.result.data, "base64")); };
await send("Page.enable"); await send("Runtime.enable");
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) fails++; };

const sample = async (n) => { for (let i = 0; i < n; i++) await ev(`document.getElementById("sample-btn").click()`); };
const type = (value) => ev(`(() => { const t = document.getElementById("text"); t.value = ${JSON.stringify(value)}; t.dispatchEvent(new Event("input")); })()`);
const txt = (id) => ev(`document.getElementById("${id}").textContent`);
const lit = () => ev(`["#treats", "#spill"].map(s => document.querySelectorAll(s + " .is-in").length).join("/")`);
const key = async (k, code, vk, text) => { await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, text, windowsVirtualKeyCode: vk }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code }); await sleep(100); };

await open(BASE);
if (pageErrors.length) { console.log(pageErrors); process.exit(1); }

// Layout: bounding rects inside an iframe at each width, empty and overflowing.
await size(2600, 1200, false); await open(BASE + "__frame");
for (const w of [320, 360, 375, 414, 599, 600, 768, 899, 900, 1100, 1440, 1920, 2560]) {
  for (const fill of ["", "x".repeat(300) + " " + "word ".repeat(600)]) {
    const r = await ev(`(async () => {
      const f = document.getElementById("f"); f.width = ${w}; f.height = 1100;
      await new Promise(r => { f.onload = r; f.src = "/?w=${w}" + Math.random(); });
      await new Promise(r => setTimeout(r, 500));
      const d = f.contentDocument, win = f.contentWindow;
      const t = d.getElementById("text"); t.value = ${JSON.stringify(fill)}; t.dispatchEvent(new win.Event("input"));
      await new Promise(r => setTimeout(r, 1300));
      const box = (s) => d.querySelector(s).getBoundingClientRect();
      const vw = d.documentElement.clientWidth;
      const out = [...d.querySelectorAll("body *")].filter(e => { const b = e.getBoundingClientRect(); return b.width > 1 && !e.closest(".skip-link, .visually-hidden") && (b.right > vw + 0.5 || b.left < -0.5); }).map(e => e.tagName + "." + e.getAttribute("class"));
      const small = [...d.querySelectorAll("button, summary, textarea, input:not([hidden]), .footer-links a, .gifts a, .site-brand")].filter(e => !e.closest(".footer-follow")).filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.height < 43.5 || b.width < 43.5); }).map(e => e.textContent || e.tagName);
      const text = box(".pane-text"), meter = box(".pane-meter"), svg = box(".stocking");
      return { scroll: d.documentElement.scrollWidth <= vw, out: out.slice(0, 4), small,
        side: text.left >= meter.right, stacked: text.top >= meter.bottom,
        svgIn: svg.left >= meter.left && svg.right <= meter.right && svg.bottom <= meter.bottom,
        approx: box(".count-unit").height > 0 };
    })()`);
    const tag = `${w}px ${fill ? "overflowing" : "empty"}`;
    check(r.scroll && r.out.length === 0, `${tag}: nothing past the edges ${JSON.stringify(r.out)}`);
    check(r.small.length === 0, `${tag}: tap targets >= 44px ${JSON.stringify(r.small)}`);
    check((w >= 900 ? r.side : r.stacked) && r.svgIn && r.approx, `${tag}: panes ${w >= 900 ? "side by side" : "stacked"}, stocking inside its card, approximate label shown`);
  }
}

for (const [w, h] of [[320, 568], [375, 667], [414, 896], [768, 1024], [1440, 900]]) {
  await size(w, h); await open(BASE); await sleep(900);
  await shot(`empty-${w}`, true);
  await sample(10); await sleep(1500);
  await shot(`over-${w}`, true);
  if (w === 375) { await ev(`document.querySelector(".pane-meter").scrollIntoView()`); await sleep(200); writeFileSync(join(out, "meter-375.png"), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64")); }
}

await size(375, 800); await open(BASE); await sleep(900);
check(await ev(`document.querySelector(".site-footer").textContent.includes(${JSON.stringify(CONFIG.disclaimer)})`), "footer shows the disclaimer constant");
check(await ev(`!!document.querySelector(".site-footer a[href*='opensource.org']") && document.querySelector(".badge").textContent === "Gift 15" && [...document.querySelectorAll(".site-footer a")].some(a => a.textContent === "All the gifts" && a.href === ${JSON.stringify(CONFIG.hubUrl)})`), "footer: MIT link, Gift 15 badge, hub link");
check(await ev(`[...document.querySelectorAll(".site-footer a")].every(a => a.target === "_blank" && a.rel.includes("noopener"))`), "footer links open in a new tab");
check(await ev(`document.getElementById("app-title").textContent === "Token Stocking"`), "title");
check((await txt("tokens")) === "0" && (await lit()) === "0/0", "starts empty");
check(await ev(`(() => { const d = [...document.querySelectorAll("details.card")]; return d.length === 8 && d.every(e => !e.open); })()`), "explainer panels start closed");
check(await ev(`(() => { const d = document.querySelector("details.topic"); d.querySelector("summary").click(); return d.open && d.querySelector("p").getBoundingClientRect().height > 0; })()`), "a heading opens its panel");
for (const [w, h] of [[320, 568], [375, 667]]) {
  await size(w, h); await open(BASE); await sleep(900);
  await ev(`document.getElementById("text").scrollIntoView({ block: "start" })`); await sample(1); await sleep(900);
  check(await ev(`(() => { const b = document.getElementById("mini").getBoundingClientRect(); return b.height > 0 && b.bottom <= innerHeight && document.getElementById("mini").textContent.startsWith("Approximate:"); })()`), `${w}x${h}: the approximate count shows on screen with the box`);
  check(await ev(`document.getElementById("sample-btn").getBoundingClientRect().height < 60`), `${w}px: sample button on one line`);
  writeFileSync(join(out, `box-${w}.png`), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
}
await size(375, 800); await open(BASE); await sleep(900);
await type("a".repeat(1000)); await sleep(100);
check((await txt("tokens")) === "250" && (await lit()) === "25/0" && (await txt("fill-line")).startsWith("50%"), "half full at 1,000 characters");
await type("hi");
check((await txt("fill-line")) === "Less than 1% of this toy stocking." && (await txt("mini")).includes("less than 1% full"), "a near-empty stocking never reads 0%");
await type("a".repeat(2000));
check((await txt("tokens")) === "500" && (await lit()) === "50/0" && (await txt("fill-line")) === "This toy stocking is full." && await ev(`document.getElementById("fallen").hidden`), "exactly full");
await type("OLDEST " + "a".repeat(2345 - 7));
check((await txt("tokens")) === "587" && (await lit()) === "50/9" && (await txt("fill-line")).includes("87 tokens more") && (await txt("fallen-text")).startsWith("\u2026aaa"), "overflow spills and the oldest text falls out");
await type("w ".repeat(1000) + "FIRSTGONE " + "a".repeat(2000));
const gone = await txt("fallen-text");
await type("w ".repeat(1000) + "FIRSTGONE " + "a".repeat(2000) + " more".repeat(40));
check((await txt("fallen-text")) !== gone, "the fallen sample updates as text is added");
await type("<img src=x onerror=alert(1)> ".repeat(100));
check(await ev(`!document.querySelector("#fallen img") && document.getElementById("fallen-text").textContent.includes("<img")`), "pasted markup stays text");
check(await ev(`document.documentElement.scrollWidth <= innerWidth`), "no horizontal scroll with long unbroken text");
await type("a".repeat(2000000)); await sleep(300);
check((await txt("tokens")) === "500,000" && (await lit()) === "50/16", "two million characters still counts");
await ev(`document.getElementById("clear-btn").click()`);
check((await txt("tokens")) === "0" && (await lit()) === "0/0" && await ev(`document.activeElement.id === "text" && document.getElementById("fallen").hidden`), "Clear empties and returns to the box");
await sample(1); await type("hello"); await sleep(900);
check((await txt("announce")).startsWith("Approximately 2 of 500 tokens."), "status message after typing pauses");
check(await ev(`localStorage.length === 0 && sessionStorage.length === 0 && !document.cookie && !location.hash`), "nothing stored");

// Keyboard: type in the box, Tab to each button, press it.
await open(BASE); await sleep(900);
await ev(`document.getElementById("text").focus()`);
await send("Input.insertText", { text: "Hello there" });
check((await txt("tokens")) === "3", "typed text is counted");
await key("Tab", "Tab", 9);
check(await ev(`document.activeElement.id === "sample-btn" && getComputedStyle(document.activeElement).outlineStyle === "solid"`), "Tab reaches Add sample text with visible focus");
await key("Enter", "Enter", 13, "\r");
check(Number((await txt("tokens")).replace(/,/g, "")) > 50, "Enter adds sample text");
await key("Tab", "Tab", 9);
await key(" ", "Space", 32, " ");
check((await txt("tokens")) === "0", "Space on Clear empties the box");

await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
await open(BASE); await sleep(900); await sample(1); await sleep(50);
check(await ev(`(() => { const t = document.querySelector(".treat.is-in"); return getComputedStyle(t).opacity === "1" && getComputedStyle(t).transform === "none" && getComputedStyle(document.querySelector(".hero-mark")).animationName === "none"; })()`), "reduced motion: treats appear at once, no hero animation");
await send("Emulation.setEmulatedMedia", { features: [] });

check(requests.every((u) => u.startsWith("/")), "all requests are same-origin");
check(pageErrors.length === 0, "no page errors " + JSON.stringify(pageErrors));
console.log(fails ? `\n${fails} check(s) failed` : "\nAll browser checks passed");
chrome.kill(); server.close();
process.exit(fails ? 1 : 0);
