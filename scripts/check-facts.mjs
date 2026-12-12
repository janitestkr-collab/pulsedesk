import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { CARD_EXAMPLE, HOSTED_TARGET, PUDGE_RUN, quoteRusd } from "../packages/shared/dist/index.js";
import { measurement } from "./check-worker-bundle.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = file => readFileSync(join(root, file), "utf8");
const evidence = readFileSync(join(root, "docs/live-bridge-e2e-proof.json"));
const digest = createHash("sha256").update(evidence).digest("hex");
assert.equal(digest, "d92dd87c9783acf56d4b978cb3a89abe2081dbccc7e3675bdb5ab9832b33cd4c",
  "The archived Pudge capture must be byte-for-byte unchanged");
const captured = JSON.parse(evidence);
const facts = JSON.parse(read("apps/web/src/lib/build-facts.json"));
assert.equal(measurement.raw, facts.raw);
assert.equal(measurement.gzip, facts.gzip);
const tests = JSON.parse(read("package.json")).scripts["test:unit"].split(" && node --test ")[1].split(" ");
const result = execFileSync(process.execPath, ["--test", "--test-reporter=tap", ...tests],
  { cwd: root, encoding: "utf8", maxBuffer: 2_000_000 });
const counts = Object.fromEntries(Array.from(result.matchAll(/^# (tests|pass|fail|skipped|todo|cancelled) (\d+)\s*$/gm),
  ([, k, n]) => [k, Number(n)]));
assert.deepEqual(counts, { tests: facts.tests, pass: facts.tests, fail: 0, skipped: 0, todo: 0, cancelled: 0 });
const paid = captured.flow2_liveMeteredSession;
const cancelled = captured.flow1_noShowAutoRefund;
const quote = quoteRusd("dina-ielts-english", 2);
const timings = [
  cancelled.lockLatencyMs, cancelled.refundLatencyMs, paid.lockLatencyMs, paid.settleLatencyMs,
  ...paid.slices.map(s => s.latencyMs), paid.receipt.avgSettlementMs,
].map(ms => ms.toFixed(1) + " ms");
const required = [
  ...timings, PUDGE_RUN.fundingTxHash, "v" + HOSTED_TARGET, "v" + captured.nodes.nodeA.version,
  CARD_EXAMPLE.percent + "%", "$" + CARD_EXAMPLE.fee.toFixed(4), "$" + CARD_EXAMPLE.amount.toFixed(2),
  quote.total + " RUSD", quote.totalUnits, facts.tests + "/" + facts.tests,
  (facts.raw / 1024).toFixed(2) + " KiB raw", (facts.gzip / 1024).toFixed(2) + " KiB gzip",
  facts.raw.toLocaleString("en-US") + " bytes", facts.gzip.toLocaleString("en-US") + " bytes",
  "0 external runtime dependencies", "5/5", "0 shannons lost", "dina-ielts-english",
];
for (const path of ["README.md", "docs/CKBOOST_QUEST_PACK.md"]) {
  const doc = read(path);
  for (const term of required) assert.ok(doc.includes(term), path + " missing " + term);
  assert.doesNotMatch(doc, /\b(?:14\.5[78]|45\.58) (?:KiB|KB)|\b14\/14\b|124%|guaranteed payout/i);
  for (const [, href] of doc.matchAll(/\]\(([^\s)]+)\)/g)) {
    if (/^https?:|^#/.test(href)) continue;
    assert.ok(existsSync(new URL(href, new URL("../" + path, import.meta.url))), "Missing local link " + href);
  }
}
const [q2, q3] = read("docs/CKBOOST_QUEST_PACK.md").split("## Quest 3 /");
assert.equal(q2.match(/^### \d+\. /gm)?.length, 15);
assert.deepEqual(Array.from(q3.matchAll(/^### \d+\. (.+)$/gm), m => m[1].trim()), [
  "Project pitch", "Demo video", "Hosted demo (or interface) and testing instructions",
  "What works now and what comes next",
]);
const diagram = read("docs/architecture.svg");
for (const term of [...timings, "v" + HOSTED_TARGET, "v" + captured.nodes.nodeA.version,
  (facts.gzip / 1024).toFixed(2) + " KiB gzip", facts.tests + "/" + facts.tests,
  CARD_EXAMPLE.percent + "%", "$" + CARD_EXAMPLE.fee.toFixed(4), "$" + CARD_EXAMPLE.amount.toFixed(2),
  quote.total + " RUSD", quote.totalUnits, "Local fixtures only. No RUSD transfer."]) {
  assert.ok(diagram.includes(term), "Missing diagram value " + term);
}

const files = execFileSync("git", ["ls-files", "-c", "-o", "--exclude-standard", "-z"],
  { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
for (const test of files.filter(f => f.endsWith(".test.mjs"))) assert.ok(tests.includes(test), "Unlisted test " + test);
const privatePath = /(?:^|[/\\])(?:research|wiki|escalations\.md|\.env(?:\..*)?|\.dev\.vars.*|\.fiber-nodes|logs|.*\.(?:key|pem))(?:[/\\]|$)/i;
const checks = [
  ["workstation path", /(?:\b[cf]:[\\/]|file:\/\/|\bAppData[\\/]|\bUsers[\\/]|\u20a9)/i],
  ["private reference", /(?:^|[\s"'(])(?:research[/\\]|wiki[/\\]|escalations\.md)/im],
  ["contact", /[\w.+-]+@[a-z\d.-]+\.[a-z]{2,}\b|\b01[016789]-\d{3,4}-\d{4}\b/i],
  ["private network", /\b(?:10\.\d+|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d+\.\d+\b/],
  ["embedded key", /-----BEGIN [\w ]*PRIVATE KEY|gh[pousr]_\w{30,}|AKIA[A-Z\d]{16}|\bsk-[a-z\d_-]{28,}/i],
  ["inline credential", /\b(?:password|secret|token|api_key|account_id|FIBER_SECRET_KEY_PASSWORD|FIBER_LSP_TENANT_TOKEN)\s*[:=]\s*["'][^"'\n]{6,}["']/i],
];
let textCount = 0;
for (const path of files) {
  assert.ok(!privatePath.test(path), "Private path in release set");
  if (/\.(pdf|png)$/i.test(path)) continue;
  const content = read(path);
  textCount++;
  for (const [label, pattern] of checks) {
    assert.ok(!pattern.test(content), "Review " + label + " in " + path);
  }
}
console.log("PASS", counts.pass + "/" + counts.tests, "tests / Pudge SHA-256", digest);
console.log("PASS two documents, four final fields, benchmark, quote, local links, diagram and bundle");
console.log("PASS", files.length, "release paths /", textCount, "text files. Binary content needs separate review.");
