import test from "node:test";
import assert from "node:assert/strict";
import {
  CURATED_EXPERTS,
  DISPLAY_USD_PER_CKB,
  VERIFIED_PUDGE_PROOF,
  attachAffordability,
  ckbToShannons,
  ckbToUsd,
  computeEconomicsComparison,
  createInitialSandboxChannel,
  getExpertById,
  hexToShannons,
  shannonsToCkb,
  shannonsToHex,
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

  // Stripe on $0.50 slice: $0.30 + 2.9% ($0.0145) = $0.31 -> 62.0% effective fee (rounded 2dp -> 0.31)
  assert.equal(econ.stripeMicroBilling.economicallyImpossible, true);
  assert.ok(econ.stripeMicroBilling.perSliceEffectiveFeePct >= 60);
  // 4 events (1 hold + 3 slices) * $0.30 = $1.20 + $4.00 * 2.9% ($0.116) = $1.32
  assert.equal(econ.stripeMicroBilling.totalFeesIfBilledPerSliceUsd, 1.32);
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
