import test from "node:test";
import { readFileSync } from "node:fs";
import * as allShared from "../dist/index.js";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import {
  CURATED_EXPERTS,
  DISPLAY_USD_PER_CKB,
  PORTABLE_RECEIPT_VERSION,
  RUSD_DECIMALS,
  RUSD_UDT_SPEC,
  VERIFIED_PUDGE_PROOF,
  attachAffordability,
  buildRusdProtocolSpec,
  buildUdtInvoiceParams,
  buildUdtOpenChannelParams,
  canonicalizeReceiptPayload,
  ckbToShannons,
  ckbToUsd,
  computeEconomicsComparison,
  computeReceiptPayloadHash,
  createInitialSandboxChannel,
  generateReceiptIssuerKeyPair,
  getExpertById,
  hexToShannons,
  rusdUnitsToUsd,
  shannonsToCkb,
  shannonsToHex,
  signPortableReceipt,
  usdToCkb,
  usdToRusdUnits,
  verifyPortableReceipt,
} from "../dist/index.js";

test("shannons and hex conversion helpers preserve exact precision", () => {
  assert.equal(ckbToShannons(10), 1_000_000_000n);
  assert.equal(ckbToShannons(1.2), 120_000_000n);
  assert.equal(shannonsToHex(ckbToShannons(10)), "0x3b9aca00");
  assert.equal(shannonsToHex(ckbToShannons(2)), "0xbebc200");
  assert.equal(shannonsToHex(ckbToShannons(20)), "0x77359400");
  assert.equal(hexToShannons("0x3b9aca00"), 1_000_000_000n);
  assert.equal(shannonsToCkb("0x3b9aca00"), 10);
  assert.equal(shannonsToCkb(39_000_000_000n), 390);
  assert.equal(ckbToUsd(2), 0.5);
  assert.equal(DISPLAY_USD_PER_CKB, 0.25);
});

test("curated experts match product contract rates and affordability math", () => {
  assert.equal(CURATED_EXPERTS.length, 3);
  const sora = getExpertById("sora-rust-fullstack");
  const dina = getExpertById("dina-ielts-english");
  const minho = getExpertById("minho-sea-fundraising");
  assert.ok(sora && dina && minho);

  assert.equal(sora.rateUsdPerSlice, 0.5);
  assert.equal(sora.openingHoldCkb, 10);
  assert.equal(sora.openingHoldUsd, 2.5);

  assert.equal(dina.rateUsdPerSlice, 0.3);
  assert.equal(dina.openingHoldCkb, 6);
  assert.equal(dina.openingHoldUsd, 1.5);

  assert.equal(minho.rateUsdPerSlice, 0.75);
  assert.equal(minho.openingHoldCkb, 15);
  assert.equal(minho.openingHoldUsd, 3.75);

  const channel = createInitialSandboxChannel("2026-12-09T01:30:00Z");
  const withAff = attachAffordability(CURATED_EXPERTS, channel);
  assert.equal(withAff.length, 3);
  assert.equal(withAff[0].affordable, true);
  assert.equal(withAff[0].maxAffordableSlices, 190); // (390 - 10) / 2 = 190
});

