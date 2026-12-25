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
// Findings print path, line and an opaque term id only (never the term), so CI logs and reports stay clean.
// Usage: node scripts/ip-exposure-gate.mjs [--dir <path>]... [--tarball <file.tgz>]... [--require] [--no-tracked]
//        node scripts/ip-exposure-gate.mjs --hash-terms <text-file> [--salt <salt>]   (prints the hashed JSON to stdout)
// Exit: 0 clean or skipped (no denylist and --require not set), 1 finding, 2 configuration error (including --require without a denylist).
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const sha = (s) => createHash("sha256").update(s).digest("hex");
const norm = (s) => s.normalize("NFKC").toLowerCase();
const WORD = /[\p{L}\p{N}]+/gu;
/** Words of a text: camelCase split first, then lowercase; separators of any kind (space, dash, underscore, dot, #) split words. */
export const wordsOf = (s) => (s.normalize("NFKC").replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2").toLowerCase().match(WORD) ?? []);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function parseDenylist(text) {
  const t = text.trim();
  if (t.startsWith("{")) {
    const j = JSON.parse(t);
    if (j.v !== 1 || !Array.isArray(j.hashes) || typeof j.salt !== "string") throw new Error("hashed denylist: expected {v:1, salt, maxWords, hashes[]}");
    return { kind: "hashed", salt: j.salt, maxWords: Math.max(1, Math.min(8, j.maxWords | 0 || 1)), set: new Map(j.hashes.map((h) => [h, h.slice(0, 8)])) };
  }
  const terms = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^#(\s|$)/.test(line)) continue;
    if (line.startsWith("re:")) { terms.push({ id: sha(line).slice(0, 8), re: new RegExp(line.slice(3), "iu") }); continue; }
    const w = wordsOf(line);
    if (!w.length) continue;
    terms.push({ id: sha(w.join(" ")).slice(0, 8), re: new RegExp(w.map(esc).join("[^\\p{L}\\p{N}]*"), "iu") });
  }
  return { kind: "text", terms };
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

/** Scan a list of absolute files; `label` maps a path to what is printed. */
export function scanFiles(files, deny, label = (p) => p) {
  const findings = [];
  for (const f of files) {
    if (!existsSync(f) || !statSync(f).isFile()) continue;
    const name = label(f);
    for (const x of scanText(name, deny)) findings.push({ file: name, line: 0, id: x.id, where: "file name" });
    // Binary files (screenshots, fonts) are decoded as UTF-8 with replacement: text chunks such as PNG metadata stay readable.
    for (const x of scanText(readFileSync(f).toString("utf8"), deny)) findings.push({ file: name, line: x.line, id: x.id, where: "content" });
  }
  return findings;
}

function main(argv) {
  const arg = (k) => { const r = []; for (let i = 0; i < argv.length; i++) if (argv[i] === k) r.push(argv[++i]); return r; };
  const has = (k) => argv.includes(k);
  const [hf] = arg("--hash-terms");
  if (hf) { process.stdout.write(JSON.stringify(hashTerms(readFileSync(hf, "utf8"), arg("--salt")[0])) + "\n"); return 0; }
  const src = process.env.KIORLY_IP_DENYLIST_FILE ? (existsSync(process.env.KIORLY_IP_DENYLIST_FILE) ? readFileSync(process.env.KIORLY_IP_DENYLIST_FILE, "utf8") : null) : (process.env.KIORLY_IP_DENYLIST || null);
  if (src === null || !src.trim()) {
    if (has("--require") || process.env.KIORLY_IP_GATE_REQUIRE === "1") { console.error("ip-exposure-gate: no denylist configured (KIORLY_IP_DENYLIST_FILE or KIORLY_IP_DENYLIST) and it is required"); return 2; }
    console.log("ip-exposure-gate: SKIPPED, no private denylist configured (set KIORLY_IP_DENYLIST_FILE locally or the KIORLY_IP_DENYLIST secret in CI)"); return 0;
  }
  let deny; try { deny = parseDenylist(src); } catch (e) { console.error(`ip-exposure-gate: unreadable denylist (${e.message})`); return 2; }
  const root = process.cwd(); const findings = []; let scanned = 0;
  if (!has("--no-tracked")) {
    const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }).split("\0").filter(Boolean).map((f) => join(root, f));
    scanned += tracked.length; findings.push(...scanFiles(tracked, deny, (p) => p.slice(root.length + 1)));
  }
  for (const d of arg("--dir")) {
    const base = resolve(root, d); if (!existsSync(base)) { console.error(`ip-exposure-gate: --dir ${d} does not exist`); return 2; }
    const fs = walk(base); scanned += fs.length; findings.push(...scanFiles(fs, deny, (p) => p.slice(root.length + 1)));
  }
  for (const t of arg("--tarball")) {
    if (!existsSync(t)) { console.error(`ip-exposure-gate: tarball ${t} does not exist`); return 2; }
    const tmp = mkdtempSync(join(tmpdir(), "ipgate-"));
    try {
      execFileSync("tar", ["-xzf", resolve(t), "-C", tmp]);
      const fs = walk(tmp); scanned += fs.length; findings.push(...scanFiles(fs, deny, (p) => `${t}:${p.slice(tmp.length + 1)}`));
    } finally { rmSync(tmp, { recursive: true, force: true }); }
  }
  if (findings.length) {
    console.error(`ip-exposure-gate: FAILED, ${findings.length} match(es) of the private denylist (terms are not printed; id = opaque term id):`);
    for (const f of findings.slice(0, 200)) console.error(`  ${f.file}${f.line ? `:${f.line}` : ""} [${f.where}] term#${f.id}`);
    return 1;
  }
  console.log(`ip-exposure-gate: clean (${scanned} files scanned, ${deny.kind === "hashed" ? deny.set.size : deny.terms.length} denylist entries)`);
  return 0;
}
if (import.meta.url === `file://${process.argv[1]}`) process.exit(main(process.argv.slice(2)));
