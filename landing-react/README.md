# Open Publisher landing (React)

Standalone Vite, React, TypeScript and Tailwind version of the Open Publisher landing page. It does not publish, send messages, or call any provider. The waitlist form stores its value only in the visitor's browser.

## Run locally

```bash
cd landing-react
npm install
npm run dev
```

Build and preview:

```bash
npm run build
npm run preview
```

## Catalog

`src/generated/catalog.json` is a committed snapshot, so this folder builds without any other folder in the repository. To refresh it from `publisher-web` and `docs/open-publisher/VISION.md`, run the following in a full checkout:

```bash
npm run catalog
```

## Deploy

Upload the contents of this folder to Lovable, excluding `node_modules` and `dist`.

Design tokens: [DESIGN-TOKENS.md](./DESIGN-TOKENS.md).
