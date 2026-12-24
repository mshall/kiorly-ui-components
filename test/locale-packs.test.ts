import { describe, expect, it } from "vitest";
import { directionFor } from "../src/core";
import { en } from "../src/strings/packs";
import { fr } from "../src/strings/packs-fr";
import { es } from "../src/strings/packs-es";
import { createTranslate, optInLocale, optInLocales, reviewManifest, reviewStatusOf, shippablePack, sharedStrings } from "../src/strings";

const enKeys = Object.keys(en).sort();
const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

describe.each([["fr", fr], ["es", es]] as const)("%s pack", (lang, pack) => {
  it("has exactly the en keys (fails on a missing or an extra key)", () => {
    const keys = Object.keys(pack).sort();
    expect(enKeys.filter((k) => !keys.includes(k)), "missing keys").toEqual([]);
    expect(keys.filter((k) => !enKeys.includes(k)), "extra keys").toEqual([]);
  });
  it("keeps placeholders and has no empty value", () => {
    for (const k of enKeys) {
      expect(pack[k as keyof typeof pack], k).toBeTruthy();
      expect(placeholders(pack[k as keyof typeof pack]), k).toEqual(placeholders(en[k as keyof typeof en]));
    }
  });
  it("review manifest: every key in exactly one group, all UNREVIEWED, reviewer PENDING_ASSIGNMENT", () => {
    const entries = reviewManifest.entries.filter((e) => e.locale === lang);
    const all = entries.flatMap((e) => e.keys);
    expect([...all].sort()).toEqual(enKeys);
    expect(new Set(all).size).toBe(all.length);
    for (const e of entries) {
      expect(e.status).toBe("UNREVIEWED");
      expect(e.reviewer).toBe("PENDING_ASSIGNMENT");
    }
  });
  it("GATED keys keep the English text while unreviewed; ungated keys are translated", () => {
    for (const e of reviewManifest.entries.filter((x) => x.locale === lang)) {
      expect(e.translation).toBe(e.gated ? "EN_FALLBACK" : "MACHINE_DRAFT");
      if (e.gated) {
        expect(e.requiredReviewers?.length).toBeGreaterThan(1);
        for (const k of e.keys) expect(pack[k as keyof typeof pack], k).toBe(en[k as keyof typeof en]);
      }
    }
  });
  it("LTR: direction untouched", () => { expect(directionFor(lang)).toBe("ltr"); });
});

describe("opt-in behaviour", () => {
  it("the manifest covers only the opt-in locales", () => {
    expect([...new Set(reviewManifest.entries.map((e) => e.locale))].sort()).toEqual([...optInLocales()].sort());
  });
  it("GATED keys are the agreed list", () => {
    const gated = reviewManifest.entries.filter((e) => e.locale === "fr" && e.gated).flatMap((e) => e.keys).sort();
    expect(gated).toEqual(["deploy.unsaved", "signIn.error.BAD_CREDENTIALS", "signIn.error.DEFAULT", "signIn.error.LOCAL_LOGIN_DISABLED", "signIn.error.MFA_REQUIRED", "signIn.error.ORGANISATION_REQUIRED", "signIn.error.PASSPORT_NOT_LINKED", "signIn.error.PASSPORT_REQUIRED_FOR_ROLE", "signIn.error.RATE_LIMITED", "signIn.passportHint"].sort());
  });
  it("no default change: fr and es still fall back to English until a consumer opts in", () => {
    expect(sharedStrings("fr")["common.close"]).toBe("Close");
    expect(createTranslate("es")("common.close")).toBe("Close");
  });
  it("shippablePack: empty by default (nothing approved), never contains GATED keys", () => {
    expect(shippablePack("fr")).toEqual({});
    const p = shippablePack("es", { allowUnreviewed: true });
    expect(p["common.close"]).toBe("Cerrar");
    expect(p["signIn.error.RATE_LIMITED"]).toBeUndefined();
    expect(p["deploy.unsaved"]).toBeUndefined();
    expect(shippablePack("de", { allowUnreviewed: true })).toEqual({});
  });
  it("reviewStatusOf reports status and gating per key", () => {
    expect(reviewStatusOf("fr-CA", "common.save")).toMatchObject({ status: "UNREVIEWED", gated: false, reviewer: "PENDING_ASSIGNMENT" });
    expect(reviewStatusOf("es", "deploy.unsaved")?.gated).toBe(true);
    expect(reviewStatusOf("ar", "common.save")).toBeUndefined();
  });
  it("optInLocale registers the non-gated pack; gated keys stay English", () => {
    expect(optInLocale("fr")).toBe(0);
    expect(optInLocale("fr", { allowUnreviewed: true })).toBeGreaterThan(60);
    const t = createTranslate("fr-FR");
    expect(t("common.save")).toBe("Enregistrer");
    expect(t("signIn.error.MFA_REQUIRED")).toBe(en["signIn.error.MFA_REQUIRED"]);
    expect(createTranslate("fr", { "common.save": "Sauver" })("common.save")).toBe("Sauver");
  });
});
