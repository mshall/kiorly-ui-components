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

for (const dir of ["ltr", "rtl"]) {
  for (const theme of ["light", "dark"]) {
    test(`dialog ${dir} ${theme}`, async ({ page }) => {
      await page.goto(`http://localhost:4173/?dir=${dir}&theme=${theme}&dialog=1`);
      await page.locator("dialog[open]").waitFor();
      await expect(page).toHaveScreenshot(`dialog-${dir}-${theme}.png`);
    });
  }
}
// Guard: a section must show the real page surface, never a backdrop wash (fails loudly if a modal leaks into the default page).
test("default gallery has no open modal", async ({ page }) => {
  await page.goto("http://localhost:4173/?dir=ltr&theme=light");
  await page.locator("#buttons").waitFor();
  expect(await page.locator("dialog[open]").count()).toBe(0);
});
