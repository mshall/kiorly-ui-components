#!/usr/bin/env node
// IP exposure gate for PUBLIC repositories and public release artifacts (single file, no dependencies, repo-agnostic: copy or call it from any Kiorly public repo).
// Fails when a private denylist matches in tracked files, extra directories (build output, source maps, Storybook, screenshots) or a packed tarball (file names and contents).
// The denylist is NEVER stored in a public repository. It is read from:
//   KIORLY_IP_DENYLIST_FILE  path to a private file outside the repo      (local runs)
//   KIORLY_IP_DENYLIST       the file content itself (a CI secret)          (CI runs)
// Two formats (auto-detected):
//   text   one term per line, comment lines start with `# ` (hash and space; `#A1B2C3` is a hex colour term), `re:<regex>` for a regular expression. Case-insensitive, NFKC-normalised, separators between words optional
//          (`two words` matches two-words, two_words, twoWords, twowords).
//   hashed JSON {"v":1,"salt":"..","maxWords":N,"hashes":[sha256(salt + ":" + normalisedTerm)]} made with `--hash-terms`. Matches whole words and word sequences only
//          (no glued or substring match) and a short common word is guessable from its hash: keep guessable names in the text format in a private place.
// Findings print path, line and an opaque term id only (never the term), so CI logs and reports stay clean. The id is an HMAC keyed with the whole denylist: it cannot be used to confirm a guessed term from a public log.
// A finding in a FILE NAME prints a redacted name (an HMAC), because the name itself would contain the term. Error messages never echo denylist content (no parser or regex message is printed).
// Structural checks (no denylist needed, always on unless --no-structural): private-register paths and local private paths in tracked files, absolute local paths and source content inside scanned build output or tarballs.
// Safe for untrusted pull requests because it needs no secret: the DENYLIST scan itself must never run on untrusted PR code (a pass/fail result would be an oracle for the list).
// Baseline (shrink-only ratchet, for TRUSTED runs of repos that already contain historical matches): `--write-baseline <file>` records the current findings as (HMAC of file label, opaque term id) -> count, no terms and no
//   plain paths; `--baseline <file>` then fails only on a key that is new or whose count grew. Entries that disappeared are reported as "baseline can shrink" (regenerate to tighten it). The file is only valid with the same
//   Structural S1/S2 problems of already-known files are recorded the same way (a NEW structural problem still fails). The file is only valid with the same
//   denylist (a different list gives a different key: the gate exits 2 and asks for a new baseline). Raising a baseline is a visible diff in a reviewed change; never use it on pull requests with the secret.
// Usage: node scripts/ip-exposure-gate.mjs [--dir <path>]... [--file <path>]... [--tarball <file.tgz>]... [--require] [--no-tracked] [--no-structural] [--baseline <file> | --write-baseline <file>]
//        node scripts/ip-exposure-gate.mjs --hash-terms <text-file> [--salt <salt>]   (prints the hashed JSON to stdout)
// Exit: 0 clean or skipped (no denylist and --require not set), 1 finding, 2 configuration error (including --require without a denylist, an unreadable denylist, or a denylist with zero usable entries).
import { createHash, createHmac, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const sha = (s) => createHash("sha256").update(s).digest("hex");
const norm = (s) => s.normalize("NFKC").toLowerCase();
const WORD = /[\p{L}\p{N}]+/gu;
/** Words of a text: camelCase split first, then lowercase; separators of any kind (space, dash, underscore, dot, #) split words. */
export const wordsOf = (s) => (s.normalize("NFKC").replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2").toLowerCase().match(WORD) ?? []);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Q-431 P1 (design 13.1): a structural finding path can itself be a disclosure surface (a private register path, or a public path that names a protected
// term). Structural output therefore prints an opaque HMAC path label, computed where the finding is raised, and never the raw path; the baseline key keeps
// using the raw identity (HMAC), so existing shrink-only baselines stay valid. The key is the denylist key when a list is loaded (a label cannot be
// confirmed against a guessed path from a public log), else a fixed structural key (labels are still stable and opaque).
const STRUCTURAL_LABEL_KEY = "ipgate-structural-path-label:v1";
export const pathLabel = (deny, p) => `<redacted-path:${createHmac("sha256", deny?.key ?? sha(STRUCTURAL_LABEL_KEY)).update(`path:${p}`).digest("hex").slice(0, 8)}>`;
const structuralText = (p) => (typeof p === "string" ? p : p.text);
const ARCHIVE_UNSAFE = (names, verbose) => {
  const out = new Set(); if (verbose.length !== names.length) out.add("unreadable-list");
  for (let i = 0; i < verbose.length; i++) { const t = verbose[i][0]; if (t !== "-" && t !== "d") out.add(t === "l" ? "symlink" : t === "h" ? "hardlink" : "special-entry"); }
  for (const n of names) {
    if (n.startsWith("/") || n.startsWith("\\") || /^[A-Za-z]:[\\/]/.test(n)) out.add("absolute-path");
    if (n.split(/[\\/]/).includes("..")) out.add("parent-traversal");
  }
  return [...out].sort();
};

export function parseDenylist(text) {
  const t = text.trim();
  const key = sha(`ipgate-key:${t}`); // trimmed: the same list yields the same key whatever whitespace the secret transport adds or strips
  const tid = (v) => createHmac("sha256", key).update(v).digest("hex").slice(0, 8);
  if (t.startsWith("{")) {
    const j = JSON.parse(t);
    if (j.v !== 1 || !Array.isArray(j.hashes) || typeof j.salt !== "string") throw new Error("hashed denylist: expected {v:1, salt, maxWords, hashes[]}");
    return { kind: "hashed", salt: j.salt, maxWords: Math.max(1, Math.min(8, j.maxWords | 0 || 1)), set: new Map(j.hashes.map((h) => [h, h.slice(0, 8)])), key };
  }
  const terms = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^#(\s|$)/.test(line)) continue;
    if (line.startsWith("re:")) { terms.push({ id: tid(line), re: new RegExp(line.slice(3), "iu") }); continue; }
    const w = wordsOf(line);
    if (!w.length) continue;
    terms.push({ id: tid(w.join(" ")), re: new RegExp(w.map(esc).join("[^\\p{L}\\p{N}]*"), "iu") });
  }
  return { kind: "text", terms, key };
}

export function hashTerms(text, salt = randomBytes(8).toString("hex")) {
  let maxWords = 1; const hashes = new Set();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^#(\s|$)/.test(line) || line.startsWith("re:")) continue;
    const w = wordsOf(line); if (!w.length) continue;
    maxWords = Math.max(maxWords, w.length); hashes.add(sha(`${salt}:${w.join(" ")}`));
  }
  return { v: 1, salt, maxWords, hashes: [...hashes].sort() };
}

