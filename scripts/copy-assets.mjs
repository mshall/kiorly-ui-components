// After tsup: put the CSS and the generated Tailwind preset next to the JS so the exports map points at one folder.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
mkdirSync("dist", { recursive: true });
copyFileSync("src/generated/tokens.css", "dist/tokens.css");
copyFileSync("src/generated/shadcn-bridge.css", "dist/shadcn-bridge.css");
copyFileSync("src/generated/tailwind-preset.cjs", "dist/tailwind-preset.cjs");
// styles.css = layer declaration + component CSS (tokens.css stays separate: import it once per app, before styles.css).
writeFileSync("dist/styles.css", readFileSync("src/styles/components.css", "utf8"));
console.log("assets copied");
