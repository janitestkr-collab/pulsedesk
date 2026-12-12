import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import * as shared from "../dist/index.js";

const { RUSD_UDT_SPEC: asset, quoteRusd, verifyRusdSettlement, buildHostedInvoice } = shared;
const evidence = JSON.parse(readFileSync(new URL("../../../docs/live-bridge-e2e-proof.json", import.meta.url)));
const id = "dina-ielts-english";

test("RUSD quote prices the opening once and only the selected 30-second additions", () => {
  const price = quoteRusd(id, 2);
  assert.equal(price.asset, "RUSD");
  assert.equal(price.openingUnits, "150000000");
  assert.equal(price.sliceUnits, "30000000");
  assert.equal(price.totalUnits, "210000000");
  assert.equal(price.total, "2.10");
  assert.equal(price.totalHex, "0xc845880");
  assert.equal(price.slices, 2);
  assert.equal(quoteRusd("sora-rust-fullstack", 0).total, "2.50");
  assert.equal(quoteRusd("minho-sea-fundraising", 3).total, "6.00");
  assert.equal(price.settled, false);
  assert.deepEqual(asset.script, {
    code_hash: evidence.rusdProtocolSpecVerified.code_hash,
    args: evidence.rusdProtocolSpecVerified.args,
    hash_type: evidence.rusdProtocolSpecVerified.hash_type,
  });
});

test("invalid expert, fractional ticks, unsafe or sub-unit amounts fail before encoding", () => {
  for (const n of [-1, 0.01, NaN, Infinity, "1", 121]) assert.throws(() => quoteRusd(id, n), RangeError);
  assert.throws(() => quoteRusd("missing", 0), RangeError);
  for (const usd of [-1, 0.000000001, 0.010000001, Number.MAX_SAFE_INTEGER, NaN, Infinity]) {
    assert.throws(() => shared.usdToRusdUnits(usd), RangeError);
  }
  assert.equal(shared.usdToRusdUnits(0.00000001), 1n);
  assert.equal(shared.usdToRusdUnits(0.00000029), 29n);
  assert.equal(shared.rusdUnitsToUsd(1n), 0.00000001);
});

test("rc2 invoices require an explicit hash, including each slice, and keep the secret local", () => {
  const q = quoteRusd(id, 2);
  const hash = "0x" + "34".repeat(32);
  for (const [index, units] of [[0, q.openingUnits], [1, q.sliceUnits], [2, q.sliceUnits]]) {
    const inv = buildHostedInvoice(q, index, hash);
    assert.equal(inv.currency, "Fibt");
    assert.equal(inv.amount, "0x" + BigInt(units).toString(16));
    assert.equal(inv.payment_hash, hash);
    assert.equal(inv.hash_algorithm, "sha256");
    assert.deepEqual(inv.udt_type_script, asset.script);
    assert.equal("payment_preimage" in inv, false);
  }
  for (const bad of ["", "0x12", "0x" + "00".repeat(32), undefined]) {
    assert.throws(() => buildHostedInvoice(q, 1, bad));
  }
  assert.throws(() => buildHostedInvoice(q, 3, hash));
  assert.throws(() => buildHostedInvoice({ ...q, sliceUnits: "1" }, 1, hash));
});

// Synthetic RPC results. No network connection, channel funding or invoice submission.
// rc2 get_invoice serializes the CKB Script table as Molecule bytes.
const wireScript = "0x55000000100000003000000031000000" +
  "1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a0120000000" +
  "878fcc6f1f08d48e87bb1c3b3d5083f23f8a39c5d5c764f253b55b998526439b";
function record(amount) {
  const secret = randomBytes(32);
  const payment_hash = "0x" + createHash("sha256").update(secret).digest("hex");
  return {
    paymentHash: payment_hash,
    invoice: {
      status: "Paid",
      invoice: {
        amount, currency: "Fibt",
        data: { payment_hash, attrs: [{ hash_algorithm: "sha256" }, { udt_script: wireScript }] },
      },
    },
    payment: { status: "Success", payment_hash, payment_preimage: "0x" + secret.toString("hex") },
  };
}

