// Pure logic for Token Stocking: the estimate, the toy capacity and where each treat sits. No DOM.

export const CHARS_PER_TOKEN = 4;      // rule of thumb for everyday English, not a tokenizer
export const CAPACITY_TOKENS = 500;    // a made-up toy size; not the limit of any tool or model
export const TOKENS_PER_TREAT = 10;
export const FULL_TREATS = CAPACITY_TOKENS / TOKENS_PER_TREAT;
export const EXCERPT_CHARS = 90;

// Counts Unicode code points, so an emoji is not counted as two characters.
export function countChars(text) {
  let n = 0;
  for (const _ of text) n++;
  return n;
}

export const approxTokens = (chars) => Math.ceil(chars / CHARS_PER_TOKEN);

export function measure(text) {
  const chars = countChars(text);
  const tokens = approxTokens(chars);
  const over = Math.max(0, tokens - CAPACITY_TOKENS);
  return {
    chars,
    tokens,
    over,
    percent: Math.round((tokens / CAPACITY_TOKENS) * 100),
    treats: Math.min(FULL_TREATS, Math.ceil(tokens / TOKENS_PER_TREAT)),
    spill: Math.min(SPILL_SPOTS.length, Math.ceil(over / TOKENS_PER_TREAT)),
    state: tokens === 0 ? "empty" : over > 0 ? "over" : tokens === CAPACITY_TOKENS ? "full" : "filling",
  };
}

// In this toy the oldest text (the start) falls out first. Returns the text that dropped out most
// recently, so the sample keeps moving as more is added. A leading ellipsis means more fell before it.
export function fallenOut(text) {
  const extra = countChars(text) - CAPACITY_TOKENS * CHARS_PER_TOKEN;
  if (extra <= 0) return "";
  let end = 0;
  for (let n = 0; n < extra; n++) end += text.codePointAt(end) > 0xFFFF ? 2 : 1;
  const points = Array.from(text.slice(Math.max(0, end - EXCERPT_CHARS * 2), end));
  let sample = points.slice(-EXCERPT_CHARS).join("");
  const cut = extra > EXCERPT_CHARS;
  // Start on a whole word when there is one to drop back to.
  if (cut) sample = sample.replace(/^\S*\s+(?=\S)/, "");
  sample = sample.replace(/\s+/g, " ").trim();
  return sample && (cut ? `\u2026${sample}` : sample);
}

// Outline of the inside of the stocking (SVG viewBox 0 0 360 390), used to place the treats.
export const INSIDE = [[112, 80], [228, 80], [228, 215], [242, 238], [292, 260], [318, 290], [315, 325], [282, 350], [220, 357], [166, 349], [125, 330], [112, 290]];
const SPACING = 25.7;
const MARGIN = 11.5;

function inside([x, y], poly) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function edgeDistance([x, y], poly) {
  return Math.min(...poly.map(([ax, ay], i) => {
    const [bx, by] = poly[(i + 1) % poly.length];
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
    return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
  }));
}

// Treat positions, bottom row first, so the stocking fills from the toe up.
export function treatSpots(spacing = SPACING) {
  const spots = [];
  const rowStep = spacing * 0.9;
  for (let row = 0, y = 357 - MARGIN; y >= 80 + MARGIN; row++, y -= rowStep) {
    const line = [];
    for (let x = 112 + MARGIN + (row % 2 ? spacing / 2 : 0); x <= 318 - MARGIN; x += spacing) {
      if (inside([x, y], INSIDE) && edgeDistance([x, y], INSIDE) >= MARGIN - 0.01) line.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
    }
    spots.push(...(row % 2 ? line.reverse() : line));
  }
  return spots;
}

// Where treats land once the stocking is full: heaped on the cuff first, then down both sides to the floor.
export const SPILL_SPOTS = [
  [150, 46], [184, 42], [214, 47], [118, 50], [240, 51], [84, 92], [270, 108], [58, 162],
  [292, 172], [72, 236], [318, 228], [44, 300], [338, 302], [70, 368], [34, 370], [338, 370],
];
