import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/entries/index.ts",
    core: "src/entries/core.ts",
    i18n: "src/entries/i18n.ts",
    format: "src/entries/format.ts",
    "format-native": "src/entries/format-native.ts",
    headless: "src/entries/headless.ts",
    extensions: "src/entries/extensions.ts",
    tokens: "src/entries/tokens.ts",
    react: "src/entries/react.ts",
    patterns: "src/entries/patterns.ts",
    cards: "src/entries/cards.ts",
    shell: "src/entries/shell.ts",
    dashboard: "src/entries/dashboard.ts",
    brand: "src/entries/brand.ts",
    "brand-preact": "src/entries/brand-preact.ts",
    charts: "src/entries/charts.ts",
    deploy: "src/entries/deploy.ts",
    guides: "src/entries/guides.ts",
    strings: "src/entries/strings.ts",
  },
  format: ["esm", "cjs"],
  dts: false, // declarations: scripts/build-dts.mjs (native TypeScript 7 tsc; tsup's dts step needs the removed TS JS API)
  sourcemap: false,
  clean: true,
  target: "es2022",
  splitting: true,
  treeshake: true,
  external: ["react", "react-dom", "react/jsx-runtime", "preact", "preact/jsx-runtime"],
});
