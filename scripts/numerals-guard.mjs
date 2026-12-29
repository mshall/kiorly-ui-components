#!/usr/bin/env node
// Numerals guard (D-Z, docs/FORMATTING-CONTRACT.md). Product code must format money, numbers, dates and times through `@kiorly/ui-components/format`, so every
// surface renders Latin digits 0-9. This script flags, in NON-TEST source files:
//   intl-number    `Intl.NumberFormat`
//   intl-datetime  `Intl.DateTimeFormat`
//   to-locale      `.toLocaleString(` / `.toLocaleDateString(` / `.toLocaleTimeString(`
//   arabic-indic   a run of Arabic-Indic or Persian digits (U+0660-0669, U+06F0-06F9) in code (a run counts once: a converter table is one finding)
//   nu-arab        `nu-arab`, `numberingSystem: "arab"` or `data-numerals="arab"`
// Shrink-only baseline: a per-file count of today's findings. A file may never exceed its baseline and a new file starts at 0, so the number can only go down.
//   node scripts/numerals-guard.mjs --root <dir> --baseline <file>            check (exit 1 on growth or on a stale, too-high baseline with --strict)
//   node scripts/numerals-guard.mjs --root <dir> --baseline <file> --init     create the baseline from today (refuses to overwrite)
//   node scripts/numerals-guard.mjs --root <dir> --baseline <file> --tighten  lower baseline entries to today's counts (never raises)
//   options: --exclude <glob-ish prefix or /regex/> (repeatable), --json, --strict, --ref <git ref> (scan a git ref without a checkout)
// A line may carry `numerals-ok: <reason>` (same line or the line above) for a reviewed exception, for example a digit converter. These are listed in the report.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";

