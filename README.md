# Token Stocking (Gift 15)

![Token Stocking preview](og/og.png)

Paste some text and watch a toy stocking fill with **approximate** tokens, the small chunks AI chat tools count text in, then overflow. A quick, friendly way to see why long AI chats forget. Free, MIT licensed, provided as-is.

Part of the Playing Santa: Gifts Unwrapped series. Find every gift at the [Gifting Apps Hub](https://playing-santa-hub.vercel.app/).

Try it: [Token Stocking](https://gift-15-token-stocking.vercel.app/)

## How to use

1. Paste or type text in the box, or press **Add sample text**.
2. Watch the stocking fill. Each treat stands for about 10 tokens, and the number is shown as **approximately** that many tokens.
3. Keep adding text until it overflows. Under **Why long AI chats forget**, see which text falls out of this toy first. The panels below it (tap a heading to open one) explain the context window, compaction, saving to memory, progressive disclosure, token maxxing and how a full AI chat can change the replies.
4. Press **Clear** to start over.
5. Press **Share this app** to pass it on.

## Stack

Plain HTML, CSS, ES modules and inline SVG. No dependencies, no build step, no backend, no third-party scripts, no API keys, system fonts only. The app does not send or save the text you paste.

## Run it

```
python3 -m http.server 9015   # then open http://localhost:9015 (ES modules need http, not file://)
npm test                      # estimate, stocking layout and wording rules (node:test, Node 20+)
npm run lint
npm run build                 # repo check: LICENSE, README, disclaimer, no third-party scripts, key scan
node --experimental-websocket scripts/browser-check.mjs [outDir]   # optional: needs Google Chrome
```

## How it works

- The estimate is characters divided by 4, rounded up. It is a rule of thumb for everyday English, not a tokenizer. Other languages, code and emoji can differ a lot.
- The stocking holds 500 approximate tokens. That is a made-up toy size, not the limit of any tool or model.
- `stocking.js` holds the math and the treat positions, and `app.js` draws them.

## Open Graph

`og/og.png` is an original 1200 x 630 image (source `og/og.svg`, rendered with `rsvg-convert`).

## Attributions

All art (stocking, treats, OG image, favicon) is original and drawn in code. System fonts only. No third-party assets or code.

## License

MIT, see `LICENSE`. Hosting: Vercel (`*.vercel.app`).
