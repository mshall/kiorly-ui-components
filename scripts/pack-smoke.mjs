// Consumer smoke test: pack the BUILT package, install the tarball into a scratch project and import every public entry (ESM and CJS), render a component to a string
// and read the CSS entries. Proves the exports map is what a product actually gets, not what the source tree happens to contain.
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(new URL("..", import.meta.url).pathname);
if (!existsSync(join(root, "dist/index.js"))) { console.error("dist/ missing: run npm run build first"); process.exit(2); }
const dir = mkdtempSync(join(tmpdir(), "kui-smoke-"));
try {
  const out = execFileSync("npm", ["pack", "--json", "--ignore-scripts", "--pack-destination", dir], { cwd: root, encoding: "utf8" });
  const tgz = join(dir, JSON.parse(out)[0].filename);
  const app = join(dir, "app");
  mkdirSync(app);
  writeFileSync(join(app, "package.json"), JSON.stringify({ name: "smoke", private: true, type: "module" }));
  execFileSync("npm", ["install", "--no-audit", "--no-fund", "--ignore-scripts", tgz, "react@19", "react-dom@19"], { cwd: app, stdio: "inherit" });
  writeFileSync(join(app, "esm.mjs"), `
import * as root from "@kiorly/ui-components";
import * as core from "@kiorly/ui-components/core";
import * as i18n from "@kiorly/ui-components/i18n";
import * as format from "@kiorly/ui-components/format";
import * as formatNative from "@kiorly/ui-components/format-native";
import * as headless from "@kiorly/ui-components/headless";
import * as ext from "@kiorly/ui-components/extensions";
import * as tokens from "@kiorly/ui-components/tokens";
import * as patterns from "@kiorly/ui-components/patterns";
import * as cards from "@kiorly/ui-components/cards";
import * as shell from "@kiorly/ui-components/shell";
import * as dashboard from "@kiorly/ui-components/dashboard";
import * as guides from "@kiorly/ui-components/guides";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { Button, StatusPill, TextField } from "@kiorly/ui-components/react";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const must = (c, m) => { if (!c) { console.error("FAIL " + m); process.exit(1); } };
must(typeof root.cx === "function" && typeof core.directionFor === "function", "core exports");
must(i18n.toWesternDigits("٣") === "3", "i18n");
must(format.formatMoneyMinor(123450, "EGP", "ar", { display: "code" }).replace(/[\\u200E\\u200F]/g, "") === "1,234.50\\u00A0EGP" && format.formatMeasurement(92, "mg/dL", "ar") === "92\\u00A0mg/dL" && typeof formatNative.createNativeFormatter === "function", "format contract (Latin digits)");
must(typeof headless.useField === "function" && typeof ext.createRegistry === "function", "headless/extensions");
must(tokens.theme.light.primary === "#3730A3", "tokens");
must(typeof patterns.SlotPicker === "function" && typeof patterns.SignInShell === "function" && typeof patterns.AppShell === "function", "patterns");
must(typeof cards.Card === "function" && typeof shell.filterCommands === "function" && typeof dashboard.Dashboard === "function", "cards/shell/dashboard");
must(typeof guides.GuideViewer === "function" && guides.safeDeepLink("//x") === null && guides.toGuideLocale("fr-CA") === "fr", "guides");
const html = renderToString(createElement("div", null, createElement(Button, { variant: "danger" }, "Del"), createElement(StatusPill, { tone: "success" }, "OK"), createElement(TextField, { label: "N" })));
must(renderToString(createElement(patterns.AppShell, { skipLabel: "s", railLabel: "r", rail: "n" }, "m")).includes("kui-shell"), "ssr shell");
must(html.includes("kui-button") && html.includes("data-tone=\\"success\\"") && html.includes("<label"), "ssr render");
const require = createRequire(import.meta.url);
for (const css of ["tokens.css", "styles.css", "shadcn-bridge.css", "cards.css", "paper.css", "shell.css", "static/kiorly-ui.css", "static/kiorly-cards.js", "static/kiorly-shell.js"]) must(readFileSync(require.resolve("@kiorly/ui-components/" + css), "utf8").length > 100, css);
must(typeof require("@kiorly/ui-components/tailwind-preset").theme === "object", "tailwind preset");
const man = JSON.parse(readFileSync(require.resolve("@kiorly/ui-components/review-status.json"), "utf8"));
must(man.entries.length > 0 && man.entries.every((e) => e.status === "UNREVIEWED" && e.reviewer === "PENDING_ASSIGNMENT"), "review manifest");
const strs = await import("@kiorly/ui-components/strings");
must(strs.createTranslate("fr")("common.close") === "Close" && strs.optInPack("fr")["common.close"] === "Fermer", "fr opt-in");
const cjs = require("@kiorly/ui-components/react");
must(typeof cjs.Button === "object" || typeof cjs.Button === "function", "cjs react");
console.log("pack smoke ok");
`);
  execFileSync("node", ["esm.mjs"], { cwd: app, stdio: "inherit" });
} finally {
  rmSync(dir, { recursive: true, force: true });
}