export const RULES = [
  { id: "intl-number", re: /\bIntl\s*\.\s*NumberFormat\b/g },
  { id: "intl-datetime", re: /\bIntl\s*\.\s*DateTimeFormat\b/g },
  { id: "to-locale", re: /\.\s*toLocale(?:Date|Time)?String\s*\(/g },
  { id: "arabic-indic", re: /[\u0660-\u0669\u06F0-\u06F9]+/g },
  { id: "nu-arab", re: /nu-arab|numberingSystem\s*:\s*["'`]arab["'`]|data-numerals\s*=\s*["'`]arab/g },
];

const CODE = /\.(?:[cm]?[jt]sx?)$/;
const DEFAULT_EXCLUDE = [
  /(^|\/)node_modules\//, /(^|\/)(dist|build|coverage|\.next|\.expo|android|ios|generated|vendor|_worktrees)\//,
  /\.(test|spec|node\.test|e2e)\.[cm]?[jt]sx?$/, /(^|\/)(__tests__|__mocks__|tests?|e2e|fixtures?|stories|storybook)\//, /\.d\.ts$/, /\.gen\.[tj]sx?$/,
  /(^|\/)(locales?|i18n\/(?:lang|locales?)|translations?)\//,
];

/** Findings in one source text: `[{rule, line}]`. Lines with a `numerals-ok:` marker (or whose previous line has one) are returned in `allowed`. */
export function scanText(text) {
  const lines = text.split("\n");
  const findings = [];
  const allowed = [];
  lines.forEach((line, i) => {
    if (/^\s*(\/\/|\/\*|\*)/.test(line) && !/numerals-ok:/.test(line)) return; // whole-line comments are documentation, not code
    const ok = /numerals-ok:/.test(line) || (i > 0 && /numerals-ok:/.test(lines[i - 1]));
    for (const r of RULES) {
      r.re.lastIndex = 0;
      const n = (line.match(r.re) ?? []).length;
      for (let k = 0; k < n; k++) (ok ? allowed : findings).push({ rule: r.id, line: i + 1 });
    }
  });
  return { findings, allowed };
}

function gitFiles(root, ref) {
  const args = ref ? ["-C", root, "ls-tree", "-r", "--name-only", "-z", ref] : ["-C", root, "ls-files", "-z"];
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 }).split("\0").filter(Boolean);
}
function readAt(root, ref, file) {
  return ref ? execFileSync("git", ["-C", root, "show", `${ref}:${file}`], { encoding: "utf8", maxBuffer: 1 << 26 }) : readFileSync(join(root, file), "utf8");
}

/** Scan a repository (working tree or git ref). Returns `{ files: {path: {total, byRule}}, allowed: n, total }`. */
export function scanRepo(root, { ref, exclude = [] } = {}) {
  const ex = [...DEFAULT_EXCLUDE, ...exclude.map((e) => (e instanceof RegExp ? e : new RegExp(`^${String(e).replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, ".*").replace(/\*/g, "[^/]*")}`)))];
  const files = {};
  let allowed = 0;
  let total = 0;
  for (const f of gitFiles(root, ref)) {
    if (!CODE.test(f) || ex.some((r) => r.test(f))) continue;
    let text;
    try { text = readAt(root, ref, f); } catch { continue; }
    const { findings, allowed: a } = scanText(text);
    allowed += a.length;
    if (!findings.length) continue;
    const byRule = {};
    for (const x of findings) byRule[x.rule] = (byRule[x.rule] ?? 0) + 1;
    files[f] = { total: findings.length, byRule };
    total += findings.length;
  }
  return { files, allowed, total };
}

/** Compare a scan with a baseline `{ files: {path: count} }`. Growth fails; counts below baseline are `stale` (tighten). */
export function compare(scan, baseline) {
  const grew = [];
  const stale = [];
  const base = baseline?.files ?? {};
  for (const [f, v] of Object.entries(scan.files)) {
    const b = base[f] ?? 0;
    if (v.total > b) grew.push({ file: f, baseline: b, now: v.total, byRule: v.byRule });
    else if (v.total < b) stale.push({ file: f, baseline: b, now: v.total });
  }
  for (const [f, b] of Object.entries(base)) if (!scan.files[f]) stale.push({ file: f, baseline: b, now: 0 });
  return { grew, stale };
}

function main() {
  const argv = process.argv.slice(2);
  const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
  const many = (n) => argv.flatMap((a, i) => (a === n ? [argv[i + 1]] : []));
  const root = resolve(opt("--root") ?? process.cwd());
  const baselinePath = resolve(opt("--baseline") ?? join(root, "numerals-baseline.json"));
  const exclude = many("--exclude").map((e) => (e.startsWith("/") && e.endsWith("/") ? new RegExp(e.slice(1, -1)) : e));
  const scan = scanRepo(root, { ref: opt("--ref"), exclude });
  const flat = Object.fromEntries(Object.entries(scan.files).map(([f, v]) => [f, v.total]));

  if (argv.includes("--init")) {
    if (existsSync(baselinePath)) { console.error(`numerals-guard: ${baselinePath} exists; use --tighten (baselines never go up)`); process.exit(2); }
    writeFileSync(baselinePath, JSON.stringify({ rule: "shrink-only", total: scan.total, files: flat }, null, 2) + "\n");
    console.log(`numerals-guard: baseline written, ${scan.total} finding(s) in ${Object.keys(flat).length} file(s)`);
    return;
  }
  const baseline = existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, "utf8")) : { files: {} };
  const { grew, stale } = compare(scan, baseline);
  if (argv.includes("--tighten")) {
    const next = {};
    for (const [f, b] of Object.entries(baseline.files ?? {})) { const n = flat[f] ?? 0; if (Math.min(n, b) > 0) next[f] = Math.min(n, b); }
    writeFileSync(baselinePath, JSON.stringify({ rule: "shrink-only", total: Object.values(next).reduce((a, b) => a + b, 0), files: next }, null, 2) + "\n");
    console.log(`numerals-guard: baseline tightened to ${Object.values(next).reduce((a, b) => a + b, 0)} (was ${baseline.total ?? "?"})`);
    return;
  }
  if (argv.includes("--json")) { console.log(JSON.stringify({ total: scan.total, allowed: scan.allowed, files: scan.files, grew, stale }, null, 1)); }
  else {
    console.log(`numerals-guard: ${scan.total} finding(s) in ${Object.keys(scan.files).length} file(s); ${scan.allowed} reviewed exception(s); baseline ${baseline.total ?? 0}`);
    for (const g of grew) console.error(`  GREW ${g.file}: ${g.baseline} -> ${g.now} (${Object.entries(g.byRule).map(([k, v]) => `${k}=${v}`).join(", ")}). Use @kiorly/ui-components/format instead.`);
    if (stale.length) console.log(`  ${stale.length} file(s) are below baseline: run --tighten to lock in the progress`);
  }
  if (grew.length || (argv.includes("--strict") && stale.length)) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
