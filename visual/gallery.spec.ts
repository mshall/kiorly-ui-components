import { expect, test } from "@playwright/test";

const sections = ["buttons", "pills", "states", "fields", "slots", "signin"];
for (const dir of ["ltr", "rtl"]) {
  for (const theme of ["light", "dark"]) {
    test.describe(`${dir} ${theme}`, () => {
      for (const id of sections) {
        test(id, async ({ page }) => {
          await page.goto(`http://localhost:4173/?dir=${dir}&theme=${theme}`);
          await page.locator(`#${id}`).waitFor();
          await expect(page.locator(`#${id}`)).toHaveScreenshot(`${id}-${dir}-${theme}.png`);
        });
      }
    });
  }
}
