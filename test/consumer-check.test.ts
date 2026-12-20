import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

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