test("economics comparison computes 0% PulseDesk vs 28% traditional & Stripe $0.30 floor", () => {
  const econ = computeEconomicsComparison({
    sessionTotalUsd: 4.0, // $2.50 hold + 3 x $0.50 slices
    sessionTotalCkb: 16.0,
    sliceCount: 3,
    rateUsdPerSlice: 0.5,
    openingHoldSettled: true,
  });

  assert.equal(econ.pulsedesk.platformFeeUsd, 0);
  assert.equal(econ.pulsedesk.custodyUsd, 0);
  assert.equal(econ.pulsedesk.expertNetUsd, 4.0);

  assert.equal(econ.traditionalPlatform.platformFeePct, 28);
  assert.equal(econ.traditionalPlatform.platformFeeUsd, 1.12);
  assert.equal(econ.traditionalPlatform.expertNetUsd, 2.88);
  assert.equal(econ.traditionalPlatform.expertSavingsOnPulseDeskUsd, 1.12);

  // Stripe on $0.50 slice: unrounded $0.30 + 2.9% ($0.0145) = $0.3145 -> 62.9% effective fee (perSliceFeeUsd $0.31)
  assert.equal(econ.stripeMicroBilling.economicallyImpossible, true);
  assert.equal(econ.stripeMicroBilling.perSliceFeeUsd, 0.31);
  assert.equal(econ.stripeMicroBilling.perSliceEffectiveFeePct, 62.9);
  // 4 events (1 hold + 3 slices) * $0.30 = $1.20 + $4.00 * 2.9% ($0.116) = $1.316 -> $1.32 (32.9%)
  assert.equal(econ.stripeMicroBilling.totalFeesIfBilledPerSliceUsd, 1.32);
  assert.equal(econ.stripeMicroBilling.totalEffectiveFeePct, 32.9);

  // Verify exact unrounded-fee effective percentage across all slice rates ($0.25, $0.30, $0.50, $0.75)
  const expectedByRate = [
    [0.25, 0.31, 122.9],
    [0.3, 0.31, 102.9],
    [0.5, 0.31, 62.9],
    [0.75, 0.32, 42.9],
  ];
  for (const [rate, expectedFeeUsd, expectedPct] of expectedByRate) {
    const sample = computeEconomicsComparison({
      sessionTotalUsd: rate * 4,
      sessionTotalCkb: rate * 16,
      sliceCount: 4,
      rateUsdPerSlice: rate,
      openingHoldSettled: false,
    });
    assert.equal(sample.stripeMicroBilling.perSliceFeeUsd, expectedFeeUsd);
    assert.equal(sample.stripeMicroBilling.perSliceEffectiveFeePct, expectedPct);
  }
});

test("verified Pudge Testnet proof embeds exact funding TX and real hold latencies", () => {
  assert.equal(
    VERIFIED_PUDGE_PROOF.channel.fundingTxHash,
    "0x26949681a78079ce7add33174a3b04f378af8f54d4f76e7273d7d541489cee0f",
  );
  assert.equal(VERIFIED_PUDGE_PROOF.holdSettleProof.settleLatencyMs, 56.8);
  assert.equal(VERIFIED_PUDGE_PROOF.holdCancelProof.cancelLatencyMs, 128.4);
  assert.equal(VERIFIED_PUDGE_PROOF.holdCancelProof.shannonsLost, 0);
  assert.equal(VERIFIED_PUDGE_PROOF.holdCancelProof.exact100PctRefund, true);
});

const capture = JSON.parse(readFileSync(new URL("../../../docs/live-bridge-e2e-proof.json", import.meta.url)));
const captured = capture.portableReceiptVerification.portableReceipt;

test("the preserved two-node run still verifies and the displayed timings belong to that run", async () => {
  const { PUDGE_RUN: run } = allShared;
  const refund = capture.flow1_noShowAutoRefund;
  const paid = capture.flow2_liveMeteredSession;
  assert.equal((await verifyPortableReceipt(captured)).valid, true);
  assert.equal(run.capturedAt, capture.startedAt);
  assert.equal(run.fundingTxHash, capture.channelInitial.fundingTxHash);
  assert.equal(run.cancelHash, refund.paymentHash);
  assert.equal(run.settleHash, paid.holdPaymentHash);
  assert.equal(run.refundMs, refund.refundLatencyMs);
  assert.equal(run.refundLockMs, refund.lockLatencyMs);
  assert.equal(run.joinLockMs, paid.lockLatencyMs);
  assert.equal(run.settleMs, paid.settleLatencyMs);
  assert.deepEqual(run.slicesMs, paid.slices.map(s => s.latencyMs));
  assert.equal(run.meanMs, paid.receipt.avgSettlementMs);
  assert.equal(run.meanMs, Math.round((run.settleMs + run.slicesMs[0] + run.slicesMs[1]) * 10 / 3) / 10);
  assert.equal(run.openingCkb, paid.openingHoldCkb);
  assert.equal(run.totalCkb, paid.totalPaidCkb);
  assert.equal(run.balanceBefore, refund.localBeforeShannons);
  assert.equal(run.balanceBefore, refund.localAfterShannons);
  assert.ok(paid.disconnectGuardBlockedSlice409);
});

