// Public API gate. The public API is: the exports map, the named exports of every JS entry, the `.kui-*` class names and the `--kx-*` / `--kui-*` / `--kiorly-*`
// custom properties in the shipped CSS. `api/surface.json` is the committed snapshot.
//   node scripts/api-surface.mjs --write   regenerate the snapshot (after an intended, additive change: MINOR; removal or rename: MAJOR)
//   node scripts/api-surface.mjs --check   fail when the built package differs from the snapshot, naming exactly what was removed (breaking) or added
// Needs `npm run build` first.
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const root = resolve(new URL("..", import.meta.url).pathname);
const pkg = JSON.parse(readFileSync(`${root}/package.json`, "utf8"));
if (!existsSync(`${root}/dist/index.js`)) { console.error("dist/ missing: run npm run build first"); process.exit(2); }

const uniq = (a) => [...new Set(a)].sort();
const css = (f) => readFileSync(`${root}/dist/${f}`, "utf8");

async function snapshot() {
  const entries = {};
  for (const [key, val] of Object.entries(pkg.exports)) {
    const file = typeof val === "string" ? val : val.import?.default;
    if (!file || !file.endsWith(".js")) continue;
    const mod = await import(pathToFileURL(`${root}/${file}`).href);
    entries[key] = Object.keys(mod).sort();
  }
  const styles = css("styles.css");
  const tokens = css("tokens.css");
  return {
    package: pkg.name,
    exportsMap: Object.keys(pkg.exports).sort(),
    entries,
    cssClasses: uniq([...styles.matchAll(/\.(kui-[a-z0-9_-]+)/g)].map((m) => m[1])),
    cardKitClasses: uniq([...css("cards.css").matchAll(/\.(kc-[a-z0-9_-]+)/g)].map((m) => m[1])),
    shellClasses: uniq([...css("shell.css").matchAll(/\.(kx-[a-z0-9_-]+)/g)].map((m) => m[1])),
    staticFiles: readdirSync(`${root}/dist/static`).sort(),
    overridePoints: uniq([...styles.matchAll(/var\(--(kui-[a-z0-9-]+)/g)].map((m) => m[1])),
    tokenVariables: uniq([...tokens.matchAll(/(?:^|\s)--((?:kx|kiorly|kl)-[a-z0-9_-]+):/gm)].map((m) => m[1])),
  };
}

const flat = (s) => {
  const out = new Set();
  s.exportsMap.forEach((k) => out.add(`exports-map ${k}`));
  for (const [k, names] of Object.entries(s.entries)) names.forEach((n) => out.add(`export ${k} :: ${n}`));
  s.cssClasses.forEach((c) => out.add(`css-class .${c}`));
  s.cardKitClasses.forEach((c) => out.add(`card-kit-class .${c}`));
  s.shellClasses.forEach((c) => out.add(`shell-class .${c}`));
  s.staticFiles.forEach((c) => out.add(`static-file ${c}`));
  s.overridePoints.forEach((c) => out.add(`override --${c}`));
  s.tokenVariables.forEach((c) => out.add(`token --${c}`));
  return out;
};

const now = await snapshot();
const file = `${root}/api/surface.json`;
if (process.argv.includes("--write")) {
  writeFileSync(file, JSON.stringify(now, null, 2) + "\n");
  console.log(`api/surface.json written (${flat(now).size} public names)`);
} else {
  const prev = JSON.parse(readFileSync(file, "utf8"));
  const a = flat(prev), b = flat(now);
  const removed = [...a].filter((x) => !b.has(x)), added = [...b].filter((x) => !a.has(x));
  if (removed.length) console.error(`BREAKING (needs a MAJOR version and a migration note): ${removed.length} removed or renamed\n  ` + removed.slice(0, 40).join("\n  "));
  if (added.length) console.error(`ADDED (MINOR: run npm run api:update and add a CHANGELOG entry): ${added.length}\n  ` + added.slice(0, 40).join("\n  "));
  if (removed.length || added.length) process.exit(1);
  console.log(`public API unchanged (${a.size} names)`);
}
