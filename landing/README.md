# Open Publisher landing

Static marketing site. It does not publish, send, or call any provider. Channel and provider lists are generated at build time from `publisher-web` and `docs/open-publisher/VISION.md`.

## Run locally

```bash
cd landing
npm install
npm run dev
```

Opens Vite at http://127.0.0.1:5173.

Production preview:

```bash
cd landing
npm install
npm run build
npm run preview
```

Preview listens on http://127.0.0.1:4173.

`npm run check` regenerates the catalog and asserts every channel and provider has an SVG or a text glyph. The catalog is built from `publisher-web` plus `docs/open-publisher/VISION.md`. Nothing is published.

Design tokens: [DESIGN-TOKENS.md](./DESIGN-TOKENS.md). References: Typefully (action blue, 4px rhythm) and Linear (dark canvas, hairline inset, inverse pill).
