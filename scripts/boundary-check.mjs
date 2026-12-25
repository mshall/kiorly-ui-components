// Shared UI boundary guard (AH-D5, architecture hardening). Source-level, needs no build:
//   node scripts/boundary-check.mjs [package-dir]        (default: this package)
// It walks the static import graph of every entry in src/entries and enforces `scripts/boundaries.json`:
//   B1/B3  each entry class (neutral, react, preact, ...) may import only the external packages its class lists; "neutral" entries reach no UI framework, even transitively.
//   B2     react-dom, react-native, expo, next and any @kiorly/* product package are forbidden in every entry (no web-only dependency in a native-capable entry, no product logic).
//   B4     DOM globals inside a neutral entry's closure need a reasoned, typeof-guarded allowlist entry; an entry that no longer matches code fails (shrink-only).
//   B5     relative imports must resolve and stay inside src.
//   B6     every tsup entry, src/entries file and JS package export is classified; manifest entries must exist (stale-manifest detection).
//   B7     no runtime dependencies, peers only from the allowlist, wildcard exports only from the allowlist.
//   B8     a missing or invalid manifest or an unknown class fails closed.
// Exceptions live only in the manifest with a reason; the script has no skip flag.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const IMPORT_RE = /(?:import|export)\s+(?:type\s+)?(?:[^'"`;]*?\s+from\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|require\(\s*["']([^"']+)["']\s*\)/g;
const DOM_RE = /\b(?:document|window|navigator|localStorage|sessionStorage)\b\s*[.[]|\btypeof\s+(?:document|window|navigator)\b/;
const GUARD_RE = /typeof\s+(?:document|window|navigator|localStorage|sessionStorage)\s*(?:!==|===|!=|==)\s*["']undefined["']/;
const ASSET_RE = /\.(?:css|json|svg|png|woff2?)$/;
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\])\/\/.*$/gm, "$1");
const posix = (p) => p.split(sep).join("/");

