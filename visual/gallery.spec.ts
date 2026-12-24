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
