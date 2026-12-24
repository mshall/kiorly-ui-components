// After tsup: put the CSS and the generated Tailwind preset next to the JS so the exports map points at one folder.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
mkdirSync("dist", { recursive: true });
copyFileSync("src/generated/tokens.css", "dist/tokens.css");
copyFileSync("src/generated/shadcn-bridge.css", "dist/shadcn-bridge.css");
copyFileSync("src/generated/tailwind-preset.cjs", "dist/tailwind-preset.cjs");
copyFileSync("src/generated/cards.css", "dist/cards.css");
copyFileSync("src/styles/paper.css", "dist/paper.css");
copyFileSync("src/styles/shell.css", "dist/shell.css");
// framework-free bundle for static pages (Dental, Radiology, Account site): same files, product-neutral names, no build step on the consumer side
mkdirSync("dist/static", { recursive: true });
copyFileSync("src/generated/tokens.css", "dist/static/kiorly-tokens.css");
copyFileSync("src/generated/cards.css", "dist/static/kiorly-cards.css");
for (const f of readdirSync("src/static")) copyFileSync(`src/static/${f}`, `dist/static/${f}`);
copyFileSync("src/styles/components.css", "dist/static/kiorly-ui.css");
// styles.css = layer declaration + component CSS (tokens.css stays separate: import it once per app, before styles.css).
writeFileSync("dist/styles.css", readFileSync("src/styles/components.css", "utf8"));
copyFileSync("src/strings/review-status.json", "dist/review-status.json");
console.log("assets copied");

// Shared wording as JSON (for the consumer duplicate-key check): { en: {key: text}, ar: {...} }
{
  const { sharedStrings } = await import(new URL("../dist/strings.js", import.meta.url).href);
  const { writeFileSync } = await import("node:fs");
  writeFileSync(new URL("../dist/shared-strings.json", import.meta.url), JSON.stringify({ en: sharedStrings("en"), ar: sharedStrings("ar") }, null, 1) + "\n");
}
