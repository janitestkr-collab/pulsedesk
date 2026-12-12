import type { ChannelSnapshot, ExpertProfile, ExpertWithAffordability } from "./types.js";
import { ckbToUsd } from "./units.js";

export const CURATED_EXPERTS: readonly ExpertProfile[] = [
  {
    id: "sora-rust-fullstack",
    name: "Sora Takahashi",
    handle: "@sora.builds",
    role: "Rust & TypeScript debugging",
    headline: "Find out why an async test keeps failing.",
    location: "Tokyo / Singapore",
    timezone: "UTC+9",
    languages: ["English", "Japanese"],
    tags: ["Rust", "TypeScript", "Async tests", "System Design"],
    bio: "Walk through a failing test and isolate the next line to check.",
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
    samplePrompt: "// The test passes alone but fails in the suite.\n// Which state do the two tests share?\n",
    firstQuestion: "Which test fails when you run the whole suite?",
  },
  {
    id: "dina-ielts-english",
    name: "Dina Kusuma",
    handle: "@dina.speaks",
    role: "English interview practice",
    headline: "Rehearse an answer to “Tell me about yourself.”",
    location: "Jakarta, Indonesia",
    timezone: "UTC+7",
    languages: ["English", "Bahasa Indonesia"],
    tags: ["IELTS Speaking", "Tech Interviews", "Executive English", "SEA Career"],
    bio: "Practice a short answer and get specific feedback on pacing.",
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
    samplePrompt: "Tell me about yourself.\n\nI work on…\nLast month I…\nI want to…",
    firstQuestion: "What’s one project you’d like to talk about in an interview?",
  },
  {
    id: "minho-sea-fundraising",
    name: "Minho Park",
    handle: "@minho.vc",
    role: "Startup pitch review",
    headline: "Make the first slide clear to a new investor.",
    location: "Seoul / Singapore",
    timezone: "UTC+9",
    languages: ["English", "Korean"],
    tags: ["Seed Decks", "SEA Fintech", "Unit Economics", "VC Q&A"],
    bio: "Bring one slide and sharpen the problem, the buyer and the evidence.",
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
    samplePrompt: "Who has the problem?\nHow do they handle it today?\nWhat changed in your last pilot?",
    firstQuestion: "Who is the first customer you want an investor to picture?",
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
