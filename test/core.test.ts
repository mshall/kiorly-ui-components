import { describe, expect, it } from "vitest";
import { applyTheme, cx, directionFor, isRtlLanguage, registerRtlLanguage } from "../src/core";

describe("core", () => {
  it("cx drops falsy values", () => expect(cx("a", false, null, undefined, 0, "b")).toBe("a b"));
  it("detects right-to-left languages in every common spelling", () => {
    for (const l of ["ar", "ar-EG", "AR_eg", "he", "fa-IR", "ur"]) expect(isRtlLanguage(l), l).toBe(true);
    for (const l of ["en", "en-US", "fr", "", null, undefined]) expect(isRtlLanguage(l), String(l)).toBe(false);
    expect(directionFor("ar")).toBe("rtl");
    expect(directionFor("en")).toBe("ltr");
  });
  it("registerRtlLanguage extends the list", () => {
    expect(isRtlLanguage("xx")).toBe(false);
    registerRtlLanguage("XX-Latn");
    expect(isRtlLanguage("xx")).toBe(true);
  });
  it("applyTheme sets and restores the root attributes", () => {
    const el = document.createElement("div");
    el.setAttribute("dir", "ltr");
    const restore = applyTheme(el, { theme: "dark", lang: "ar", product: "clinic" });
    expect(el.getAttribute("data-theme")).toBe("dark");
    expect(el.getAttribute("dir")).toBe("rtl");
    expect(el.getAttribute("lang")).toBe("ar");
    expect(el.getAttribute("data-kiorly-product")).toBe("clinic");
    restore();
    expect(el.getAttribute("dir")).toBe("ltr");
    expect(el.hasAttribute("data-theme")).toBe(false);
    expect(el.hasAttribute("data-kiorly-product")).toBe(false);
  });
});