/** Findings for one text: [{line, id}] */
export function scanText(text, deny) {
  const out = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (deny.kind === "text") { const n = norm(ln); for (const t of deny.terms) if (t.re.test(n)) out.push({ line: i + 1, id: t.id }); }
    else {
      const w = wordsOf(ln);
      for (const m of ln.matchAll(/(?<![0-9A-Za-z])#?[0-9a-f]{6}(?![0-9A-Za-z])/gi)) { const id = deny.set.get(sha(`${deny.salt}:${m[0].replace("#", "").toLowerCase()}`)); if (id) out.push({ line: i + 1, id }); } // hex colours in any case
      for (let a = 0; a < w.length; a++) for (let n = 1; n <= deny.maxWords && a + n <= w.length; n++) { const h = sha(`${deny.salt}:${w.slice(a, a + n).join(" ")}`); const id = deny.set.get(h); if (id) out.push({ line: i + 1, id }); }
    }
  }
  return out;
}

function walk(dir, acc = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === ".git" || e.name === "node_modules") continue;
    const p = join(dir, e.name); e.isDirectory() ? walk(p, acc) : acc.push(p);
  }
  return acc;
}

/** Scan a list of absolute files; `label` maps a path to what is printed. Symlinks are never followed (they are a structural S5 problem, never content). */
export function scanFiles(files, deny, label = (p) => p) {
  const findings = [];
  for (const f of files) {
    let st; try { st = lstatSync(f); } catch { continue; }
    if (!st.isFile()) continue;
    const name = label(f);
    const named = scanText(name, deny);
    for (const x of named) findings.push({ file: `<redacted-name:${createHmac("sha256", deny.key).update(name).digest("hex").slice(0, 8)}>`, line: 0, id: x.id, where: "file name" });
    // Binary files (screenshots, fonts) are decoded as UTF-8 with replacement: text chunks such as PNG metadata stay readable.
    if (named.length) continue; // the path itself would print the term; the name finding already fails the gate
    for (const x of scanText(readFileSync(f).toString("utf8"), deny)) findings.push({ file: name, line: x.line, id: x.id, where: "content" });
  }
  return findings;
}

