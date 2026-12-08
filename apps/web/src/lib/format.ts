export function formatUsd(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `$${safe.toFixed(2)}`;
}

export function formatCkb(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${safe.toFixed(2)} CKB`;
}

export function formatDurationClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatShortSeconds(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0.08s";
  if (ms < 1000) {
    return `${(ms / 1000).toFixed(2)}s`;
  }
  return `${(ms / 1000).toFixed(1)}s`;
}

export function formatShannonsWithCommas(shannons: string): string {
  try {
    return BigInt(shannons).toLocaleString("en-US");
  } catch {
    return shannons;
  }
}

export function truncateMiddle(value: string, head = 12, tail = 8): string {
  if (!value || value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}...${value.slice(-tail)}`;
}

export function formatTimestamp(iso: string): string {
  try {
    const date = new Date(iso);
    return date.toLocaleTimeString("en-US", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

/**
 * Ensures zero low-level protocol jargon leaks into the consumer-facing screens
 * (Screens 1-4) even when rendering backend-seeded sample prompts or system logs.
 * Raw cryptographic terms remain strictly inside Screen 5 (Fiber Live Proof Inspector).
 */
export function sanitizeConsumerCopy(text: string): string {
  return text
    .replace(/\b0\s+shannons\s+lost\b/gi, "$0 fee")
    .replace(/\bshannons\b/gi, "micro-units")
    .replace(/\bHTLC\b/gi, "protected hold")
    .replace(/\boffered_tlc\b/gi, "protected hold")
    .replace(/\bTLC\b/g, "deposit lock")
    .replace(/\bpayment[_\s]hash\b/gi, "hold reference")
    .replace(/\bpreimage\b/gi, "release key")
    .replace(/\bJSON-RPC\b/gi, "instant rail")
    .replace(/\bFiber RPC\b/gi, "distributed API")
    .replace(/\bRPC\b/g, "API")
    .replace(/\bsettleHoldInvoice\b/g, "confirmSessionStart")
    .replace(/\bpaymentHash\b/g, "sessionId")
    .replace(/\bfnn\b/gi, "instant rail")
    .replace(/\bFibt\b/gi, "CKB")
    .replace(/\bchannel[_\s]outpoint\b/gi, "verified channel")
    .replace(/\bcancel_invoice\b/gi, "instant auto-refund")
    .replace(/\bsettle_invoice\b/gi, "instant settlement");
}

export function getQuickChatReplies(expertId: string): readonly string[] {
  switch (expertId) {
    case "sora-rust-fullstack":
      return [
        "Can we inspect why my async task stalls on retry?",
        "I pasted the minimal repro in the scratchpad above.",
        "That fixed it — let's check edge-case error handling next.",
      ];
    case "dina-ielts-english":
      return [
        "Can we rehearse my 2-minute product pitch opener?",
        "How should I tighten my transition into unit economics?",
        "Let's run one quick mock investor Q&A follow-up.",
      ];
    case "minho-sea-fundraising":
      return [
        "Does our opening problem slide land in under 10 seconds?",
        "Let's pressure-test the 28% fee comparison for SEA tutors.",
        "What 90-day distribution metric matters most to seed VCs?",
      ];
    default:
      return [
        "Sharing my context in the scratchpad now.",
        "Can we walk through the first bottleneck together?",
        "That clarifies it — ready to wrap up cleanly.",
      ];
  }
}

export function getSimulatedExpertReply(expertId: string): string {
  switch (expertId) {
    case "sora-rust-fullstack":
      return "Good catch — the lock isn't released before the await boundary. Move the state read above the async call and add a timeout guard; I'm updating the snippet now.";
    case "dina-ielts-english":
      return "Strong opening clarity! Trim the second clause by five words and pause right after '$0 custody' so the audience absorbs the contrast.";
    case "minho-sea-fundraising":
      return "Lead with the $900/year net raise for Jakarta tutors — regional investors immediately feel that wedge before you even mention settlement speed.";
    default:
      return "Looks clear! Let's tackle the highest-impact change first so you get maximum value per 30-second slice.";
  }
}
