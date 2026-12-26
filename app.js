// Entry point. Renders the shell, then counts the pasted text and draws the stocking. The text never leaves the page.
import config from "./series-config.js";
import { getGift, renderHeader, renderFooter, applyGiftTheme } from "./shell.js";
import { initShare } from "./share.js";
import { measure, fallenOut, treatSpots, SPILL_SPOTS, FULL_TREATS, CHARS_PER_TOKEN, CAPACITY_TOKENS } from "./stocking.js";

const gift = getGift(document.documentElement.dataset.gift);
if (!gift) throw new Error("Set <html data-gift> to a gift number from series-config.json");

applyGiftTheme(gift);
renderHeader(document.getElementById("site-header"));
renderFooter(document.getElementById("site-footer"), gift);
initShare({
  button: document.getElementById("share-btn"),
  status: document.getElementById("share-status"),
  fallbackInput: document.getElementById("share-fallback"),
  title: `${gift.name} | ${config.seriesName}`,
});

const $ = (id) => document.getElementById(id);
const SVG = "http://www.w3.org/2000/svg";
const SAMPLES = [
  "Happy holidays, neighbor! Thank you for watering our plants, taking in the mail and leaving the porch light on while we were away. We brought you a tin of the ginger cookies you liked last year. Come by for tea on Saturday if you are free, and bring the dog. ",
  "Here is the plan for the family dinner. Sam brings the bread, Priya makes the soup, Jordan is in charge of music and chairs, and everyone else brings one small dish to share. Please tell us about allergies by Friday so nothing surprising lands on the table. ",
  "Notes from the year: we planted tomatoes too late and they were still wonderful. We learned to fix the back gate, lost two umbrellas, found one, and finally took the long train ride we had been talking about for ages. Next year we want more slow mornings. ",
];

// Every treat is drawn once; typing only toggles which ones show (transform and opacity).
function treat([x, y], i) {
  const at = document.createElementNS(SVG, "g");
  at.setAttribute("transform", `translate(${x} ${y})`);
  const g = document.createElementNS(SVG, "g");
  g.setAttribute("class", `treat treat--${i % 5}`);
  const add = (tag, attrs) => {
    const node = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    g.append(node);
  };
  // Three shapes: a round candy, a wrapped box and a star.
  if (i % 3 === 0) { add("circle", { r: 11.5, class: "body" }); add("path", { d: "M-6 -3 A7 7 0 0 1 3 -7", class: "shine" }); }
  else if (i % 3 === 1) { add("rect", { x: -10, y: -10, width: 20, height: 20, rx: 4, class: "body" }); add("path", { d: "M0 -10 V10 M-10 0 H10", class: "ribbon" }); }
  else add("path", { d: "M0 -12.5 L3.5 -4.4 L12 -3.7 L5.6 2 L7.5 10.4 L0 5.9 L-7.5 10.4 L-5.6 2 L-12 -3.7 L-3.5 -4.4 Z", class: "body" });
  at.append(g);
  return { at, g };
}

const fill = treatSpots().slice(0, FULL_TREATS).map(treat);
const spill = SPILL_SPOTS.map((spot, i) => treat(spot, i + 2));
$("treats").append(...fill.map((t) => t.at));
$("spill").append(...spill.map((t) => t.at));

function show(treats, count) {
  let fresh = 0;
  treats.forEach(({ g }, i) => {
    const on = i < count;
    if (on && !g.classList.contains("is-in")) g.style.transitionDelay = `${Math.min(fresh++, 25) * 18}ms`;
    else if (!on) g.style.transitionDelay = "0ms";
    g.classList.toggle("is-in", on);
  });
}

const num = (n) => n.toLocaleString("en-US");
let timer;

function update() {
  const text = $("text").value;
  const m = measure(text);
  $("tokens").textContent = num(m.tokens);
  $("formula").textContent = `${num(m.chars)} ${m.chars === 1 ? "character" : "characters"} \u00F7 ${CHARS_PER_TOKEN}, rounded up`;
  const percent = m.percent || "less than 1";
  const line = {
    empty: "The stocking is empty.",
    filling: m.percent ? `${m.percent}% of this toy stocking.` : "Less than 1% of this toy stocking.",
    full: "This toy stocking is full.",
    over: `Overflowing: about ${num(m.over)} ${m.over === 1 ? "token" : "tokens"} more than the toy stocking holds.`,
  }[m.state];
  $("fill-line").textContent = line;
  $("meter").dataset.state = m.state;
  // On phones the stocking can be off screen while typing, so the number is repeated under the box.
  $("mini").textContent = `Approximate: ${num(m.tokens)} ${m.tokens === 1 ? "token" : "tokens"}${m.tokens ? `, ${m.over ? "overflowing" : `${percent}% full`}` : ""}`;
  $("mini").dataset.state = m.state;
  show(fill, m.treats);
  show(spill, m.spill);
  const fallen = fallenOut(text);
  $("fallen").hidden = !fallen;
  $("fallen-text").textContent = fallen;
  // Screen readers hear the result once typing pauses, not on every key.
  clearTimeout(timer);
  timer = setTimeout(() => { $("announce").textContent = `Approximately ${num(m.tokens)} of ${CAPACITY_TOKENS} tokens. ${line}`; }, 700);
}

$("text").addEventListener("input", update);
let next = 0;
$("sample-btn").addEventListener("click", () => {
  const box = $("text");
  box.value += SAMPLES[next++ % SAMPLES.length];
  box.scrollTop = box.scrollHeight;
  update();
});
$("clear-btn").addEventListener("click", () => {
  $("text").value = "";
  next = 0;
  update();
  $("text").focus();
});
update();
