import { expect, test } from "@playwright/test";
import { closeDialog, openDialog } from "./lib/dialog";

const sections = ["buttons", "pills", "states", "fields", "slots", "signin"];
for (const dir of ["ltr", "rtl"]) {
  for (const theme of ["light", "dark"]) {
    test.describe(`${dir} ${theme}`, () => {
      for (const id of sections) {
        test(id, async ({ page }) => {
          await page.goto(`http://localhost:4173/?dir=${dir}&theme=${theme}`);
          await page.locator(`#${id}`).waitFor();
          await closeDialog(page); // the open modal would dim and cover the section
          // Isolate the section: layout heights are fractional, so a section added above this one (a new component) would shift its pixel offset and
          // change the rounded screenshot size by 1 px. With every other section hidden the offset is always 0 and baselines do not depend on page order.
          await page.addStyleTag({ content: `[data-vr]:not(#${id}){display:none!important}` });
          await expect(page.locator(`#${id}`)).toHaveScreenshot(`${id}-${dir}-${theme}.png`);
        });
      }
      test("dialog", async ({ page }) => {
        await page.goto(`http://localhost:4173/?dir=${dir}&theme=${theme}`);
        await page.locator("dialog[open]").waitFor();
        await expect(page.locator("dialog")).toHaveScreenshot(`dialog-${dir}-${theme}.png`);
      });
    });
  }
}