test("issuer pin, signature algorithm and unsigned certificate fields cannot be silently ignored", async () => {
  for (const receipt of [
    { ...captured, signatureAlgorithm: "other" },
    { ...captured, learnerName: "sample" },
    { ...captured, extraIncome: 1 },
  ]) assert.equal((await verifyPortableReceipt(receipt)).valid, false);
  for (const expectedIssuerPublicKeyHex of ["", "00".repeat(32), "invalid"]) {
    assert.equal((await verifyPortableReceipt(captured, { expectedIssuerPublicKeyHex })).valid, false);
  }
  const checked = await verifyPortableReceipt(captured, { expectedIssuerPublicKeyHex: captured.issuerPublicKeyHex });
  assert.ok(checked.valid);
  assert.equal(checked.checks.filter(c => c.passed).length, 5);
});

test("Ed25519 portable receipt signs and verifies canonically with HTLC preimage check", async () => {
  const preimageBytes = randomBytes(32);
  const preimageHex = `0x${preimageBytes.toString("hex")}`;
  const paymentHash = `0x${createHash("sha256").update(preimageBytes).digest("hex")}`;
  const issuer = await generateReceiptIssuerKeyPair();

  const payload = {
    receiptVersion: PORTABLE_RECEIPT_VERSION,
    sessionId: "sess_test_ed25519",
    expertId: "dina-ielts-english",
    expertName: "Dina Kusuma",
    railMode: "live_fiber",
    settlementAsset: "CKB",
    fundingTxHash: VERIFIED_PUDGE_PROOF.channel.fundingTxHash,
    openingHoldPaymentHash: paymentHash,
    openingHoldPreimage: preimageHex,
    slicePaymentHashes: [
      `0x${createHash("sha256").update("slice-1").digest("hex")}`,
      `0x${createHash("sha256").update("slice-2").digest("hex")}`,
    ],
    totalCkb: 7,
    totalUsd: 1.75,
    settledAt: "2026-12-09T06:00:00.000Z",
  };

  const receipt = await signPortableReceipt(payload, issuer);
  assert.equal(receipt.receiptVersion, "pulsedesk-income-v1");
  assert.equal(receipt.signatureAlgorithm, "Ed25519");
  assert.equal(receipt.issuerPublicKeyHex, issuer.publicKeyHex);
  assert.equal(receipt.issuerPublicKeyHex.length, 64);
  assert.equal(receipt.signatureHex.length, 128);
  assert.equal(receipt.sha256PayloadHash, await computeReceiptPayloadHash(payload));
  assert.ok(canonicalizeReceiptPayload(payload).startsWith('{"expertId":'));

  // Re-order keys arbitrarily to verify canonical determinism
  const reordered = {
    signatureHex: receipt.signatureHex,
    totalUsd: receipt.totalUsd,
    settledAt: receipt.settledAt,
    sessionId: receipt.sessionId,
    slicePaymentHashes: [...receipt.slicePaymentHashes],
    totalCkb: receipt.totalCkb,
    issuerPublicKeyHex: receipt.issuerPublicKeyHex,
    signatureAlgorithm: receipt.signatureAlgorithm,
    sha256PayloadHash: receipt.sha256PayloadHash,
    receiptVersion: receipt.receiptVersion,
    openingHoldPreimage: receipt.openingHoldPreimage,
    openingHoldPaymentHash: receipt.openingHoldPaymentHash,
    fundingTxHash: receipt.fundingTxHash,
    settlementAsset: receipt.settlementAsset,
    railMode: receipt.railMode,
    expertName: receipt.expertName,
    expertId: receipt.expertId,
  };

  const verified = await verifyPortableReceipt(reordered, {
    expectedIssuerPublicKeyHex: issuer.publicKeyHex,
  });
  assert.equal(verified.ok, true);
  assert.equal(verified.valid, true);
  assert.equal(verified.ed25519Valid, true);
  assert.equal(verified.htlcPreimageValid, true);
  assert.equal(verified.payloadHashValid, true);
  assert.equal(verified.tamperDetected, false);
  assert.equal(verified.checks.length, 5);
  assert.ok(verified.checks.every((c) => c.passed));
});