function resolveRel(from, spec) {
  const b = resolve(dirname(from), spec);
  const alt = b.replace(/\.(?:js|mjs)$/, "");
  for (const c of [b, `${b}.ts`, `${b}.tsx`, join(b, "index.ts"), join(b, "index.tsx"), `${alt}.ts`, `${alt}.tsx`]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

function forbidden(spec, list) {
  return list.some((f) => (f.endsWith("/") ? spec.startsWith(f) : spec === f || spec.startsWith(`${f}/`)));
}

export function check(root) {
  const violations = [];
  const add = (rule, message) => { if (!violations.some((v) => v.rule === rule && v.message === message)) violations.push({ rule, message }); };
  const read = (rel) => readFileSync(join(root, rel), "utf8");

  let m;
  try { m = JSON.parse(read("scripts/boundaries.json")); } catch (e) {
    add(e && e.code === "ENOENT" ? "manifest-missing" : "manifest-invalid", `scripts/boundaries.json: ${e && e.code === "ENOENT" ? "not found" : "not valid JSON"}`);
    return { violations, entries: 0 };
  }
  const classes = m.classes ?? {};
  const entries = m.entries ?? {};
  const forb = m.forbiddenExternal ?? [];
  const domAllow = m.domAllow ?? {};

  // B6: tsup entries, src/entries files and package exports against the manifest.
  const tsupText = existsSync(join(root, "tsup.config.ts")) ? read("tsup.config.ts") : "";
  const tsupEntries = {};
  for (const x of tsupText.matchAll(/["']?([\w-]+)["']?\s*:\s*["'](src\/entries\/[^"']+)["']/g)) tsupEntries[x[1]] = x[2];
  const fileEntries = existsSync(join(root, "src/entries")) ? readdirSync(join(root, "src/entries")).filter((f) => /\.tsx?$/.test(f)).map((f) => f.replace(/\.tsx?$/, "")) : [];
  for (const name of new Set([...Object.keys(tsupEntries), ...fileEntries])) if (!(name in entries)) add("unclassified-entry", `entry "${name}" is not in scripts/boundaries.json entries`);
  for (const [name, cls] of Object.entries(entries)) {
    if (!(cls in classes)) add("unknown-class", `entry "${name}" uses class "${cls}" which is not defined`);
    if (!existsSync(join(root, "src/entries", `${name}.ts`)) && !existsSync(join(root, "src/entries", `${name}.tsx`))) add("manifest-entry-missing", `manifest entry "${name}" has no src/entries file`);
    else if (!(name in tsupEntries)) add("manifest-entry-missing", `manifest entry "${name}" is not built by tsup.config.ts`);
  }

  // B7 + B6 (exports): package.json.
  let pkg = {};
  try { pkg = JSON.parse(read("package.json")); } catch { add("manifest-invalid", "package.json unreadable"); }
  if (pkg.dependencies && Object.keys(pkg.dependencies).length) add("runtime-dependency", `runtime dependencies are not allowed: ${Object.keys(pkg.dependencies).join(", ")}`);
  for (const p of Object.keys(pkg.peerDependencies ?? {})) if (!(m.allowedPeers ?? []).includes(p)) add("unlisted-peer", `peer dependency "${p}" is not in allowedPeers`);
  for (const [key, val] of Object.entries(pkg.exports ?? {})) {
    if (key.includes("*") && !(m.allowedWildcardExports ?? []).includes(key)) add("wildcard-export", `wildcard export "${key}" is not in allowedWildcardExports`);
    const target = typeof val === "string" ? val : val?.import?.default ?? val?.import ?? val?.default;
    const dist = typeof target === "string" ? /^\.\/dist\/([\w-]+)\.js$/.exec(target) : null;
    if (dist && !(dist[1] in entries)) add("unclassified-export", `export "${key}" points at dist/${dist[1]}.js which has no manifest entry`);
  }

  // B1-B5: walk each entry's closure.
  const srcRoot = join(root, "src");
  const neutralFiles = new Map(); // file -> true when seen from a neutral-class entry
  for (const [name, cls] of Object.entries(entries)) {
    const def = classes[cls];
    const entryFile = [join(root, "src/entries", `${name}.ts`), join(root, "src/entries", `${name}.tsx`)].find((f) => existsSync(f));
    if (!def || !entryFile) continue;
    const seen = new Set();
    const stack = [entryFile];
    while (stack.length) {
      const f = stack.pop();
      if (seen.has(f)) continue;
      seen.add(f);
      if (cls === "neutral") neutralFiles.set(f, true);
      const src = strip(readFileSync(f, "utf8"));
      const rel = posix(relative(root, f));
      for (const x of src.matchAll(IMPORT_RE)) {
        const spec = x[1] ?? x[2] ?? x[3];
        if (spec.startsWith(".")) {
          const r = resolveRel(f, spec);
          if (!r) { if (!ASSET_RE.test(spec)) add("unresolved-import", `${rel} imports "${spec}" which does not resolve`); continue; }
          if (r !== srcRoot && !r.startsWith(srcRoot + sep)) { add("escapes-src", `${rel} imports "${spec}" outside src`); continue; }
          stack.push(r);
        } else if (forbidden(spec, forb)) {
          add("forbidden-external", `${rel} (entry ${name}) imports forbidden package "${spec}"`);
        } else if (!(def.allowedExternal ?? []).includes(spec)) {
          add(cls === "neutral" ? "neutral-external" : "unlisted-external", `${rel} (entry ${name}, class ${cls}) imports "${spec}" which the class does not allow`);
        }
      }
    }
  }

  // B4: DOM globals in neutral closures, with the shrink-only allowlist.
  const hit = new Set();
  for (const f of neutralFiles.keys()) {
    const rel = posix(relative(root, f));
    const src = strip(readFileSync(f, "utf8"));
    if (!DOM_RE.test(src)) continue;
    hit.add(rel);
    if (!(rel in domAllow)) add("dom-global", `${rel} touches a DOM global inside a neutral entry; guard it and add a reasoned domAllow entry, or move it to a react-class entry`);
    else if (!GUARD_RE.test(src)) add("unguarded-dom-allow", `${rel} is allowlisted but has no typeof guard for its DOM global`);
  }
  for (const rel of Object.keys(domAllow)) if (!hit.has(rel)) add("stale-dom-allow", `domAllow entry ${rel} no longer matches a DOM use in a neutral entry; delete it`);

  return { violations, entries: Object.keys(entries).length };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const dir = resolve(process.argv[2] ?? new URL("..", import.meta.url).pathname);
  const r = check(dir);
  if (r.violations.length) {
    for (const v of r.violations) console.error(`boundary-check [${v.rule}] ${v.message}`);
    console.error(`boundary-check: ${r.violations.length} violation(s)`);
    process.exit(1);
  }
  console.log(`boundary-check: ${r.entries} entries satisfy the shared UI boundaries`);
}
