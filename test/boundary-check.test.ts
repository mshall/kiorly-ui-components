import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
import { check } from "../scripts/boundary-check.mjs";

// AH-D5 shared UI boundaries: the guard is proven on small fixture packages (negative fixtures), then run on the real package.
const dirs: string[] = [];
afterEach(() => { while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true }); });

type Files = Record<string, string>;
const manifest = {
  version: 1,
  classes: {
    neutral: { allowedExternal: [] as string[] },
    react: { allowedExternal: ["react", "react/jsx-runtime"] },
  },
  forbiddenExternal: ["react-dom", "react-native", "expo", "next", "@kiorly/"],
  allowedPeers: ["react", "react-dom"],
  allowedWildcardExports: ["./static/*"],
  entries: { core: "neutral", react: "react" },
  domAllow: {} as Record<string, string>,
};
const pkg = {
  name: "fixture",
  exports: {
    ".": { import: { default: "./dist/core.js" } },
    "./react": { import: { default: "./dist/react.js" } },
    "./static/*": "./dist/static/*",
  },
  peerDependencies: { react: ">=18" },
};
const tsup = 'export default { entry: { core: "src/entries/core.ts", react: "src/entries/react.ts" } };\n';
const base = (): Files => ({
  "package.json": JSON.stringify(pkg),
  "tsup.config.ts": tsup,
  "scripts/boundaries.json": JSON.stringify(manifest),
  "src/entries/core.ts": 'export * from "../core/index";\n',
  "src/core/index.ts": "export const a = 1;\n",
  "src/entries/react.ts": 'export * from "../react/index";\n',
  "src/react/index.ts": 'import { useState } from "react";\nexport const b = useState;\n',
});
function fixture(over: Files = {}, remove: string[] = []): string {
  const dir = mkdtempSync(join(tmpdir(), "kui-boundary-"));
  dirs.push(dir);
  const files = { ...base(), ...over };
  for (const r of remove) delete files[r];
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); }
  return dir;
}
const rules = (dir: string) => (check(dir) as { violations: { rule: string }[] }).violations.map((v) => v.rule).sort();