test("1-byte tampered totalUsd triggers tamperDetected=true and ed25519Valid=false", async () => {
  const preimageBytes = randomBytes(32);
  const preimageHex = `0x${preimageBytes.toString("hex")}`;
  const paymentHash = `0x${createHash("sha256").update(preimageBytes).digest("hex")}`;

  const receipt = await signPortableReceipt({
    receiptVersion: PORTABLE_RECEIPT_VERSION,
    sessionId: "sess_tamper_usd",
    expertId: "sora-rust-fullstack",
    expertName: "Sora Takahashi",
    railMode: "live_fiber",
    settlementAsset: "CKB",
    fundingTxHash: VERIFIED_PUDGE_PROOF.channel.fundingTxHash,
    openingHoldPaymentHash: paymentHash,
    openingHoldPreimage: preimageHex,
    slicePaymentHashes: [],
    totalCkb: 10,
    totalUsd: 2.5,
    settledAt: "2026-12-09T06:01:00.000Z",
  });

  // Tamper totalUsd by 1 cent ($2.50 -> $2.51)
  const tampered = { ...receipt, totalUsd: 2.51 };
  const res1 = await verifyPortableReceipt(tampered);
  assert.equal(res1.ok, true);
  assert.equal(res1.valid, false);
  assert.equal(res1.ed25519Valid, false);
  assert.equal(res1.payloadHashValid, false);
  assert.equal(res1.htlcPreimageValid, true);
  assert.equal(res1.tamperDetected, true);

  // Even if attacker recomputes sha256PayloadHash to mask tampering, Ed25519 still fails!
  const maskedTamper = {
    ...tampered,
    sha256PayloadHash: await computeReceiptPayloadHash(tampered),
  };
  const res2 = await verifyPortableReceipt(maskedTamper);
  assert.equal(res2.payloadHashValid, true);
  assert.equal(res2.ed25519Valid, false);
  assert.equal(res2.tamperDetected, true);
  assert.equal(res2.valid, false);
});

test("mismatched HTLC preimage fails htlcPreimageValid even if Ed25519 signature is valid", async () => {
  const preimageBytes = randomBytes(32);
  const wrongPreimageBytes = randomBytes(32);
  const paymentHash = `0x${createHash("sha256").update(preimageBytes).digest("hex")}`;
  const wrongPreimageHex = `0x${wrongPreimageBytes.toString("hex")}`;

  // Case A: Signed with valid Ed25519 key, but preimage does NOT hash to paymentHash
  const forgedHtlcReceipt = await signPortableReceipt({
    receiptVersion: PORTABLE_RECEIPT_VERSION,
    sessionId: "sess_bad_htlc",
    expertId: "minho-sea-fundraising",
    expertName: "Minho Park",
    railMode: "sandbox_verified_proof",
    settlementAsset: "RUSD",
    fundingTxHash: VERIFIED_PUDGE_PROOF.channel.fundingTxHash,
    openingHoldPaymentHash: paymentHash,
    openingHoldPreimage: wrongPreimageHex,
    slicePaymentHashes: [],
    totalCkb: 15,
    totalUsd: 3.75,
    settledAt: "2026-12-09T06:02:00.000Z",
  });

  const resA = await verifyPortableReceipt(forgedHtlcReceipt);
  assert.equal(resA.ok, true);
  assert.equal(resA.ed25519Valid, true);
  assert.equal(resA.payloadHashValid, true);
  assert.equal(resA.htlcPreimageValid, false);
  assert.equal(resA.tamperDetected, true);
  assert.equal(resA.valid, false);

  // Case B: Mutating 1 byte of preimage after signing fails BOTH Ed25519 and HTLC checks
  const validReceipt = await signPortableReceipt({
    receiptVersion: PORTABLE_RECEIPT_VERSION,
    sessionId: "sess_good_then_flip",
    expertId: "minho-sea-fundraising",
    expertName: "Minho Park",
    railMode: "live_fiber",
    settlementAsset: "CKB",
    fundingTxHash: VERIFIED_PUDGE_PROOF.channel.fundingTxHash,
    openingHoldPaymentHash: paymentHash,
    openingHoldPreimage: `0x${preimageBytes.toString("hex")}`,
    slicePaymentHashes: [],
    totalCkb: 15,
    totalUsd: 3.75,
    settledAt: "2026-12-09T06:03:00.000Z",
  });
  const flipped = { ...validReceipt, openingHoldPreimage: wrongPreimageHex };
  const resB = await verifyPortableReceipt(flipped);
  assert.equal(resB.ed25519Valid, false);
  assert.equal(resB.htlcPreimageValid, false);
  assert.equal(resB.tamperDetected, true);
  assert.equal(resB.valid, false);
});

