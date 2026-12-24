import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { Page } from "@playwright/test";

// Browser axe (W259, DS-02): runs axe-core inside Chromium against the gallery, WITH the rules jsdom cannot evaluate (`color-contrast`, `target-size`).
// The jsdom test in test/a11y keeps contrast off; this run sits beside it and does not replace it.
const axeSource = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
export const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"];

/** `include` limits the run to one element (used for the open modal dialog, which makes the rest of the page inert). */
export async function runAxe(page: Page, include?: string) {
  await page.addScriptTag({ content: axeSource });
  return page.evaluate(async ({ tags, include }) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const res = await (window as any).axe.run(include ? { include: [[include]] } : document, { runOnly: { type: "tag", values: tags } });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return res.violations.map((v: any) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n: any) => n.target.join(" ")).slice(0, 5), count: v.nodes.length }));
  }, { tags: AXE_TAGS, include });
}
