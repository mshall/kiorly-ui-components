// `npm install github:mshall/kiorly-ui-components#<sha>` runs this: build once so a pinned SHA is consumable without a registry.
// In a normal checkout (dist present, or devDependencies missing because this is a published tarball) it does nothing.
import { existsSync } from "node:fs";
import { execSync } from "node:child_process";
if (existsSync(new URL("../dist/index.js", import.meta.url)) || !existsSync(new URL("../tsup.config.ts", import.meta.url))) process.exit(0);
try { execSync("npm run build", { stdio: "inherit" }); } catch (e) { console.error("prepare: build failed", e?.message); process.exit(1); }
