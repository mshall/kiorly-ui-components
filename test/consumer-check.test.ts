import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sharedStrings } from "../src/strings";

describe("consumer duplicate gate", () => {
  it("known-copies.json holds sha256 hashes only", () => {
    const j = JSON.parse(readFileSync(join(process.cwd(), "scripts/known-copies.json"), "utf8"));
    expect(j.copies.length).toBeGreaterThan(10);
    for (const c of j.copies) {
      expect(c.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(Object.keys(c).sort()).toEqual(["file", "replacedBy", "sha256"]);
    }
  });
  it("passes on a clean consumer (the failing path is exercised by running it on a real product checkout, see docs/MIGRATION.md)", () => {
    const j = JSON.parse(readFileSync(join(process.cwd(), "scripts/known-copies.json"), "utf8"));
    const dir = mkdtempSync(join(tmpdir(), "kui-consumer-"));
    try {
      execFileSync("git", ["init", "-q"], { cwd: dir });
      writeFileSync(join(dir, "app.ts"), "export const x = 1;\n");
      execFileSync("git", ["add", "."], { cwd: dir });
      const run = () => spawnSync("node", [join(process.cwd(), "scripts/consumer-check.mjs"), dir], { encoding: "utf8" });
      expect(run().status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("consumer duplicate string gate", () => {
  it("fails when a locale file re-declares a shared key identically, passes when worded differently", () => {
    const dir = mkdtempSync(join(tmpdir(), "kui-consumer-"));
    try {
      execFileSync("git", ["init", "-q"], { cwd: dir });
      writeFileSync(join(dir, "en.json"), JSON.stringify({ deploy: { later: "Later" }, own: { word: "x" } }));
      execFileSync("git", ["add", "."], { cwd: dir });
      const pack = join(dir, "..", `kui-shared-${process.pid}.json`);
      writeFileSync(pack, JSON.stringify({ en: sharedStrings("en"), ar: sharedStrings("ar") }));
      const run = () => spawnSync("node", [join(process.cwd(), "scripts/consumer-check.mjs"), dir], { encoding: "utf8", env: { ...process.env, KUI_SHARED_STRINGS: pack } });
      const r = run();
      expect(r.status).toBe(1);
      expect(r.stderr).toContain('"deploy.later"');
      writeFileSync(join(dir, "en.json"), JSON.stringify({ deploy: { later: "Not now" } }));
      expect(run().status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("consumer theme override gate", () => {
  it("fails an override that breaks AA and passes a safe one", () => {
    const dir = mkdtempSync(join(tmpdir(), "kui-consumer-"));
    try {
      execFileSync("git", ["init", "-q"], { cwd: dir });
      const run = () => spawnSync("node", [join(process.cwd(), "scripts/consumer-check.mjs"), dir], { encoding: "utf8" });
      writeFileSync(join(dir, "kiorly-theme.json"), JSON.stringify({ light: { "kx-text-muted": "#B0B8C4" } }));
      execFileSync("git", ["add", "."], { cwd: dir });
      const r = run();
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("override breaks contrast");
      writeFileSync(join(dir, "kiorly-theme.json"), JSON.stringify({ light: { "kx-text-muted": "#4B5563" }, dark: { "kx-text-muted": "#C8D0E4" } }));
      expect(run().status).toBe(0);
      writeFileSync(join(dir, "kiorly-theme.json"), JSON.stringify({ light: { "kx-text-muted": "var(--x)" } }));
      expect(run().status).toBe(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
