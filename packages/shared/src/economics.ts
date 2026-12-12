import type { EconomicsComparison } from "./types.js";
import { round1, round2 } from "./units.js";

/** Optional hypothetical comparison, independent of any marketplace's pricing. */
export const TRADITIONAL_PLATFORM_FEE_PCT = 28;

/** Stripe standard card processing floor ($0.30 fixed + 2.9%). */
export const STRIPE_FIXED_FEE_USD = 0.30;
export const STRIPE_PERCENT_FEE_PCT = 2.9;

/** US domestic card illustration, before cent rounding. Not an observed charge. */
export const CARD_EXAMPLE = {
  amount: 0.5,
  fee: STRIPE_FIXED_FEE_USD + 0.5 * STRIPE_PERCENT_FEE_PCT / 100,
  get percent() { return round1(this.fee / this.amount * 100); },
};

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
      payoutDelayLabel: "Recorded per completed interval",
      noShowRefundLabel: "Cancel before joining to release the deposit",
    },
    traditionalPlatform: {
      benchmarkName: "Illustrative marketplace",
      platformFeePct: TRADITIONAL_PLATFORM_FEE_PCT,
      feeRangeLabel: "Assumed 28% commission",
      platformFeeUsd: traditionalFeeUsd,
      expertNetUsd: traditionalExpertNetUsd,
      expertSavingsOnPulseDeskUsd: expertSavingsUsd,
      payoutDelayLabel: "Not modeled",
      noShowRefundLabel: "Not modeled",
    },
    stripeMicroBilling: {
      fixedFeeUsd: STRIPE_FIXED_FEE_USD,
      percentFeePct: STRIPE_PERCENT_FEE_PCT,
      perSliceFeeUsd,
      perSliceEffectiveFeePct,
      totalFeesIfBilledPerSliceUsd: totalStripeFeesUsd,
      totalEffectiveFeePct,
      // Legacy flag for our 30% threshold, not a processor's acceptance decision.
      economicallyImpossible: perSliceEffectiveFeePct >= 30,
      explanation: rateUsdPerSlice < 0.50
        ? "Below the USD minimum. Formula only, no standalone card charge."
        : "Illustrative US domestic card rate, $0.30 + 2.9% before cent rounding.",
    },
  };
}