test("RUSD reconciliation requires the exact paid and successful records for the whole quote", async () => {
  const q = quoteRusd(id, 2);
  const inputs = [record("0x8f0d180"), record("0x1c9c380"), record("0x1c9c380")];
  const ok = await verifyRusdSettlement(q, inputs);
  assert.equal(ok.valid, true);
  assert.equal(ok.verifiedUnits, q.totalUnits);
  assert.equal(ok.count, 3);
  assert.equal(JSON.stringify(ok).includes("preimage"), false);
  for (const invalid of [[], inputs.slice(1), [...inputs, inputs[0]], [inputs[0], inputs[1], inputs[1]]]) {
    assert.equal((await verifyRusdSettlement(q, invalid)).valid, false);
  }
});

test("offline receipt checker accepts stdin only and never echoes sensitive input", () => {
  const cli = fileURLToPath(new URL("../../../scripts/verify-rusd.mjs", import.meta.url));
  const check = input => spawnSync(process.execPath, [cli], { input, encoding: "utf8" });
  const entry = record("0x8f0d180");
  const good = check(JSON.stringify({ expertId: id, slices: 0, entries: [entry] }));
  assert.equal(good.status, 0);
  assert.deepEqual(JSON.parse(good.stdout), {
    valid: true, count: 1, verifiedUnits: "150000000", asset: "RUSD", sourceAuthenticated: false,
  });
  entry.invoice.status = "Cancelled";
  const bad = check(JSON.stringify({ expertId: id, slices: 0, entries: [entry] }));
  assert.equal(bad.status, 1);
  assert.equal(JSON.parse(bad.stdout).valid, false);
  const broken = check(entry.payment.payment_preimage);
  assert.equal(broken.status, 2);
  for (const result of [good, bad, broken]) {
    assert.equal((result.stdout + result.stderr).includes(entry.payment.payment_preimage), false);
  }
});

test("one base unit, lookalike UDT, pending, cancelled, swapped or forged evidence cannot settle", async () => {
  const q = quoteRusd(id, 0);
  const base = record("0x8f0d180");
  const mutations = [
    r => { r.invoice.invoice.amount = "0x8f0d181"; },
    r => { r.invoice.invoice.currency = "Fibb"; },
    r => { r.invoice.invoice.data.attrs[1].udt_script = wireScript.slice(0, -2) + "00"; },
    r => { r.invoice.invoice.data.attrs[1].udt_script = wireScript.replace("0120000000", "0020000000"); },
    r => { r.invoice.invoice.data.attrs[1].udt_script = wireScript.replace("1142755a", "0042755a"); },
    r => { r.invoice.invoice.data.attrs[1].udt_script = asset.script; },
    r => { r.invoice.invoice.data.attrs = []; },
    r => { r.invoice.invoice.data.attrs.push(r.invoice.invoice.data.attrs[1]); },
    r => { r.invoice.invoice.data.attrs[0].hash_algorithm = "ckb_hash"; },
    r => { r.invoice.status = "Received"; },
    r => { r.invoice.status = "Cancelled"; },
    r => { r.payment.status = "Inflight"; },
    r => { r.payment.status = "Failed"; },
    r => { r.payment.payment_hash = "0x" + "ab".repeat(32); },
    r => { r.paymentHash = "0x" + "ab".repeat(32); },
    r => { r.payment.payment_preimage = "0x" + "12".repeat(32); },
    r => { delete r.invoice; },
  ];
  for (const mutate of mutations) {
    const data = structuredClone(base);
    mutate(data);
    const result = await verifyRusdSettlement(q, [data]);
    assert.equal(result.valid, false, String(mutate));
    assert.equal(result.verifiedUnits, "0");
  }
  assert.equal((await verifyRusdSettlement({ ...q, totalUnits: "1" }, [base])).valid, false);
});
