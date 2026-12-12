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

const bridgePkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "apps/bridge/package.json"), "utf8"));
const bridgeExternalDeps = Object.keys(bridgePkg.dependencies ?? {}).filter(dep => dep !== "@pulsedesk/shared");
assert.deepEqual(bridgeExternalDeps, [], "Bridge must have no external runtime dependencies");

// Verify the declared graph and the emitted JS, not just the package manifest.
const workerExternalDeps = Object.keys(WORKER_PKG.dependencies ?? {}).filter(
  (dep) => dep !== "@pulsedesk/shared",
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
for (const output of Object.values(result.metafile.outputs)) {
  assert.deepEqual(output.imports.filter(entry => entry.external), []);
}
assert.deepEqual(Object.keys(result.metafile.inputs).filter(f => f.includes("node_modules/")), []);
const gzipBuf = gzipSync(bundleBuf, { level: 9 });
export const measurement = { raw: bundleBuf.length, gzip: gzipBuf.length };
const rawKb = Math.round((bundleBuf.length / 1024) * 100) / 100;
const gzipKb = Math.round((gzipBuf.length / 1024) * 100) / 100;

console.log(
  `[Worker Bundle Check] PASS | raw=${rawKb} KiB (${bundleBuf.length} B) | gzip=${gzipKb} KiB (${gzipBuf.length} B) | externalDeps=0`,
);
assert.ok(gzipBuf.length < 50 * 1024, `Worker gzip (${gzipKb} KiB) exceeds 50 KiB limit!`);
