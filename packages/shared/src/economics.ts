import type { EconomicsComparison } from "./types.js";
import { round1, round2 } from "./units.js";

/** Traditional tutoring/mentoring platform benchmark (Preply 18-33%, Codementor ~23.5% -> 28% midpoint). */
export const TRADITIONAL_PLATFORM_FEE_PCT = 28;

/** Stripe standard card processing floor ($0.30 fixed + 2.9%). */
export const STRIPE_FIXED_FEE_USD = 0.30;
export const STRIPE_PERCENT_FEE_PCT = 2.9;

export interface ComputeEconomicsInput {
  sessionTotalUsd: number;
  sessionTotalCkb: number;
  sliceCount: number;
  rateUsdPerSlice: number;
  openingHoldSettled: boolean;
}

export function computeEconomicsComparison(input: ComputeEconomicsInput): EconomicsComparison {
  const sessionTotalUsd = round2(Math.max(0, input.sessionTotalUsd));
  const sessionTotalCkb = round2(Math.max(0, input.sessionTotalCkb));
  const sliceCount = Math.max(0, Math.trunc(input.sliceCount));
  const rateUsdPerSlice = round2(Math.max(0.01, input.rateUsdPerSlice));

  const traditionalFeeUsd = round2(sessionTotalUsd * (TRADITIONAL_PLATFORM_FEE_PCT / 100));
  const traditionalExpertNetUsd = round2(Math.max(0, sessionTotalUsd - traditionalFeeUsd));
  const expertSavingsUsd = round2(sessionTotalUsd - traditionalExpertNetUsd);

  const rawPerSliceFeeUsd =
    STRIPE_FIXED_FEE_USD + rateUsdPerSlice * (STRIPE_PERCENT_FEE_PCT / 100);
  const perSliceFeeUsd = round2(rawPerSliceFeeUsd);
  const perSliceEffectiveFeePct = round1((rawPerSliceFeeUsd / rateUsdPerSlice) * 100);

  const billableEvents = sliceCount + (input.openingHoldSettled ? 1 : 0);
  const rawTotalStripeFeesUsd =
    billableEvents > 0
      ? billableEvents * STRIPE_FIXED_FEE_USD + sessionTotalUsd * (STRIPE_PERCENT_FEE_PCT / 100)
      : 0;
  const totalStripeFeesUsd = round2(rawTotalStripeFeesUsd);
  const totalEffectiveFeePct =
    sessionTotalUsd > 0 ? round1((rawTotalStripeFeesUsd / sessionTotalUsd) * 100) : perSliceEffectiveFeePct;

  return {
    sessionTotalUsd,
    sessionTotalCkb,
    sliceCount,
    rateUsdPerSlice,
    pulsedesk: {
      platformFeePct: 0,
      platformFeeUsd: 0,
      custodyUsd: 0,
      expertNetUsd: sessionTotalUsd,
      payoutDelayLabel: "<200ms instant per slice ($0 min)",
      noShowRefundLabel: "100% auto-refund via cancel_invoice (<200ms, $0 fee)",
    },
    traditionalPlatform: {
      benchmarkName: "Preply / Codementor",
      platformFeePct: TRADITIONAL_PLATFORM_FEE_PCT,
      feeRangeLabel: "25%–33% commission + FX/withdrawal friction",
      platformFeeUsd: traditionalFeeUsd,
      expertNetUsd: traditionalExpertNetUsd,
      expertSavingsOnPulseDeskUsd: expertSavingsUsd,
      payoutDelayLabel: "7–14 days ($50 minimum withdrawal)",
      noShowRefundLabel: "Manual support ticket, 5–10 business days",
    },
    stripeMicroBilling: {
      fixedFeeUsd: STRIPE_FIXED_FEE_USD,
      percentFeePct: STRIPE_PERCENT_FEE_PCT,
      perSliceFeeUsd,
      perSliceEffectiveFeePct,
      totalFeesIfBilledPerSliceUsd: totalStripeFeesUsd,
      totalEffectiveFeePct,
      economicallyImpossible: perSliceEffectiveFeePct >= 30,
      explanation: `At $${STRIPE_FIXED_FEE_USD.toFixed(2)} + ${STRIPE_PERCENT_FEE_PCT}% per card charge, billing a $${rateUsdPerSlice.toFixed(2)} 30-second slice on Stripe burns $${perSliceFeeUsd.toFixed(2)} (${perSliceEffectiveFeePct.toFixed(1)}% fee loss). Fiber channels settle it off-chain in <200ms for $0 direct rail fee.`,
    },
  };
}