test("RUSD UDT spec, decimal math, and fnn v0.10.1 script builders produce exact wire payloads", () => {
  assert.equal(RUSD_DECIMALS, 8);
  assert.equal(
    RUSD_UDT_SPEC.code_hash,
    "0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a",
  );
  assert.equal(RUSD_UDT_SPEC.hash_type, "type");
  assert.equal(RUSD_UDT_SPEC.decimals, 8);
  assert.equal(RUSD_UDT_SPEC.auto_accept_amount, 1_000_000_000);
  assert.equal(RUSD_UDT_SPEC.min_tlc_value, "0x0");

  // Exact 8-decimal RUSD unit math & CKB conversions
  assert.equal(usdToRusdUnits(0.5), 50_000_000n);
  assert.equal(usdToRusdUnits(2.5), 250_000_000n);
  assert.equal(usdToRusdUnits(100), 10_000_000_000n);
  assert.equal(rusdUnitsToUsd("0x2faf080"), 0.5);
  assert.equal(rusdUnitsToUsd(250_000_000n), 2.5);
  assert.equal(usdToCkb(0.5), 2);
  assert.equal(usdToCkb(2.5), 10);

  // RUSD Hold Invoice payload includes udt_type_script and payment_hash (no payment_preimage)
  const rusdHold = buildUdtInvoiceParams({
    amountUsd: 2.5,
    asset: "RUSD",
    paymentHash: VERIFIED_PUDGE_PROOF.holdSettleProof.paymentHash,
    description: "RUSD hold test",
  });
  assert.equal(rusdHold.amount, "0xee6b280"); // 250_000_000 = $2.50 RUSD
  assert.equal(rusdHold.currency, "Fibt");
  assert.equal(rusdHold.hash_algorithm, "sha256");
  assert.equal(rusdHold.payment_hash, VERIFIED_PUDGE_PROOF.holdSettleProof.paymentHash);
  assert.equal(rusdHold.payment_preimage, undefined);
  assert.deepEqual(rusdHold.udt_type_script, RUSD_UDT_SPEC.script);

  // Native CKB slice omits udt_type_script and converts $0.50 -> 2 CKB -> 0xbebc200 shannons
  const ckbSlice = buildUdtInvoiceParams({
    amountUsd: 0.5,
    asset: "CKB",
  });
  assert.equal(ckbSlice.amount, "0xbebc200");
  assert.equal(ckbSlice.udt_type_script, undefined);

  // Mutual exclusivity guard matching fnn v0.10.1 rpc/invoice.rs
  assert.throws(() =>
    buildUdtInvoiceParams({
      amountUsd: 1,
      asset: "RUSD",
      paymentHash: VERIFIED_PUDGE_PROOF.holdSettleProof.paymentHash,
      paymentPreimage: VERIFIED_PUDGE_PROOF.holdSettleProof.paymentPreimage,
    }),
  );

  // Open channel builder attaches funding_udt_type_script for RUSD and omits for CKB
  const rusdCh = buildUdtOpenChannelParams({
    peerPubkey: VERIFIED_PUDGE_PROOF.nodeB.pubkey,
    fundingUsd: 100,
    asset: "RUSD",
  });
  assert.equal(rusdCh.funding_amount, "0x2540be400"); // 10_000_000_000 = 100 RUSD
  assert.deepEqual(rusdCh.funding_udt_type_script, RUSD_UDT_SPEC.script);
  assert.equal(rusdCh.tlc_min_value, "0x0");

  const ckbCh = buildUdtOpenChannelParams({
    peerPubkey: VERIFIED_PUDGE_PROOF.nodeB.pubkey,
    fundingUsd: 100,
    asset: "CKB",
  });
  assert.equal(ckbCh.funding_amount, "0x9502f9000"); // 400 CKB = 40_000_000_000 shannons
  assert.equal(ckbCh.funding_udt_type_script, undefined);

  // Protocol spec builder exposes copyable JSON-RPC examples and honest disclosure
  const spec = buildRusdProtocolSpec({
    mode: "sandbox_verified_proof",
    expertNodePubkey: VERIFIED_PUDGE_PROOF.nodeB.pubkey,
    sampleHoldPaymentHash: VERIFIED_PUDGE_PROOF.holdSettleProof.paymentHash,
  });
  assert.equal(spec.ok, true);
  assert.equal(spec.activeDemoAsset, "CKB");
  assert.equal(spec.examples.openChannelRusd100Usd.method, "open_channel");
  assert.equal(spec.examples.holdInvoiceRusd250Usd.method, "new_invoice");
  assert.equal(spec.examples.streamingSliceRusd050Usd.params[0].amount, "0x2faf080");
});
