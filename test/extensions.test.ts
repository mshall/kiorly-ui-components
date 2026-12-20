import { describe, expect, it } from "vitest";
import { createRegistry } from "../src/extensions";
import { isRtlLanguage } from "../src/core";

describe("extension registry", () => {
  it("maps product status codes to tones, case-insensitively, with a fallback", () => {
    const r = createRegistry().use({ name: "clinic.appointments", statusTones: { CONFIRMED: "success", no_show: "danger" } });
    expect(r.tone("confirmed")).toBe("success");
    expect(r.tone("NO_SHOW")).toBe("danger");
    expect(r.tone("unknown")).toBe("neutral");
    expect(r.tone(undefined, "info")).toBe("info");
  });
  it("requires namespaced unique plugin names", () => {
    const r = createRegistry();
    expect(() => r.use({ name: "clinic" })).toThrow(/namespaced/);
    r.use({ name: "clinic.a" });
    expect(() => r.use({ name: "clinic.a" })).toThrow(/already registered/);
    expect(r.plugins()).toEqual(["clinic.a"]);
  });
  it("never lets a plugin redefine a built-in variant or another plugin's entry", () => {
    const r = createRegistry();
    expect(() => r.use({ name: "x.one", variants: { Button: { primary: {} } } })).toThrow(/built in/);
    r.use({ name: "x.two", variants: { Button: { pulse: { className: "p" } } }, statusTones: { A: "info" } });
    expect(() => r.use({ name: "y.two", variants: { Button: { pulse: {} } } })).toThrow(/already registered/);
    expect(() => r.use({ name: "y.three", statusTones: { A: "danger" } })).toThrow(/already mapped/);
    expect(r.variant("Button", "pulse")?.className).toBe("p");
  });
  it("merges defaults and adds rtl languages", () => {
    const r = createRegistry().use({ name: "a.b", defaults: { Button: { size: "lg" } }, rtlLanguages: ["zz"] }).use({ name: "a.c", defaults: { Button: { fullWidth: true } } });
    expect(r.defaults("Button")).toEqual({ size: "lg", fullWidth: true });
    expect(r.defaults("TextField")).toEqual({});
    expect(isRtlLanguage("zz-Arab")).toBe(true);
  });
});
