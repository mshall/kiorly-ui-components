import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/entries/index.ts",
    core: "src/entries/core.ts",
    i18n: "src/entries/i18n.ts",
    headless: "src/entries/headless.ts",
    extensions: "src/entries/extensions.ts",
    tokens: "src/entries/tokens.ts",
    react: "src/entries/react.ts",
    patterns: "src/entries/patterns.ts",
    cards: "src/entries/cards.ts",
    shell: "src/entries/shell.ts",
    dashboard: "src/entries/dashboard.ts",
    brand: "src/entries/brand.ts",
    charts: "src/entries/charts.ts",
    deploy: "src/entries/deploy.ts",
    strings: "src/entries/strings.ts",
  },
  format: ["esm", "cjs"],
  dts: true,
  sourcemap: false,
  clean: true,
  target: "es2022",
  splitting: true,
  treeshake: true,
  external: ["react", "react-dom", "react/jsx-runtime"],
});
