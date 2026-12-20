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
});
