import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
import { evaluate } from "../scripts/ci-required.mjs";

describe("ci-required aggregate", () => {
  const ok = { result: "success" };
  it("passes only when every job succeeded", () => expect(evaluate({ a: ok, b: ok }).ok).toBe(true));
  for (const bad of ["failure", "cancelled", "skipped"]) {
    it(`fails on a ${bad} job`, () => expect(evaluate({ a: ok, b: { result: bad } }).ok).toBe(false));
  }
  it("fails when there is nothing to aggregate or a result is missing", () => {
    expect(evaluate({}).ok).toBe(false);
    expect(evaluate(undefined).ok).toBe(false);
    expect(evaluate({ a: ok, b: {} }).ok).toBe(false);
  });

  describe("docs-only skips (change detection)", () => {
    const changes = (result: string, code?: string) => ({ result, outputs: { code } });
    const skip = { result: "skipped" };
    it("accepts skips only when changes succeeded and classified docs-only", () => {
      expect(evaluate({ changes: changes("success", "false"), a: skip, b: ok }).ok).toBe(true);
    });
    it("rejects skips when the change is code", () => expect(evaluate({ changes: changes("success", "true"), a: skip, b: ok }).ok).toBe(false));
    it("rejects skips when changes failed, was cancelled, skipped or unclassified", () => {
      for (const c of [changes("failure", "false"), changes("cancelled", "false"), changes("skipped", "false"), changes("success", ""), changes("success", undefined)]) {
        expect(evaluate({ changes: c, a: skip, b: ok }).ok).toBe(false);
      }
      expect(evaluate({ a: skip, b: ok }).ok).toBe(false);
    });
    it("still fails on a failed or cancelled job in a docs-only run", () => {
      expect(evaluate({ changes: changes("success", "false"), a: { result: "failure" }, b: skip }).ok).toBe(false);
      expect(evaluate({ changes: changes("success", "false"), a: { result: "cancelled" } }).ok).toBe(false);
    });
  });
});
