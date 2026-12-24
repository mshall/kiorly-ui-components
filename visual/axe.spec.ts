import { expect, test } from "@playwright/test";
import { runAxe } from "./lib/axe";
import { closeDialog } from "./lib/dialog";
import { SECTIONS } from "./lib/sections";
import known from "./axe-known.json" with { type: "json" };

// The gallery is a harness, not a page: page-level rules (one main landmark, one h1, content inside landmarks) do not apply to it.
const HARNESS_RULES = new Set(["region", "landmark-one-main", "page-has-heading-one"]);
type V = { id: string; nodes: string[] };
const check = (violations: V[], theme: string) => {
  const open = violations.filter((v) => !HARNESS_RULES.has(v.id));
  const exempt = known.defects.filter((d) => d.themes.includes(theme));
  const unexpected = open.filter((v) => !exempt.some((d) => d.id === v.id && v.nodes.length === 1 && v.nodes[0] === d.node));
  const stale = exempt.filter((d) => !open.some((v) => v.id === d.id && v.nodes.includes(d.node)));
  return { unexpected, stale }; // both must be empty: a new violation fails, and so does a fixed defect that is still listed
};

// Real-browser axe with colour contrast and target size on the gallery: 3 viewports (projects) x LTR/RTL x light/dark = 12 page runs plus 12 dialog runs
// (about 5 s). Zero violations is "no regression found in the gallery", not proof of WCAG 2.2 AA (that also needs a manual review).
// The open modal dialog makes the page behind it inert (axe then skips contrast there), so the page is checked with the dialog closed and the dialog on its own.
for (const dir of ["ltr", "rtl"]) {
  for (const theme of ["light", "dark"]) {
    test(`axe (contrast, target size) page ${dir} ${theme}`, async ({ page }) => {
      await page.goto(`http://localhost:4173/?dir=${dir}&theme=${theme}`);
      await page.locator("#buttons").waitFor();
      await closeDialog(page);
      const r = check(await runAxe(page), theme);
      expect(r.unexpected).toEqual([]);
      expect(r.stale, "fixed defect still listed in visual/axe-known.json: delete the entry").toEqual([]);
    });
    test(`axe (contrast, target size) dialog ${dir} ${theme}`, async ({ page }) => {
      await page.goto(`http://localhost:4173/?dir=${dir}&theme=${theme}`);
      await page.locator("dialog[open]").waitFor();
      expect((await runAxe(page, "dialog")).filter((v: V) => !HARNESS_RULES.has(v.id))).toEqual([]);
    });
  }
}

// Every screenshotted section is part of the page run above: it must be present, rendered and not hidden, otherwise a section could silently drop out of the axe check.
for (const id of SECTIONS) {
  test(`axe page run covers section ${id}`, async ({ page }) => {
    await page.goto("http://localhost:4173/?dir=ltr&theme=light");
    await page.locator(`#${id}`).waitFor();
    await closeDialog(page);
    const box = await page.locator(`#${id}`).boundingBox();
    expect(box && box.width > 0 && box.height > 0, `section #${id} has no rendered box`).toBe(true);
    const nodes = await page.evaluate((i) => document.querySelectorAll(`#${i} *`).length, id);
    expect(nodes).toBeGreaterThan(0);
  });
}

// The check must not be vacuous: a seeded low-contrast element and a 10 px target have to be reported.
test("axe reports a seeded contrast and target-size failure", async ({ page }) => {
  await page.goto("http://localhost:4173/?dir=ltr&theme=light");
  await page.locator("#buttons").waitFor();
  await closeDialog(page);
  await page.evaluate(() => {
    const p = document.createElement("p");
    p.setAttribute("style", "color:#ccc;background:#fff;margin:0");
    p.textContent = "Low contrast text";
    document.body.append(p);
    for (const n of ["a", "b"]) { // two adjacent 10 px targets: smaller than 24 px with no clear space (a lone small target passes the spacing exception)
      const b = document.createElement("button");
      b.setAttribute("style", "width:10px;height:10px;padding:0;margin:0;display:inline-block");
      b.setAttribute("aria-label", `tiny ${n}`);
      document.body.append(b);
    }
  });
  const ids = (await runAxe(page)).map((v: V) => v.id);
  expect(ids).toContain("color-contrast");
  expect(ids).toContain("target-size");
});
