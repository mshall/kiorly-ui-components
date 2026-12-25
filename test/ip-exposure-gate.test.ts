// Red-first tests for scripts/ip-exposure-gate.mjs with SYNTHETIC terms only (never a real private term).
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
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
