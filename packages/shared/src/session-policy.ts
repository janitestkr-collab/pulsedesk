import type { SessionRecord } from "./types.js";

export const MAX_INTERVALS = 120;

export function validPriceOverrides(body: Record<string, unknown>) {
  return ["holdCkb", "sliceCkb"].every(key => {
    if (!(key in body)) return true;
    const amount = body[key];
    if (typeof amount !== "number" || amount <= 0) return false;
    const units = Math.round(amount * 10_000);
    return Number.isSafeInteger(units * 10_000) && units / 10_000 === amount;
  });
}

export function validLimit(value: unknown): value is number | undefined {
  return value === undefined || (typeof value === "number" && Number.isInteger(value) &&
    value >= 1 && value <= MAX_INTERVALS);
}

export function limitReached(session: SessionRecord): boolean {
  return session.maxSlices !== undefined && session.slices.length >= session.maxSlices;
}

export function recordInterval(session: SessionRecord, slice: SessionRecord["slices"][number]) {
  session.slices.push(slice);
  if (limitReached(session)) {
    session.presence.meteringPaused = true;
    session.presence.pauseReason = "Session limit reached.";
  }
}
