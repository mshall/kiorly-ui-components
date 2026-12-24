import { expect, test } from "@playwright/test";

// Minimal Windows high-contrast support check (W259, DS-14). With `forced-colors: active` the browser replaces author colours, so anything that is only a
// background or box-shadow disappears. What must survive: a focus indicator on every focusable control, and a visible boundary on form controls and pills.
// Known gaps that this spec does NOT assert (reported in docs/HIGH-CONTRAST.md): no @media (forced-colors) or (prefers-contrast) rules exist yet, the selected
// slot is shown by background and weight, the command-palette selection by background only. Fixing them is a src/ change.
const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';
for (const [name, media] of [["forced-colors", { forcedColors: "active" as const }], ["prefers-contrast more", { contrast: "more" as const }]]) {
  test.describe(name, () => {
    test("every focusable control keeps a focus outline", async ({ page }) => {
      await page.emulateMedia(media);
      await page.goto("http://localhost:4173/?dir=ltr&theme=light");
      await page.locator("#buttons").waitFor();
      await page.evaluate(() => (document.querySelector("dialog") as HTMLDialogElement | null)?.close());
      const targets = page.locator(FOCUSABLE);
      const n = await targets.count();
      expect(n).toBeGreaterThanOrEqual(10);
      const bad: string[] = [];
      for (let i = 0; i < n; i++) {
        const el = targets.nth(i);
        if (!(await el.isVisible())) continue;
        await el.focus();
        const r = await el.evaluate((e) => { const c = getComputedStyle(e); return { fv: e.matches(":focus-visible"), style: c.outlineStyle, width: parseFloat(c.outlineWidth), tag: `${e.tagName.toLowerCase()}.${(e.getAttribute("class") ?? "").split(" ")[0]}` }; });
        if (r.fv && (r.style === "none" || r.width < 2)) bad.push(`${r.tag}: outline ${r.style} ${r.width}px`);
      }
      expect(bad).toEqual([]);
    });

    test("form controls and pills keep a boundary", async ({ page }) => {
      await page.emulateMedia(media);
      await page.goto("http://localhost:4173/?dir=ltr&theme=light");
      await page.locator("#fields").waitFor();
      await page.evaluate(() => (document.querySelector("dialog") as HTMLDialogElement | null)?.close());
      const missing = await page.evaluate(() => {
        const hasBorder = (e: Element) => { const c = getComputedStyle(e); return c.borderStyle !== "none" && parseFloat(c.borderWidth) > 0; };
        const out: string[] = [];
        for (const e of Array.from(document.querySelectorAll("#fields input, #fields select, #fields textarea, .kui-pill"))) {
          if ((e as HTMLInputElement).type === "file" || (e as HTMLInputElement).type === "hidden") continue;
          let ok = hasBorder(e);
          for (let p = e.parentElement, i = 0; !ok && p && i < 3; p = p.parentElement, i++) ok = hasBorder(p);
          if (!ok) out.push(`${e.tagName.toLowerCase()}.${(e.getAttribute("class") ?? "").split(" ")[0]}`);
        }
        return out;
      });
      expect(missing).toEqual([]);
    });
  });
}
