import { defineConfig } from "@playwright/test";
// Visual regression: Chromium only, fixed viewport, reduced motion. Baselines live in visual/baselines and are generated on the CI runner (see docs/VISUAL-REGRESSION.md).
export default defineConfig({
  testDir: "visual",
  testMatch: "*.spec.ts",
  snapshotPathTemplate: "visual/baselines/{arg}{ext}",
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.001, animations: "disabled" } },
  use: { viewport: { width: 640, height: 900 }, deviceScaleFactor: 1, reducedMotion: "reduce", launchOptions: { args: ["--font-render-hinting=none"] } },
  webServer: { command: "npx --no-install http-server gallery/dist -p 4173 -s", port: 4173, reuseExistingServer: false },
});
