// "No duplicate of any file in a consumer" gate. Run it from a PRODUCT repo's CI (or locally) after the product adopts this package:
//   node node_modules/@kiorly/ui-components/scripts/consumer-check.mjs [dir]      (default: current directory)
// It fails when a git-tracked file in the consumer is byte-identical to a known copy of a file that now lives in this package (scripts/known-copies.json,
// sha256 only) or to any file this package ships in dist/*.css, or when a locale file (en.json, ar.json) re-declares a shared string key with identical text, or when a tracked kiorly-theme.json override map breaks the contrast matrix. Add `--allow <path>` for a file a product keeps temporarily (listed in its migration PR).
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const here = resolve(new URL("..", import.meta.url).pathname);
const args = process.argv.slice(2);
const allow = new Set(args.flatMap((a, i) => (args[i - 1] === "--allow" ? [a] : [])));
const dir = resolve(args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--allow") ?? ".");
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");

const known = new Map(JSON.parse(readFileSync(join(here, "scripts/known-copies.json"), "utf8")).copies.map((c) => [c.sha256, c]));
const dist = join(here, "dist");
if (existsSync(dist)) for (const f of readdirSync(dist)) if (f.endsWith(".css") && statSync(join(dist, f)).size > 200) known.set(sha(join(dist, f)), { file: f, replacedBy: `@kiorly/ui-components/${f}` });

const files = execFileSync("git", ["-C", dir, "ls-files", "-z"], { encoding: "utf8", maxBuffer: 1 << 28 }).split("\0").filter(Boolean);
const hits = [];
for (const f of files) {
  if (allow.has(f) || /(^|\/)(package-lock\.json|node_modules)\b/.test(f)) continue;
  let p = join(dir, f);
  try { if (!statSync(p).isFile() || statSync(p).size > 1 << 20) continue; } catch { continue; }
  const k = known.get(sha(p));
  if (k) hits.push(`${f}  ->  duplicate of ${k.file}; use ${k.replacedBy}`);
}

// Shared wording: a product locale file (en.json, ar.json, ...) must not re-declare a shared string key with the identical text. Keys may be flat ("deploy.title") or nested.
const sharedPath = process.env.KUI_SHARED_STRINGS ?? join(here, "dist/shared-strings.json");
if (existsSync(sharedPath)) {
  const shared = JSON.parse(readFileSync(sharedPath, "utf8"));
  const flat = (o, pre = "", out = {}) => { for (const [k, v] of Object.entries(o ?? {})) { if (v && typeof v === "object") flat(v, `${pre}${k}.`, out); else if (typeof v === "string") out[`${pre}${k}`] = v; } return out; };
  for (const f of files) {
    const m = /(?:^|\/)(en|ar)\.json$/.exec(f);
    if (!m || allow.has(f) || /node_modules/.test(f)) continue;
    let j; try { j = flat(JSON.parse(readFileSync(join(dir, f), "utf8"))); } catch { continue; }
    const dup = Object.keys(shared[m[1]]).filter((k) => j[k] !== undefined && j[k] === shared[m[1]][k]);
    for (const k of dup) hits.push(`${f}  ->  re-declares shared string "${k}" identically; delete it (the package default applies) or override with a different wording`);
  }
}

// Theme override map: a product may customise colours in a tracked `kiorly-theme.json` ({ "light": { "kx-text-muted": "#RRGGBB" }, "dark": { ... } }).
// The same contrast matrix as the package gate runs on tokens + overrides, so an override that breaks AA fails the product's CI.
for (const f of files.filter((x) => /(^|\/)kiorly-theme\.json$/.test(x) && !allow.has(x))) {
  let o; try { o = JSON.parse(readFileSync(join(dir, f), "utf8")); } catch { hits.push(`${f}  ->  not valid JSON`); continue; }
  const tokensPath = [join(here, "src/generated/tokens.css"), join(here, "dist/tokens.css")].find((x) => existsSync(x)) ?? join(here, "dist/tokens.css");
  if (!existsSync(tokensPath)) { hits.push(`${f}  ->  cannot verify overrides: dist/tokens.css missing from the package`); continue; }
  const { themesFromCss, checkTheme, hexOnly } = await import("./contrast-lib.mjs");
  const themes = themesFromCss(readFileSync(tokensPath, "utf8"));
  for (const mode of ["light", "dark"]) {
    const vars = { ...themes[mode] };
    for (const [k, v] of Object.entries(o[mode] ?? {})) {
      const name = k.replace(/^--/, "");
      if (!(name in vars)) { hits.push(`${f}  ->  ${mode}: unknown token ${k}`); continue; }
      if (!hexOnly(String(v))) { hits.push(`${f}  ->  ${mode}: ${k} must be #RRGGBB so it can be verified`); continue; }
      vars[name] = v;
    }
    for (const m of checkTheme(mode, vars)) hits.push(`${f}  ->  override breaks contrast: ${m}`);
  }
}
if (hits.length) { console.error(hits.join("\n")); console.error(`consumer-check: ${hits.length} duplicated file(s)`); process.exit(1); }
console.log(`consumer-check: ${files.length} tracked files, no duplicates`);
