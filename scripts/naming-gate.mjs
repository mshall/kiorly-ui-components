// Naming and hygiene gate for a PUBLIC repository. Checks every git-tracked file:
//  1. Kiorly names only: the retired brand word must not appear in any file name or content (the word is built from parts so this file never contains it).
//  2. Public-repo hygiene: no secrets files, no licensed or binary design assets (fonts, archives, design files, video), no private-findings folders.
//  3. Prefix discipline in the shipped CSS: component classes are `.kui-*`, component custom properties `--kui-*`, tokens `--kx-*` / `--kiorly-*` / `--kl-*`.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(new URL("..", import.meta.url).pathname);
const OLD = new RegExp(["kio", "rex"].join(""), "i");
const files = execFileSync("git", ["-C", root, "ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
const BAD_FILE = [/(^|\/)\.env($|\.)/, /\.(pem|key|p12|pfx|keystore|jks)$/i, /\.(woff2?|ttf|otf|eot|zip|tar|tgz|gz|psd|ai|sketch|fig|xd|mp4|mov|webm|mp3|wav)$/i, /(^|\/)_?private[-_]?findings\//i, /(^|\/)premium\//i];
const problems = [];
for (const f of files) {
  if (OLD.test(f)) problems.push(`${f}: file name contains the retired brand word`);
  for (const r of BAD_FILE) if (r.test(f)) problems.push(`${f}: not allowed in a public repository (${r})`);
  if (/\.(png|jpe?g|gif|webp|ico|pdf|svg|json|md|css|ts|tsx|mjs|cjs|yml|yaml|html|txt)$/i.test(f) && !/\.(png|jpe?g|gif|webp|ico|pdf)$/i.test(f)) {
    const text = readFileSync(`${root}/${f}`, "utf8");
    if (OLD.test(text) && f !== "scripts/naming-gate.mjs") problems.push(`${f}: content contains the retired brand word`);
  } else if (/\.(png|jpe?g|gif|webp|ico|pdf)$/i.test(f)) {
    problems.push(`${f}: binary image/PDF assets are not accepted (licensed assets stay in the private premium repository)`);
  }
}
const css = files.filter((f) => f === "src/styles/components.css");
for (const f of css) {
  const t = readFileSync(`${root}/${f}`, "utf8");
  for (const m of t.matchAll(/(?<![\w-])\.([a-z][a-z0-9_-]*)/g)) {
    const c = m[1];
    if (!/^(kui-|kx-|kiorly-)/.test(c) && !/^\d/.test(c) && !["svg"].includes(c) && !/^\d+(\.\d+)?(px|rem|em|s|ms|%)?$/.test(c)) {
      // numbers such as 0.55 or 0.8s are not class names
      if (!/^\d/.test(c)) problems.push(`${f}: class .${c} must be prefixed kui-`);
    }
  }
  for (const m of t.matchAll(/--([a-z][a-z0-9_-]*)\s*:/g)) {
    const v = m[1];
    if (!/^(kui-|_)/.test(v)) problems.push(`${f}: custom property --${v} must be --kui-* (or a private --_*)`);
  }
}
if (problems.length) { console.error(problems.join("\n")); console.error(`naming gate: ${problems.length} problem(s)`); process.exit(1); }
console.log(`naming gate: ${files.length} tracked files clean`);
