// Builds the static visual-regression gallery into gallery/dist (needs `npm run build` first for dist/*.css). No network, no fonts.
import { build } from "esbuild";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
mkdirSync("gallery/dist", { recursive: true });
await build({ entryPoints: ["gallery/main.tsx"], bundle: true, outfile: "gallery/dist/app.js", format: "esm", jsx: "automatic", minify: false, define: { "process.env.NODE_ENV": '"production"' }, logLevel: "warning" });
await build({ entryPoints: ["gallery/orientation.tsx"], bundle: true, outfile: "gallery/dist/orientation.js", format: "esm", jsx: "automatic", minify: false, define: { "process.env.NODE_ENV": '"production"' }, logLevel: "warning" });
for (const f of ["tokens.css", "styles.css", "cards.css"]) copyFileSync(`dist/${f}`, `gallery/dist/${f}`);
writeFileSync("gallery/dist/index.html", `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gallery</title>
<link rel="stylesheet" href="tokens.css"><link rel="stylesheet" href="styles.css"><link rel="stylesheet" href="cards.css">
<style>*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent}body{margin:0;font-family:system-ui,sans-serif;background:var(--kx-bg);color:var(--kx-text)}</style></head>
<body><div id="root"></div><script type="module" src="app.js"></script></body></html>`);
const page = (script) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gallery</title>
<link rel="stylesheet" href="tokens.css"><link rel="stylesheet" href="styles.css"><link rel="stylesheet" href="cards.css">
<style>*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent}body{margin:0;font-family:system-ui,sans-serif;background:var(--kx-bg);color:var(--kx-text)}</style></head>
<body><div id="root"></div><script type="module" src="${script}"></script></body></html>`;
writeFileSync("gallery/dist/orientation.html", page("orientation.js"));
console.log("gallery built");