describe("AH-D5 boundary guard on fixture packages", () => {
  it("passes a clean package", () => {
    expect(rules(fixture())).toEqual([]);
  });
  it("B1: a neutral entry may not reach react, even through a deep relative import", () => {
    expect(rules(fixture({ "src/core/index.ts": 'import "../react/index";\nexport const a = 1;\n' }))).toContain("neutral-external");
  });
  it("B2: react-dom is forbidden in every entry, including react-class entries", () => {
    expect(rules(fixture({ "src/react/index.ts": 'import { createPortal } from "react-dom";\nexport const b = createPortal;\n' }))).toContain("forbidden-external");
  });
  it("B2: web-only and native-only packages and product packages are forbidden (dynamic import and export-from included)", () => {
    const r = rules(fixture({ "src/react/index.ts": 'export { x } from "react-native";\nexport const y = import("@kiorly/platform");\n' }));
    expect(r.filter((x) => x === "forbidden-external").length).toBe(2);
  });
  it("B3: an unlisted external package is refused until the manifest names it", () => {
    expect(rules(fixture({ "src/react/index.ts": 'import _ from "lodash";\nexport const b = _;\n' }))).toContain("unlisted-external");
  });
  it("B4: DOM globals in an entry closure need a reasoned allowlist entry", () => {
    const dom = { "src/core/index.ts": 'export const w = typeof document !== "undefined" ? document.title : "";\n' };
    expect(rules(fixture(dom))).toContain("dom-global");
    const allowed = { ...manifest, domAllow: { "src/core/index.ts": "guarded read of document.title" } };
    expect(rules(fixture({ ...dom, "scripts/boundaries.json": JSON.stringify(allowed) }))).toEqual([]);
  });
  it("B4: a DOM allowlist entry that no longer matches code is stale (shrink-only)", () => {
    const stale = { ...manifest, domAllow: { "src/core/index.ts": "was guarded" } };
    expect(rules(fixture({ "scripts/boundaries.json": JSON.stringify(stale) }))).toContain("stale-dom-allow");
  });
  it("B4: an allowlisted DOM use without a typeof guard is still refused", () => {
    const allowed = { ...manifest, domAllow: { "src/core/index.ts": "x" } };
    expect(rules(fixture({ "src/core/index.ts": "export const w = document.title;\n", "scripts/boundaries.json": JSON.stringify(allowed) }))).toContain("unguarded-dom-allow");
  });
  it("B5: an import that escapes src is refused", () => {
    expect(rules(fixture({ "src/core/index.ts": 'import "../../test/x";\nexport const a = 1;\n', "test/x.ts": "export {};\n" }))).toContain("escapes-src");
  });
  it("B5: an unresolvable relative import is reported, not skipped", () => {
    expect(rules(fixture({ "src/core/index.ts": 'import "./missing";\nexport const a = 1;\n' }))).toContain("unresolved-import");
  });
  it("B6: a JS export or tsup entry missing from the manifest is refused (stale manifest)", () => {
    const t = 'export default { entry: { core: "src/entries/core.ts", react: "src/entries/react.ts", extra: "src/entries/extra.ts" } };\n';
    const r = rules(fixture({ "tsup.config.ts": t, "src/entries/extra.ts": "export {};\n" }));
    expect(r).toContain("unclassified-entry");
  });
  it("B6: a manifest entry with no source file or no tsup entry is refused", () => {
    const m = { ...manifest, entries: { ...manifest.entries, ghost: "neutral" } };
    expect(rules(fixture({ "scripts/boundaries.json": JSON.stringify(m) }))).toContain("manifest-entry-missing");
  });
  it("B6: a package export that points at an unclassified dist file is refused", () => {
    const p = { ...pkg, exports: { ...pkg.exports, "./other": { import: { default: "./dist/other.js" } } } };
    expect(rules(fixture({ "package.json": JSON.stringify(p) }))).toContain("unclassified-export");
  });
  it("B7: runtime dependencies, unlisted peers and unlisted wildcard exports are refused", () => {
    const p = { ...pkg, dependencies: { lodash: "1" }, peerDependencies: { react: "1", vue: "1" }, exports: { ...pkg.exports, "./deep/*": "./dist/deep/*" } };
    const r = rules(fixture({ "package.json": JSON.stringify(p) }));
    expect(r).toEqual(expect.arrayContaining(["runtime-dependency", "unlisted-peer", "wildcard-export"]));
  });
  it("B8: a missing or unreadable manifest fails closed", () => {
    expect(rules(fixture({}, ["scripts/boundaries.json"]))).toContain("manifest-missing");
    expect(rules(fixture({ "scripts/boundaries.json": "{" }))).toContain("manifest-invalid");
  });
  it("B8: a class that is not defined is refused", () => {
    const m = { ...manifest, entries: { core: "neutral", react: "nonsense" } };
    expect(rules(fixture({ "scripts/boundaries.json": JSON.stringify(m) }))).toContain("unknown-class");
  });
});

describe("AH-D5 boundary guard on the real package", () => {
  it("the shipped source and manifest satisfy every rule", () => {
    const r = check(process.cwd()) as { violations: { rule: string; message: string }[]; entries: number };
    expect(r.violations.map((v) => `${v.rule}: ${v.message}`)).toEqual([]);
    expect(r.entries).toBeGreaterThanOrEqual(17);
  });
  it("the CLI exits 0 on the real package and 1 on a violation", () => {
    expect(spawnSync("node", ["scripts/boundary-check.mjs"], { encoding: "utf8" }).status).toBe(0);
    const dir = fixture({ "src/react/index.ts": 'import "react-dom";\n' });
    expect(spawnSync("node", [join(process.cwd(), "scripts/boundary-check.mjs"), dir], { encoding: "utf8" }).status).toBe(1);
  });
});
