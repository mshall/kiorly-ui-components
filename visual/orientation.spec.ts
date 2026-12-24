import { expect, test } from "@playwright/test";
import { orientationDiff, orientationSnapshot } from "./lib/orientation";

// Clinical laterality and imaging orientation are never mirrored in RTL. The fixture places tagged content in the slots of the shared components
// (AppShell rail, Button, StatusPill, EmptyState, TextField label, Dialog) and in an imaging viewport; the LTR and RTL renders must be identical for it.
const load = async (page: import("@playwright/test").Page, dir: string, bad = false) => {
  await page.goto(`http://localhost:4173/orientation.html?dir=${dir}${bad ? "&bad=1" : ""}`);
  await page.locator("[data-clinical-orientation]").first().waitFor({ state: "attached" });
  return orientationSnapshot(page);
};

test("tagged clinical content is not mirrored, rotated or re-ordered in RTL", async ({ page }) => {
  const ltr = await load(page, "ltr");
  const rtl = await load(page, "rtl");
  expect(ltr.length).toBeGreaterThanOrEqual(7); // every slot and the viewport are really present
  expect(orientationDiff(ltr, rtl)).toEqual([]);
});

test("the guard is not vacuous: a tagged element that is flipped in RTL is reported", async ({ page }) => {
  const ltr = await load(page, "ltr", true);
  const rtl = await load(page, "rtl", true);
  const problems = orientationDiff(ltr, rtl);
  expect(problems.some((p) => p.startsWith("seeded-flip:") && p.includes("mirrored in RTL"))).toBe(true);
  expect(problems.filter((p) => !p.startsWith("seeded-flip:"))).toEqual([]);
});
