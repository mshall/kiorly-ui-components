import type { Page } from "@playwright/test";

// Clinical-orientation guard (W259, DS-11). For every element tagged `data-clinical-orientation` it records what could mirror, rotate or re-order it:
// the direction and writing mode of the element and the accumulated transform (matrix, `scale`, `rotate`, `translate`) of the element and all its ancestors.
// A shared component that flips tagged content in RTL makes the LTR and RTL snapshots differ.
export interface OrientationSnapshot { id: string; direction: string; writingMode: string; mirrored: boolean; chain: string[] }

export async function orientationSnapshot(page: Page): Promise<OrientationSnapshot[]> {
  return page.evaluate(() => {
    const out: { id: string; direction: string; writingMode: string; mirrored: boolean; chain: string[] }[] = [];
    for (const el of Array.from(document.querySelectorAll("[data-clinical-orientation]"))) {
      const chain: string[] = [];
      let mirrored = false;
      for (let n: Element | null = el; n; n = n.parentElement) {
        const cs = getComputedStyle(n);
        const parts = [cs.transform, cs.scale, cs.rotate, cs.translate].map((v) => (v && v !== "none" ? v : "none"));
        if (parts.some((v) => v !== "none")) chain.push(`${n.tagName.toLowerCase()}${n.className && typeof n.className === "string" ? "." + n.className.split(" ")[0] : ""}: ${parts.join(" | ")}`);
        const m = cs.transform !== "none" ? new DOMMatrixReadOnly(cs.transform) : null;
        if (m && m.a * m.d - m.b * m.c < 0) mirrored = true; // negative determinant = a reflection
        if (cs.scale !== "none" && cs.scale.split(" ").some((x) => parseFloat(x) < 0)) mirrored = true;
      }
      const cs = getComputedStyle(el);
      out.push({ id: el.getAttribute("data-clinical-orientation") ?? "", direction: cs.direction, writingMode: cs.writingMode, mirrored, chain });
    }
    return out;
  });
}

/** Differences between the LTR and RTL snapshots of the same fixture; empty means orientation is identical in both directions. */
export function orientationDiff(ltr: OrientationSnapshot[], rtl: OrientationSnapshot[]): string[] {
  const problems: string[] = [];
  for (const a of ltr) {
    const b = rtl.find((x) => x.id === a.id);
    if (!b) { problems.push(`${a.id}: missing in RTL`); continue; }
    if (a.direction !== b.direction) problems.push(`${a.id}: direction ${a.direction} -> ${b.direction}`);
    if (a.writingMode !== b.writingMode) problems.push(`${a.id}: writing-mode ${a.writingMode} -> ${b.writingMode}`);
    if (b.mirrored) problems.push(`${a.id}: mirrored in RTL (${b.chain.join("; ")})`);
    if (a.chain.join(";") !== b.chain.join(";")) problems.push(`${a.id}: transform chain differs (LTR [${a.chain.join("; ")}] RTL [${b.chain.join("; ")}])`);
  }
  return problems;
}
