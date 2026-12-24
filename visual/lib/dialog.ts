import type { Page } from "@playwright/test";

// The gallery renders `<Dialog open>` on top of every section. A native modal dialog makes the page behind it inert, so axe skips contrast and target-size
// there and element screenshots would include the backdrop. Specs therefore close the native dialog before checking a section and reopen it for the
// dialog's own check (W259, DS-10 handled in the spec so gallery/main.tsx stays untouched).
export const closeDialog = (page: Page) => page.evaluate(() => (document.querySelector("dialog") as HTMLDialogElement | null)?.close());
export const openDialog = (page: Page) => page.evaluate(() => { const d = document.querySelector("dialog") as HTMLDialogElement | null; if (d && !d.open) d.showModal(); });
