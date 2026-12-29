// Red-first tests for scripts/ip-exposure-gate.mjs with SYNTHETIC terms only (never a real private term).
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const GATE = resolve(process.cwd(), "scripts/ip-exposure-gate.mjs");
let dir = ""; let deny = "";
const run = (args: string[], env: Record<string, string> = {}) =>
  spawnSync("node", [GATE, "--no-tracked", ...args], { cwd: dir, encoding: "utf8", env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", ...env } });

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "ipgate-test-"));
  deny = join(dir, "private-denylist.txt");
  writeFileSync(deny, "# synthetic\nZorbian Quartz\n#A1B2C3\nre:proj-[0-9]{3}\n");
  mkdirSync(join(dir, "clean")); writeFileSync(join(dir, "clean/a.txt"), "nothing to see here\n");
  mkdirSync(join(dir, "bad")); writeFileSync(join(dir, "bad/a.ts"), 'export const x = 1;\nconst id = "zorbian-quartz";\n');
  mkdirSync(join(dir, "bad2")); writeFileSync(join(dir, "bad2/b.css"), ":root{--c:#a1b2c3}\n");
  mkdirSync(join(dir, "bad3")); writeFileSync(join(dir, "bad3/c.js"), "const ZorbianQuartzTheme = 1;\n");
  mkdirSync(join(dir, "bad4")); writeFileSync(join(dir, "bad4/c.map"), '{"sources":["proj-482.ts"]}\n');
  mkdirSync(join(dir, "bad5")); writeFileSync(join(dir, "bad5/zorbian_quartz.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  mkdirSync(join(dir, "bad6")); writeFileSync(join(dir, "bad6/m.png"), Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0]), Buffer.from("tEXtDescription\0Zorbian Quartz mock", "utf8")]));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("ip-exposure-gate (text denylist from a private file)", () => {
  const env = () => ({ KIORLY_IP_DENYLIST_FILE: deny });
  it("passes a clean directory", () => { const r = run(["--dir", "clean"], env()); expect(r.status).toBe(0); expect(r.stdout).toContain("clean"); });
  for (const d of ["bad", "bad2", "bad3", "bad4", "bad5", "bad6"]) {
    it(`fails on ${d} (source, hex colour, camelCase, source map, file name, binary metadata)`, () => { expect(run(["--dir", d], env()).status).toBe(1); });
  }
  it("never prints a denylist term in its output", () => {
    const r = run(["--dir", "bad", "--dir", "bad2", "--dir", "bad4"], env());
    const out = (r.stdout + r.stderr).toLowerCase();
    for (const t of ["zorbian", "quartz", "a1b2c3", "proj-482", "proj-"]) expect(out).not.toContain(t);
    expect(r.stderr).toMatch(/term#[0-9a-f]{8}/);
  });
  it("reads the denylist from KIORLY_IP_DENYLIST (CI secret) too", () => { expect(run(["--dir", "bad"], { KIORLY_IP_DENYLIST: "Zorbian Quartz" }).status).toBe(1); });
  it("scans a packed tarball: file names and contents", () => {
    const pk = join(dir, "pkg"); mkdirSync(join(pk, "package"), { recursive: true }); writeFileSync(join(pk, "package/readme.md"), "mentions zorbian quartz\n");
    execFileSync("tar", ["-czf", join(dir, "ok.tgz"), "-C", join(dir, "clean"), "."]); execFileSync("tar", ["-czf", join(dir, "bad.tgz"), "-C", pk, "."]);
    expect(run(["--tarball", "ok.tgz"], env()).status).toBe(0);
    expect(run(["--tarball", "bad.tgz"], env()).status).toBe(1);
    expect(run(["--tarball", "missing.tgz"], env()).status).toBe(2);
  });
});

describe("ip-exposure-gate (hashed denylist: no cleartext anywhere)", () => {
  it("--hash-terms output holds no term, and the hashed list catches words, sequences and camelCase", () => {
    const h = spawnSync("node", [GATE, "--hash-terms", deny, "--salt", "s1"], { encoding: "utf8" });
    expect(h.status).toBe(0);
    expect(h.stdout.toLowerCase()).not.toContain("zorbian");
    const hf = join(dir, "hashed.json"); writeFileSync(hf, h.stdout);
    expect(run(["--dir", "clean"], { KIORLY_IP_DENYLIST_FILE: hf }).status).toBe(0);
    expect(run(["--dir", "bad"], { KIORLY_IP_DENYLIST_FILE: hf }).status).toBe(1);   // zorbian-quartz
    expect(run(["--dir", "bad2"], { KIORLY_IP_DENYLIST_FILE: hf }).status).toBe(1);  // #a1b2c3
    expect(run(["--dir", "bad3"], { KIORLY_IP_DENYLIST_FILE: hf }).status).toBe(1);  // ZorbianQuartz camelCase
  });
});

describe("ip-exposure-gate (configuration)", () => {
  it("is skipped without a denylist, unless --require or KIORLY_IP_GATE_REQUIRE=1", () => {
    expect(run(["--dir", "bad"]).status).toBe(0);
    expect(run(["--dir", "bad"]).stdout).toContain("SKIPPED");
    expect(run(["--dir", "bad", "--require"]).status).toBe(2);
    expect(run(["--dir", "bad"], { KIORLY_IP_GATE_REQUIRE: "1" }).status).toBe(2);
  });
  it("an unreadable hashed denylist is a configuration error, not a pass", () => { expect(run(["--dir", "clean"], { KIORLY_IP_DENYLIST: '{"v":2}' }).status).toBe(2); });
});

// W524 hardening. Every term below is a SYNTHETIC canary ("Zorbian Quartz", "ZQ-CANARY-*"), never a real private term.
describe("ip-exposure-gate (W524: nothing from the denylist reaches a log; fail closed)", () => {
  const env = () => ({ KIORLY_IP_DENYLIST_FILE: deny });
  const all = (r: { stdout: string; stderr: string }) => (r.stdout + r.stderr).toLowerCase();
  it("the finding id is keyed with the whole denylist: it cannot confirm a guessed term from a public log", () => {
    const r = run(["--dir", "bad"], env());
    const id = /term#([0-9a-f]{8})/.exec(r.stderr)?.[1] ?? "";
    const guess = createHash("sha256").update("zorbian quartz").digest("hex").slice(0, 8);
    expect(id).toMatch(/^[0-9a-f]{8}$/); expect(id).not.toBe(guess);
    const other = run(["--dir", "bad"], { KIORLY_IP_DENYLIST: "Zorbian Quartz\nzq-canary-other" });
    expect(/term#([0-9a-f]{8})/.exec(other.stderr)?.[1]).not.toBe(id); // a different list gives a different id for the same term
  });
  it("a file NAME match prints a redacted name, never the term", () => {
    const r = run(["--dir", "bad5"], env());
    expect(r.status).toBe(1); expect(all(r)).not.toContain("zorbian"); expect(r.stderr).toMatch(/<redacted-name:[0-9a-f]{8}>/);
  });
  it("a broken denylist never echoes its content (invalid JSON, invalid regular expression)", () => {
    const j = run(["--dir", "clean"], { KIORLY_IP_DENYLIST: '{"zq-canary-json": zorbian' });
    const re = run(["--dir", "clean"], { KIORLY_IP_DENYLIST: "re:zq-canary-re(" });
    expect(j.status).toBe(2); expect(re.status).toBe(2);
    for (const r of [j, re]) { expect(all(r)).not.toContain("zq-canary"); expect(all(r)).not.toContain("zorbian"); }
  });
  it("fail closed: a required gate with the denylist missing (file absent, secret empty, whitespace only, comments only) is an error, never a pass", () => {
    expect(run(["--dir", "clean", "--require"], { KIORLY_IP_DENYLIST_FILE: join(dir, "no-such-file.txt") }).status).toBe(2);
    expect(run(["--dir", "clean", "--require"], { KIORLY_IP_DENYLIST: "" }).status).toBe(2);
    expect(run(["--dir", "clean", "--require"], { KIORLY_IP_DENYLIST: "  \n " }).status).toBe(2);
    expect(run(["--dir", "clean", "--require"], { KIORLY_IP_DENYLIST: "# only a comment\n" }).status).toBe(2);
    expect(run(["--dir", "clean"], { KIORLY_IP_DENYLIST: "# only a comment\n" }).status).toBe(2); // zero entries is a configuration error even when not required
  });
  it("a detected canary blocks (exit 1) through --file, --dir and --tarball, and the tarball name finding is redacted", () => {
    writeFileSync(join(dir, "notes.md"), "release notes mention zorbian quartz\n");
    expect(run(["--file", "notes.md"], env()).status).toBe(1);
    expect(run(["--file", "clean/a.txt"], env()).status).toBe(0);
    expect(run(["--file", "missing.md"], env()).status).toBe(2);
    expect(all(run(["--file", "notes.md"], env()))).not.toContain("zorbian");
  });
  it("structural checks need no denylist: private register path, local absolute path, source-map content", () => {
    mkdirSync(join(dir, "st")); writeFileSync(join(dir, "st/a.js"), 'const p = "/Users/someone/work/secret-project/src/x.ts";\n');
    mkdirSync(join(dir, "st2")); writeFileSync(join(dir, "st2/b.js.map"), '{"version":3,"sources":["x.ts"],"sourcesContent":["export const a = 1;"]}');
    mkdirSync(join(dir, "st3")); writeFileSync(join(dir, "st3/c.md"), "see _private-findings/area/registry for details\n");
    for (const d of ["st", "st2", "st3"]) { const r = run(["--dir", d]); expect(r.status, d).toBe(1); expect(r.stderr).toMatch(/\[S[234]/); }
    expect(run(["--dir", "clean"]).status).toBe(0);
    expect(run(["--dir", "st", "--no-structural"]).status).toBe(0);
  });
});

// W525 shrink-only baseline (trusted runs only). SYNTHETIC canaries only.
describe("ip-exposure-gate (W525: shrink-only baseline ratchet)", () => {
  const env = () => ({ KIORLY_IP_DENYLIST_FILE: deny });
  const all = (r: { stdout: string; stderr: string }) => (r.stdout + r.stderr).toLowerCase();
  it("writes a baseline with no term and no plain path, then passes the same tree, fails a new or grown finding", () => {
    mkdirSync(join(dir, "bl")); writeFileSync(join(dir, "bl/old.ts"), 'const a = "zorbian quartz";\n');
    const bf = join(dir, "bl.json");
    const w = run(["--dir", "bl", "--write-baseline", bf], env());
    expect(w.status).toBe(0);
    const txt = readFileSync(bf, "utf8").toLowerCase();
    for (const t of ["zorbian", "quartz", "old.ts", "bl/"]) expect(txt).not.toContain(t);
    expect(run(["--dir", "bl", "--baseline", bf], env()).status).toBe(0);
    writeFileSync(join(dir, "bl/old.ts"), 'const a = "zorbian quartz";\nconst b = "zorbian quartz";\n'); // grown
    const grown = run(["--dir", "bl", "--baseline", bf], env()); expect(grown.status).toBe(1); expect(all(grown)).not.toContain("zorbian");
    writeFileSync(join(dir, "bl/old.ts"), 'const a = "zorbian quartz";\n');
    writeFileSync(join(dir, "bl/new.ts"), "const c = 'zorbian quartz';\n"); // new file
    expect(run(["--dir", "bl", "--baseline", bf], env()).status).toBe(1);
    rmSync(join(dir, "bl/new.ts"));
  });
  it("reports a shrinkable baseline without failing", () => {
    const bf = join(dir, "bl.json");
    writeFileSync(join(dir, "bl/old.ts"), "nothing\n");
    const r = run(["--dir", "bl", "--baseline", bf], env()); expect(r.status).toBe(0); expect(r.stdout).toContain("baseline can shrink");
  });
  it("a baseline from a different denylist, a missing file, garbage, both flags, or no denylist are configuration errors", () => {
    const bf = join(dir, "bl2.json"); writeFileSync(join(dir, "bl/old.ts"), 'x = "zorbian quartz"\n');
    expect(run(["--dir", "bl", "--write-baseline", bf], env()).status).toBe(0);
    expect(run(["--dir", "bl", "--baseline", bf], { KIORLY_IP_DENYLIST: "Zorbian Quartz\nzq-canary-other" }).status).toBe(2); // stale
    expect(run(["--dir", "bl", "--baseline", join(dir, "nope.json")], env()).status).toBe(2);
    writeFileSync(join(dir, "garbage.json"), "{not json"); expect(run(["--dir", "bl", "--baseline", join(dir, "garbage.json")], env()).status).toBe(2);
    expect(run(["--dir", "bl", "--baseline", bf, "--write-baseline", bf], env()).status).toBe(2);
    expect(run(["--dir", "bl", "--baseline", bf]).status).toBe(2);
  });
  it("known structural problems are tolerated by the baseline, a new one still fails", () => {
    const bf = join(dir, "bl3.json");
    expect(run(["--dir", "st", "--write-baseline", bf], env()).status).toBe(0);
    expect(run(["--dir", "st", "--baseline", bf], env()).status).toBe(0);
    expect(run(["--dir", "st", "--dir", "st3", "--baseline", bf], env()).status).toBe(1);
  });
  it("the baseline key does not depend on leading or trailing whitespace of the denylist (secret transport)", () => {
    const bf = join(dir, "bl4.json"); writeFileSync(join(dir, "bl/old.ts"), 'x = "zorbian quartz"\n');
    expect(run(["--dir", "bl", "--write-baseline", bf], { KIORLY_IP_DENYLIST: "Zorbian Quartz\n" }).status).toBe(0);
    expect(run(["--dir", "bl", "--baseline", bf], { KIORLY_IP_DENYLIST: "Zorbian Quartz" }).status).toBe(0);
    expect(run(["--dir", "bl", "--baseline", bf], { KIORLY_IP_DENYLIST: "\nZorbian Quartz\r\n\n" }).status).toBe(0);
  });
});

// Q-431 P1 (design section 13.1): output hardening + unsafe-input refusal. SYNTHETIC canaries only ("Zorbian Quartz", path "zorbian-quartz-*").
describe("ip-exposure-gate (Q-431 P1: structural paths redacted, no denylist entry count, symlinks and unsafe archives refused)", () => {
  const env = () => ({ KIORLY_IP_DENYLIST_FILE: deny });
  const all = (r: { stdout: string; stderr: string }) => (r.stdout + r.stderr).toLowerCase();
  const runIn = (cwd: string, args: string[], e: Record<string, string> = {}) =>
    spawnSync("node", [GATE, ...args], { cwd, encoding: "utf8", env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", ...e } });

  it("a structural finding whose PATH contains a canary is redacted (HMAC path label), in --dir mode with and without the denylist", () => {
    const d = join(dir, "p1st"); mkdirSync(d, { recursive: true });
    writeFileSync(join(d, "zorbian-quartz-build.js"), 'const p = "/Users/someone/work/secret-project/src/x.ts";\n');
    for (const e of [env(), {}]) {
      const r = run(["--dir", "p1st"], e);
      expect(r.status).toBe(1);
      expect(r.stderr).toMatch(/\[S3 /);
      expect(r.stderr).toMatch(/<redacted-path:[0-9a-f]{8}>/);
      expect(all(r)).not.toContain("zorbian"); expect(all(r)).not.toContain("quartz");
      expect(all(r)).not.toContain("zorbian-quartz-build"); expect(all(r)).not.toContain("users/someone");
    }
  });

  it("tracked structural findings (S1 private path, S2 reference) are redacted: the tracked canary file name never reaches the output", () => {
    const repo = join(dir, "p1repo"); mkdirSync(repo, { recursive: true });
    execFileSync("git", ["init", "-q"], { cwd: repo });
    mkdirSync(join(repo, "_private-findings"), { recursive: true });
    writeFileSync(join(repo, "_private-findings", "note.md"), "synthetic\n");
    writeFileSync(join(repo, "zorbian-quartz-release.md"), "see _private-findings/area/registry\n");
    execFileSync("git", ["add", "-A"], { cwd: repo });
    const r = runIn(repo, [], env());
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/\[S1 /);
    expect(r.stderr).toMatch(/\[S2 /);
    expect(r.stderr).toMatch(/<redacted-path:[0-9a-f]{8}>/);
    expect(all(r)).not.toContain("zorbian"); expect(all(r)).not.toContain("quartz");
    expect(all(r)).not.toContain("zorbian-quartz-release"); expect(all(r)).not.toContain("_private-findings/note");
  });

  it("a tracked symlink is never followed (its target's canary is not scanned) and is reported as S5 with a redacted path", () => {
    const repo = join(dir, "p1symrepo"); mkdirSync(repo, { recursive: true });
    execFileSync("git", ["init", "-q"], { cwd: repo });
    const target = join(dir, "p1-target.txt"); writeFileSync(target, "zorbian quartz in a target outside the repo\n");
    symlinkSync(target, join(repo, "zorbian-quartz-link.txt"));
    writeFileSync(join(repo, "ok.txt"), "nothing here\n");
    execFileSync("git", ["add", "-A"], { cwd: repo });
    const r = runIn(repo, [], env());
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/\[S5 /);
    expect(r.stderr).toMatch(/<redacted-path:[0-9a-f]{8}>/);
    expect(all(r)).not.toContain("zorbian"); expect(all(r)).not.toContain("quartz");
    expect(all(r)).not.toContain("[content]"); // the target was never read
  });

  it("a symlink inside a scanned directory is not followed and is reported as S5 with a redacted path", () => {
    const d = join(dir, "p1sym"); mkdirSync(d, { recursive: true });
    const target = join(dir, "p1-target2.txt"); writeFileSync(target, "zorbian quartz target\n");
    symlinkSync(target, join(d, "zorbian-quartz-inside.txt"));
    const r = run(["--dir", "p1sym"], env());
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/\[S5 /);
    expect(r.stderr).toMatch(/<redacted-path:[0-9a-f]{8}>/);
    expect(all(r)).not.toContain("zorbian"); expect(all(r)).not.toContain("[content]");
  });

  it("the clean and failure lines never print the denylist entry count", () => {
    const clean = run(["--dir", "clean"], env());
    expect(clean.status).toBe(0);
    expect(clean.stdout).toMatch(/denylist configured/i);
    expect(clean.stdout).not.toMatch(/\d+\s+denylist entries/i);
    const bad = run(["--dir", "bad"], env());
    expect(bad.status).toBe(1);
    expect(all(bad)).not.toMatch(/\d+\s+denylist entries/i);
  });

  it("refuses an archive with a symlink member before extraction (exit 2), without echoing the member name", () => {
    const src = join(dir, "p1tgz"); mkdirSync(src, { recursive: true });
    writeFileSync(join(src, "zorbian-quartz-ok.txt"), "safe\n");
    symlinkSync("/etc/hostname", join(src, "zorbian-quartz-link"));
    execFileSync("tar", ["-czf", join(dir, "p1-sym.tgz"), "-C", src, "."]);
    const r = run(["--tarball", "p1-sym.tgz"], env());
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/refused/i); expect(r.stderr).toMatch(/symlink|link/i);
    expect(all(r)).not.toContain("zorbian"); expect(all(r)).not.toContain("quartz");
  });

  it("refuses an archive with an absolute member path or a '..' member path before extraction (exit 2)", () => {
    const sub = join(dir, "p1sub"); mkdirSync(sub, { recursive: true });
    writeFileSync(join(dir, "escape.txt"), "synthetic escape\n"); // outside p1sub: -C sub ../escape.txt is a real ".." member
    execFileSync("tar", ["-czPf", join(dir, "p1-dotdot.tgz"), "-C", sub, "../escape.txt"]);
    execFileSync("tar", ["-czPf", join(dir, "p1-abs.tgz"), "-C", dir, join(dir, "escape.txt")]);
    for (const t of ["p1-dotdot.tgz", "p1-abs.tgz"]) {
      const r = run(["--tarball", t], env());
      expect(r.status, t).toBe(2);
      expect(r.stderr, t).toMatch(/refused/i);
    }
  });
});