/** Structural checks: no denylist needed. Each problem carries the raw identity (for the HMAC baseline key) and the rule id; output renders pathLabel(deny, rel) + the bracket text only. */
export function structuralProblems({ tracked = [], artifacts = [] }) {
  const out = [];
  const PRIVATE_PATH = /(^|[\\/])(_?private[-_]?findings|ip-exposure-register|ip-denylist[^\\/]*)([\\/]|$)/i;
  const push = (rel, rule, detail) => out.push({ rule, rel, text: `${rel} [${rule} ${detail}]` });
  for (const [rel, abs] of tracked) {
    let st; try { st = lstatSync(abs); } catch { continue; }
    if (PRIVATE_PATH.test(rel)) push(rel, "S1", "private-register or denylist path is tracked");
    if (st.isSymbolicLink()) { push(rel, "S5", "tracked symlink is not followed or scanned"); continue; } // never read a target through a link
    if (!st.isFile()) continue;
    if (/^scripts\/ip-exposure-gate\.mjs$|^test\/ip-exposure-gate\.test\.ts$|\.(png|jpe?g|gif|webp|ico|pdf)$/i.test(rel)) continue;
    const t = readFileSync(abs, "utf8");
    if (/_private-findings\/|ip-exposure-register|ip-denylist\.txt/i.test(t)) push(rel, "S2", "reference to a private register path in a public file");
  }
  for (const [rel, abs] of artifacts) {
    let st; try { st = lstatSync(abs); } catch { continue; }
    if (st.isSymbolicLink()) { push(rel, "S5", "symlink is not followed or scanned"); continue; }
    if (!st.isFile()) continue;
    if (/\.(png|jpe?g|gif|webp|ico|pdf|woff2?|tgz)$/i.test(rel)) continue;
    const t = readFileSync(abs, "utf8");
    if (/(^|[^A-Za-z0-9_])(\/Users\/[^\s"'\\]+|\/home\/(?!runner\b)[^\s"'\\]+|[A-Za-z]:\\Users\\)/.test(t)) push(rel, "S3", "absolute local path in a build artifact");
    if (/\.map$/i.test(rel) && /"sourcesContent"\s*:\s*\[\s*"/.test(t)) push(rel, "S4", "source map embeds source content");
    if (/_private-findings\/|ip-exposure-register|ip-denylist\.txt/i.test(t)) push(rel, "S2", "reference to a private register path in a build artifact");
  }
  return out;
}

/** Shrink-only baseline helpers: keys are HMACs, the file holds no term and no readable path. */
export function baselineKey(deny, f) { return `${createHmac("sha256", deny.key).update(`bl:${f.file}`).digest("hex").slice(0, 12)}:${f.id}`; }
export function baselineCheck(deny) { return createHmac("sha256", deny.key).update("baseline-check").digest("hex").slice(0, 12); }
const structKey = (deny, p) => `s:${createHmac("sha256", deny.key).update(`st:${p}`).digest("hex").slice(0, 12)}`;
export function makeBaseline(findings, deny, structural = []) {
  const entries = {}; for (const f of findings) { const k = baselineKey(deny, f); entries[k] = (entries[k] ?? 0) + 1; }
  for (const p of structural) { const k = structKey(deny, structuralText(p)); entries[k] = (entries[k] ?? 0) + 1; }
  return { v: 1, check: baselineCheck(deny), entries: Object.fromEntries(Object.entries(entries).sort(([a], [b]) => (a < b ? -1 : 1))) };
}
/** Findings that exceed the baseline, plus how many baseline entries can shrink. Throws on an unusable baseline. */
export function applyBaseline(findings, baseline, deny, structural = []) {
  if (!baseline || baseline.v !== 1 || typeof baseline.entries !== "object" || baseline.entries === null) throw new Error("unusable");
  if (baseline.check !== baselineCheck(deny)) throw new Error("stale");
  const groups = new Map(); for (const f of findings) { const k = baselineKey(deny, f); (groups.get(k) ?? groups.set(k, []).get(k)).push(f); }
  const blocking = []; for (const [k, list] of groups) if (list.length > (baseline.entries[k] ?? 0)) blocking.push(...list);
  const sg = new Map(); for (const p of structural) { const k = structKey(deny, structuralText(p)); (sg.get(k) ?? sg.set(k, []).get(k)).push(p); }
  const structuralBlocking = []; for (const [k, list] of sg) if (list.length > (baseline.entries[k] ?? 0)) structuralBlocking.push(...list);
  let shrink = 0; for (const [k, n] of Object.entries(baseline.entries)) if ((k.startsWith("s:") ? (sg.get(k)?.length ?? 0) : (groups.get(k)?.length ?? 0)) < n) shrink++;
  return { blocking, structuralBlocking, shrink };
}

function main(argv) {
  const arg = (k) => { const r = []; for (let i = 0; i < argv.length; i++) if (argv[i] === k) r.push(argv[++i]); return r; };
  const has = (k) => argv.includes(k);
  const [hf] = arg("--hash-terms");
  if (hf) { process.stdout.write(JSON.stringify(hashTerms(readFileSync(hf, "utf8"), arg("--salt")[0])) + "\n"); return 0; }
  const required = has("--require") || process.env.KIORLY_IP_GATE_REQUIRE === "1";
  const src = process.env.KIORLY_IP_DENYLIST_FILE ? (existsSync(process.env.KIORLY_IP_DENYLIST_FILE) ? readFileSync(process.env.KIORLY_IP_DENYLIST_FILE, "utf8") : null) : (process.env.KIORLY_IP_DENYLIST || null);
  let deny = null;
  if (src === null || !src.trim()) {
    if (required) { console.error("ip-exposure-gate: no denylist configured (KIORLY_IP_DENYLIST_FILE or KIORLY_IP_DENYLIST) and it is required"); return 2; }
    console.log("ip-exposure-gate: denylist scan SKIPPED, no private denylist configured (set KIORLY_IP_DENYLIST_FILE locally or the KIORLY_IP_DENYLIST secret in CI); structural checks still run");
  } else {
    // Never print the parser message: it can quote a slice of the denylist (JSON position errors, invalid regular expressions).
    try { deny = parseDenylist(src); } catch { console.error("ip-exposure-gate: unreadable denylist (details withheld so no denylist content reaches a log)"); return 2; }
    if ((deny.kind === "hashed" ? deny.set.size : deny.terms.length) === 0) { console.error("ip-exposure-gate: the denylist has no usable entries (an empty list would pass everything)"); return 2; }
  }
  const root = process.cwd(); const findings = []; const structural = []; let scanned = 0;
  const trackedPairs = []; const artifactPairs = [];
  const scan = (files, label) => { scanned += files.length; if (deny) findings.push(...scanFiles(files, deny, label)); };
  if (!has("--no-tracked")) {
    const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }).split("\0").filter(Boolean).map((f) => join(root, f));
    for (const f of tracked) { let st; try { st = lstatSync(f); } catch { continue; } if (st.isFile() || st.isSymbolicLink()) trackedPairs.push([f.slice(root.length + 1), f]); }
    scan(tracked, (p) => p.slice(root.length + 1));
  }
  for (const d of arg("--dir")) {
    const base = resolve(root, d); if (!existsSync(base)) { console.error(`ip-exposure-gate: --dir ${d} does not exist`); return 2; }
    const fs = walk(base); for (const f of fs) artifactPairs.push([f.slice(root.length + 1), f]); scan(fs, (p) => p.slice(root.length + 1));
  }
  for (const f of arg("--file")) {
    const abs = resolve(root, f); if (!existsSync(abs) || !statSync(abs).isFile()) { console.error(`ip-exposure-gate: --file ${f} does not exist`); return 2; }
    artifactPairs.push([f, abs]); scan([abs], (p) => p.slice(root.length + 1));
  }
  for (const t of arg("--tarball")) {
    if (!existsSync(t)) { console.error(`ip-exposure-gate: tarball ${t} does not exist`); return 2; }
    // Q-431 P1: validate the member list (names + types) BEFORE any extraction. Absolute / ".." / symlink / hardlink / special entries are refused and
    // nothing is written; the refusal names the reason class only, never the member path (a member name can itself contain a protected term).
    let tarNames = []; let tarVerbose = []; let tarUnreadable = false;
    try {
      tarNames = execFileSync("tar", ["-tzf", resolve(t)], { encoding: "utf8", maxBuffer: 1 << 28 }).split("\n").filter(Boolean);
      tarVerbose = execFileSync("tar", ["-tvzf", resolve(t)], { encoding: "utf8", maxBuffer: 1 << 28 }).split("\n").filter(Boolean);
    } catch { tarUnreadable = true; }
    const unsafe = tarUnreadable ? ["unreadable-archive"] : ARCHIVE_UNSAFE(tarNames, tarVerbose);
    if (unsafe.length) { console.error(`ip-exposure-gate: tarball refused (${unsafe.join(", ")}): unsafe archive member entries; nothing was extracted`); return 2; }
    const tmp = mkdtempSync(join(tmpdir(), "ipgate-"));
    try {
      execFileSync("tar", ["-xzf", resolve(t), "-C", tmp]);
      const fs = walk(tmp); for (const f of fs) artifactPairs.push([`${t}:${f.slice(tmp.length + 1)}`, f]);
      scan(fs, (p) => `${t}:${p.slice(tmp.length + 1)}`);
      structural.push(...(has("--no-structural") ? [] : structuralProblems({ artifacts: fs.map((f) => [`${t}:${f.slice(tmp.length + 1)}`, f]) })));
    } finally { rmSync(tmp, { recursive: true, force: true }); }
  }
  if (!has("--no-structural")) structural.push(...structuralProblems({ tracked: trackedPairs, artifacts: arg("--dir").length || arg("--file").length ? artifactPairs.filter(([r]) => !r.includes(".tgz:")) : [] }));
  const [wbf] = arg("--write-baseline"); const [bf] = arg("--baseline");
  if (wbf && bf) { console.error("ip-exposure-gate: use either --baseline or --write-baseline, not both"); return 2; }
  if ((wbf || bf) && !deny) { console.error("ip-exposure-gate: a baseline needs the denylist"); return 2; }
  if (wbf) {
    const b = makeBaseline(findings, deny, structural); writeFileSync(wbf, JSON.stringify(b, null, 1) + "\n");
    console.log(`ip-exposure-gate: baseline written (${Object.keys(b.entries).length} entries, ${findings.length} findings, ${structural.length} structural, no terms or plain paths inside)`); return 0;
  }
  let shrink = 0;
  if (bf) {
    if (!existsSync(bf)) { console.error("ip-exposure-gate: baseline file does not exist"); return 2; }
    try { const r = applyBaseline(findings, JSON.parse(readFileSync(bf, "utf8")), deny, structural); findings.splice(0, findings.length, ...r.blocking); structural.splice(0, structural.length, ...r.structuralBlocking); shrink = r.shrink; }
    catch (e) { console.error(e.message === "stale" ? "ip-exposure-gate: the baseline was made with a different denylist version: regenerate it with --write-baseline" : "ip-exposure-gate: unusable baseline file"); return 2; }
  }
  if (shrink) console.log(`ip-exposure-gate: baseline can shrink (${shrink} entries no longer match): regenerate it with --write-baseline`);
  if (findings.length || structural.length) {
    if (findings.length) {
      console.error(`ip-exposure-gate: FAILED, ${findings.length} match(es) of the private denylist (terms are not printed; id = opaque term id):`);
      for (const f of findings.slice(0, 200)) console.error(`  ${f.file}${f.line ? `:${f.line}` : ""} [${f.where}] term#${f.id}`);
    }
    if (structural.length) {
      console.error(`ip-exposure-gate: FAILED, ${structural.length} structural problem(s):`);
      for (const p of structural.slice(0, 200)) { const t = structuralText(p); const rel = typeof p === "string" ? "" : p.rel; console.error(`  ${rel ? `${pathLabel(deny, rel)}${t.slice(rel.length)}` : t}`); }
    }
    return 1;
  }
  console.log(`ip-exposure-gate: clean (${scanned} files scanned, ${deny ? "denylist configured" : "denylist scan not run, structural checks only"})`);
  return 0;
}
if (import.meta.url === `file://${process.argv[1]}`) process.exit(main(process.argv.slice(2)));
