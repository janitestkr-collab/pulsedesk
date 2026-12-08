import type { ChannelSnapshot, ExpertProfile, ExpertWithAffordability } from "./types.js";
import { ckbToUsd } from "./units.js";

export const CURATED_EXPERTS: readonly ExpertProfile[] = [
  {
    id: "sora-rust-fullstack",
    name: "Sora Takahashi",
    handle: "@sora.builds",
    role: "Senior Rust & Full-Stack Debugger",
    headline: "Unblock async Rust, Fiber RPC, or TypeScript prod issues in 10 minutes",
    location: "Tokyo / Singapore",
    timezone: "UTC+9",
    languages: ["English", "Japanese"],
    tags: ["Rust", "TypeScript", "CKB / Fiber", "System Design"],
    bio: "Ex-core systems engineer helping indie teams fix nasty concurrency bugs, RPC edge cases, and architecture bottlenecks live over a shared code scratchpad.",
    rating: 4.97,
    sessionsCompleted: 318,
    avgResponseSec: 18,
    avatarInitials: "ST",
    accentColor: "#059669",
    online: true,
    sliceSeconds: 30,
    rateCkbPerSlice: 2.0,
    rateUsdPerSlice: ckbToUsd(2.0), // $0.50 / 30s
    hourlyUsdEquivalent: 60,
    openingHoldCkb: 10.0,
    openingHoldUsd: ckbToUsd(10.0), // $2.50
    holdWindowSeconds: 120,
    samplePrompt:
      "// Paste the failing stack trace or Rust/TS snippet below.\n// Sora joins within 2 minutes — 100% instant auto-refund if no-show.\n\nasync function settleHoldInvoice(paymentHash: string) {\n  // TODO: inspect HTLC state transition\n}\n",
  },
  {
    id: "dina-ielts-english",
    name: "Dina Kusuma",
    handle: "@dina.speaks",
    role: "IELTS & Business English Tutor",
    headline: "Rapid speaking drills, interview polish, and executive presentation coaching",
    location: "Jakarta, Indonesia",
    timezone: "UTC+7",
    languages: ["English", "Bahasa Indonesia"],
    tags: ["IELTS Speaking", "Tech Interviews", "Executive English", "SEA Career"],
    bio: "Certified IELTS examiner and Jakarta communications coach. Zero prepaid 10-hour packages — hop on for a focused 8-minute interview rehearsal and pay only for the seconds you speak.",
    rating: 4.95,
    sessionsCompleted: 642,
    avgResponseSec: 22,
    avatarInitials: "DK",
    accentColor: "#0284C7",
    online: true,
    sliceSeconds: 30,
    rateCkbPerSlice: 1.2,
    rateUsdPerSlice: ckbToUsd(1.2), // $0.30 / 30s
    hourlyUsdEquivalent: 36,
    openingHoldCkb: 6.0,
    openingHoldUsd: ckbToUsd(6.0), // $1.50
    holdWindowSeconds: 120,
    samplePrompt:
      "# Live Speaking & Interview Notes\n\n- Target goal: 2-minute product pitch clarity\n- Focus areas: pacing, concise signposting, Q&A follow-ups\n- Draft opener:\n  \"We help cross-border tutors receive instant per-30-second payouts with zero platform custody...\"\n",
  },
  {
    id: "minho-sea-fundraising",
    name: "Minho Park",
    handle: "@minho.vc",
    role: "Pitch Deck & SEA Fundraising Advisor",
    headline: "Sharpen your investor narrative, unit economics, and SEA GTM in real time",
    location: "Seoul / Singapore",
    timezone: "UTC+9",
    languages: ["English", "Korean"],
    tags: ["Seed Decks", "SEA Fintech", "Unit Economics", "VC Q&A"],
    bio: "Former seed operator and regional fintech advisor across Jakarta, Singapore, and Seoul. Tear down your deck slide-by-slide and pressure-test VC objections on the clock.",
    rating: 4.92,
    sessionsCompleted: 184,
    avgResponseSec: 27,
    avatarInitials: "MP",
    accentColor: "#D97706",
    online: true,
    sliceSeconds: 30,
    rateCkbPerSlice: 3.0,
    rateUsdPerSlice: ckbToUsd(3.0), // $0.75 / 30s
    hourlyUsdEquivalent: 90,
    openingHoldCkb: 15.0,
    openingHoldUsd: ckbToUsd(15.0), // $3.75
    holdWindowSeconds: 120,
    samplePrompt:
      "# Pitch Tear-Down Checklist\n\n1. 5-second problem + buyer wedge\n2. Why Fiber micro-settlement beats card rails ($0.30 Stripe floor)\n3. SEA tutor/freelancer unit economics (LTV/CAC & gross margin)\n4. 90-day distribution milestones\n",
  },
];

export function getExpertById(id: string): ExpertProfile | undefined {
  return CURATED_EXPERTS.find((expert) => expert.id === id);
}

export function attachAffordability(
  experts: readonly ExpertProfile[],
  channel: ChannelSnapshot,
): ExpertWithAffordability[] {
  const spendableCkb = Math.max(0, channel.localBalanceCkb);
  return experts.map((expert) => {
    const affordable = spendableCkb >= expert.openingHoldCkb;
    const remainingAfterHold = Math.max(0, spendableCkb - expert.openingHoldCkb);
    const maxAffordableSlices = affordable
      ? Math.floor(remainingAfterHold / expert.rateCkbPerSlice)
      : 0;
    const maxAffordableMinutes = Math.floor((maxAffordableSlices * expert.sliceSeconds) / 60);

    return {
      ...expert,
      affordable,
      maxAffordableSlices,
      maxAffordableMinutes,
    };
  });
}
