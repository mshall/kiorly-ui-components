import { describe, expect, it } from "vitest";
import { digitsOnly, toWesternDigits, westernLocale } from "../src/i18n";

describe("i18n", () => {
  it("converts Arabic-Indic and Persian digits and leaves everything else", () => {
    expect(toWesternDigits("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
    expect(toWesternDigits("۰۱۲۳۴۵۶۷۸۹")).toBe("0123456789");
    expect(toWesternDigits("+٢٠ 100-abc")).toBe("+20 100-abc");
    expect(toWesternDigits("")).toBe("");
  });
  it("digitsOnly strips formatting after conversion", () => expect(digitsOnly("+٢٠ (100) 123")).toBe("20100123"));
  it("westernLocale forces latin numerals for Arabic locales only", () => {
    expect(westernLocale("ar-EG")).toBe("ar-EG-u-nu-latn");
    expect(westernLocale("ar-EG-u-ca-gregory")).toBe("ar-EG-u-ca-gregory-nu-latn");
    expect(westernLocale("ar-EG-u-nu-arab")).toBe("ar-EG-u-nu-arab");
    expect(westernLocale("en-US")).toBe("en-US");
    expect(westernLocale("ar", { numberingSystem: "arab" })).toBe("ar");
  });
  it("an explicit user choice on the root wins", () => {
    document.documentElement.dataset.numerals = "arab";
    expect(westernLocale("ar-EG")).toBe("ar-EG");
    delete document.documentElement.dataset.numerals;
  });
});
