import { defineConfig } from "@playwright/test";
// Visual regression: Chromium only, three viewports (phone, tablet, desktop), reduced motion. Baselines live in visual/baselines/<viewport>/ and are
// generated on the CI runner (see docs/VISUAL-REGRESSION.md). 9 sections + dialog x LTR/RTL x light/dark x 3 viewports = 120 screenshots (10 shots per combination) (W259, measured in W237: about 38 s on one worker, about 14 s on four).
const viewports = { phone: { width: 375, height: 812 }, tablet: { width: 768, height: 1024 }, desktop: { width: 1280, height: 900 } };
export default defineConfig({
  testDir: "visual",
  testMatch: "*.spec.ts",
  snapshotPathTemplate: "visual/baselines/{projectName}/{arg}{ext}",
  workers: process.env.CI ? 4 : 1,
  retries: 0,
  reporter: [["list"]],
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.001, animations: "disabled" } },
  projects: Object.entries(viewports).map(([name, viewport]) => ({ name, use: { viewport, deviceScaleFactor: 1, reducedMotion: "reduce", launchOptions: { args: ["--font-render-hinting=none"] } } })),
  webServer: { command: "npx --no-install http-server gallery/dist -p 4173 -s", port: 4173, reuseExistingServer: false },
});
