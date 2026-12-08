import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const WORKER_ENTRY = path.join(REPO_ROOT, "apps", "worker", "src", "index.ts");
const WORKER_PKG = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, "apps", "worker", "package.json"), "utf-8"),
);
const SHARED_PKG = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, "packages", "shared", "package.json"), "utf-8"),
);

// Verify zero external runtime deps in worker & shared
const workerExternalDeps = Object.keys(WORKER_PKG.dependencies ?? {}).filter(
  (dep) => !dep.startsWith("@pulsedesk/"),
);
const sharedExternalDeps = Object.keys(SHARED_PKG.dependencies ?? {});
assert.equal(workerExternalDeps.length, 0, `Worker must have 0 external deps, found: ${workerExternalDeps}`);
assert.equal(sharedExternalDeps.length, 0, `Shared must have 0 external deps, found: ${sharedExternalDeps}`);

const result = await build({
  entryPoints: [WORKER_ENTRY],
  bundle: true,
  minify: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  mainFields: ["module", "main"],
  metafile: true,
  write: false,
});

assert.equal(result.errors.length, 0, "esbuild returned errors");
assert.equal(result.warnings.length, 0, `esbuild returned warnings: ${JSON.stringify(result.warnings)}`);

const bundleBuf = Buffer.from(result.outputFiles[0].contents);
const gzipBuf = gzipSync(bundleBuf, { level: 9 });
const rawKb = Math.round((bundleBuf.length / 1024) * 100) / 100;
const gzipKb = Math.round((gzipBuf.length / 1024) * 100) / 100;

console.log(
  `[Worker Bundle Check] PASS | raw=${rawKb} KB (${bundleBuf.length} B) | gzip=${gzipKb} KB (${gzipBuf.length} B) | externalDeps=0`,
);
assert.ok(gzipKb < 50, `Worker gzipped bundle (${gzipKb} KB) exceeds 50 KB limit!`);
