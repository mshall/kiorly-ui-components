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

  describe("documentation-only change detection (W259)", () => {
    const docs = { result: "success", outputs: { code: "false" } };
    const code = { result: "success", outputs: { code: "true" } };
    it("accepts skipped gates only when changes succeeded with code=false", () => {
      expect(evaluate({ changes: docs, a: { result: "skipped" }, b: ok }).ok).toBe(true);
    });
    it("still fails a skipped gate when the change touched code", () => {
      expect(evaluate({ changes: code, a: { result: "skipped" }, b: ok }).ok).toBe(false);
    });
    it("fails when changes failed, was cancelled or has no readable output (never trust a skip then)", () => {
      for (const c of [{ result: "failure", outputs: { code: "false" } }, { result: "cancelled" }, { result: "success" }, { result: "success", outputs: {} }]) {
        expect(evaluate({ changes: c, a: { result: "skipped" }, b: ok }).ok).toBe(false);
      }
    });
    it("still fails a failed or cancelled gate on a documentation-only change", () => {
      for (const bad of ["failure", "cancelled"]) expect(evaluate({ changes: docs, a: { result: bad }, b: ok }).ok).toBe(false);
    });
    it("never accepts a skipped changes job", () => {
      expect(evaluate({ changes: { result: "skipped", outputs: { code: "false" } }, a: ok }).ok).toBe(false);
    });
  });
});
