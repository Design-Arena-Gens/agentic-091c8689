# STL Viewer (Three.js + Vite)

Production-ready, client-side STL viewer built with Vite, vanilla TypeScript, Three.js, and Tailwind CSS. Supports ASCII and binary STL files, multiple uploads, camera controls, view toggles, transformations, screenshots, and offline usage via PWA.

## Features

- Drag-and-drop and file input for multiple STL files with progress tracking.
- Three.js renderer with orbit/pan/zoom controls (mouse + touch).
- Solid and wireframe views, grid floor toggle, axes gizmo overlay, and background theme switcher.
- Transform utilities: auto-center, move to origin, auto-orient to Z-up, and unit scaling (mm ↔︎ inch).
- High-resolution PNG screenshot capture (preserves transparent background when enabled).
- Tailwind-powered dark UI with responsive layout.
- PWA manifest + service worker for basic offline capability, installability, and favicon assets.
- Zero backend requirements — ready to deploy to Vercel, Cloudflare Pages, or any static host.

## Getting Started

```bash
cd stl-viewer
npm install
npm run dev
```

Visit `http://localhost:5173` (default Vite port). Drop STL files anywhere on the page or use the file picker in the sidebar.

## Available Scripts

- `npm run dev` – Start Vite dev server with hot reload.
- `npm run build` – Type-check and generate the production build (`dist/`).
- `npm run preview` – Preview the production build locally.

## Deployment

Build artifacts are static and can be hosted without a server.

```bash
npm run build
# Deploy the dist/ folder to your hosting provider
```

For Vercel production deployment (after building and testing locally):

```bash
vercel deploy --prod --yes --token $VERCEL_TOKEN --name agentic-091c8689
```

Then verify the deployment:

```bash
curl https://agentic-091c8689.vercel.app
```

## Project Structure

```
stl-viewer/
├── index.html
├── public/
│   ├── favicon.svg
│   └── icons/
│       ├── icon-192.png
│       └── icon-512.png
├── src/
│   ├── main.ts
│   └── style.css
├── tailwind.config.js
├── vite.config.ts
├── postcss.config.js
├── package.json
└── tsconfig.json
```

## Tech Stack

- **Three.js** for STL loading (`STLLoader`) and rendering.
- **OrbitControls** for intuitive inspection.
- **Tailwind CSS** for styling (dark mode by default).
- **Vite** (TypeScript template) for fast builds and PWA integration (`vite-plugin-pwa`).

## License

Distributed under the MIT License. See [LICENSE](LICENSE) for details.
