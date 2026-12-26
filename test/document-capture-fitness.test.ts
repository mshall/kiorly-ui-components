/**
 * Architecture fitness (W359 / DC-11, adopted by W583-D2): no NEW document camera, scanner, picker or canvas image encoder
 * outside the shared Document Capture SDK (@kiorly/document-capture). The engine is the canonical Clinic file
 * `scripts/ci/document-capture-fitness.mjs`, copied byte for byte and pinned by SHA-256 below, so drift is a red test,
 * not a silent fork. Rule, allowlist and adoption/update procedure: Clinic `_docs/document-capture/FITNESS_RULE.md`.
 * Runs in the existing `npm run test:unit` (vitest) of the `unit` CI job; no new required-check name.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const ROOT = process.cwd();
const script = resolve(ROOT, "scripts", "ci", "document-capture-fitness.mjs");
const configFile = resolve(ROOT, "scripts", "ci", "document-capture-fitness.config.json");
const allowlistFile = resolve(ROOT, "scripts", "ci", "document-capture-allowlist.json");
/** SHA-256 of Clinic origin/main `scripts/ci/document-capture-fitness.mjs` (canonical copy c443becf...9ac7b). */
const ENGINE_SHA256 = "c443becfe6945a8c6856a31e36d4facc88fe32a838a1a5a03cdf0b5a0989ac7b";
const TODAY = "2026-12-26";

type Entry = { id: string; file: string; signals: Record<string, number>; class: string; owner: string; expiry: string | null; expiryRef: string };
const run = (args: string[]) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });

describe("document capture fitness rule", () => {
  it("vendored engine is identical to the canonical Clinic copy (pinned SHA-256)", () => {
    expect(createHash("sha256").update(readFileSync(script)).digest("hex")).toBe(ENGINE_SHA256);
  });

  it("the real tree has no unauthorised capture implementation, stale or expired allowlist entry", () => {
    const r = run(["--repo", ROOT]);
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/document-capture-fitness: \d+ files scanned, \d+ allowlist entries/);
    expect(r.stdout).toContain("document-capture-fitness: ok");
  });

  it("allowlist rows carry an owner and a reason, with exact files and no wildcards", () => {
    const a = JSON.parse(readFileSync(allowlistFile, "utf8")) as { entries: Entry[] };
    expect(a.entries.length).toBeGreaterThan(0);
    for (const e of a.entries) {
      expect(typeof e.owner).toBe("string");
      expect(e.owner.length).toBeGreaterThan(0);
      expect(typeof e.expiryRef).toBe("string");
      expect(e.expiryRef.length).toBeGreaterThan(0);
      expect(String(e.file)).not.toMatch(/[*?{}[\]]/);
      if (e.class === "MIGRATE_TO_SDK") expect(String(e.expiry)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  describe("mutation proofs on a scratch tree (real config and real allowlist)", () => {
    let dir = "";
    const real = JSON.parse(readFileSync(allowlistFile, "utf8")) as { entries: Entry[] };
    const config = JSON.parse(readFileSync(configFile, "utf8")) as { roots: string[] };
    const go = () => run(["--repo", dir, "--today", TODAY]);
    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), "dcfit-ui-"));
      for (const r of config.roots) mkdirSync(join(dir, r), { recursive: true });
      for (const e of real.entries) {
        mkdirSync(join(dir, dirname(e.file)), { recursive: true });
        cpSync(join(ROOT, e.file), join(dir, e.file));
      }
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    it("scratch copy of the scanned files with the real allowlist passes", () => {
      const r = go();
      expect(r.status).toBe(0);
      expect(r.stdout).toContain("document-capture-fitness: ok");
    });

    it('fails on a type="file" input added in a new file with the documented message', () => {
      mkdirSync(join(dir, "src/react"), { recursive: true });
      writeFileSync(join(dir, "src/react/NewCapture.tsx"), 'export const NewCapture = () => <input type="file" accept="application/pdf" />;\n');
      const r = go();
      expect(r.status).toBe(1);
      expect(r.stderr).toMatch(/NEW unauthorised document capture implementation: src\/react\/NewCapture\.tsx \(FILE_INPUT x1, line 1\)/);
    });

    it("fails when the counted site is deleted without lowering its allowlist row", () => {
      const rel = "src/react/FileField.tsx";
      const before = readFileSync(join(dir, rel), "utf8");
      // replaceAll: the first textual occurrence is the JSDoc comment, which the engine strips; the counted site is the JSX attribute.
      const after = before.replaceAll('type="file"', 'type="text"');
      expect(after).not.toBe(before);
      writeFileSync(join(dir, rel), after);
      const r = go();
      expect(r.status).toBe(1);
      expect(r.stderr).toMatch(/stale allowlist entry UI-01: src\/react\/FileField\.tsx has no capture sites any more, delete the entry \(ratchet\)/);
    });

    it("fails when a new capture site is added to an allowlisted file", () => {
      const rel = "src/react/FileField.tsx";
      writeFileSync(join(dir, rel), `${readFileSync(join(dir, rel), "utf8")}\nconst extra = <input type="file" accept="application/pdf" />;\n`);
      const r = go();
      expect(r.status).toBe(1);
      expect(r.stderr).toMatch(/NEW capture site in allowlisted file src\/react\/FileField\.tsx: FILE_INPUT 2 found, 1 allowed \(entry UI-01, line 67,\d+\)\./);
    });
  });
});
