import type {
  PortableIncomeReceipt,
  PortableIncomeReceiptPayload,
  ReceiptVerificationCheck,
  ReceiptVerificationResult,
  RuntimeMode,
} from "./types.js";

export const PORTABLE_RECEIPT_VERSION = "pulsedesk-income-v1" as const;

const ED25519_ALGO = { name: "Ed25519" } as const;
const TEXT_ENCODER = new TextEncoder();

export interface ReceiptIssuerKeyPair {
  readonly algorithm: "Ed25519";
  readonly publicKeyHex: string;
  readonly signBytes: (data: Uint8Array) => Promise<Uint8Array>;
}

export interface VerifyPortableReceiptOptions {
  expectedIssuerPublicKeyHex?: string;
}

function getSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("WebCrypto crypto.subtle is unavailable in this runtime.");
  }
  return subtle;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function hexToBytes(hex: string, expectedBytes?: number): Uint8Array | null {
  if (typeof hex !== "string") return null;
  const normalized = hex.trim().replace(/^0x/i, "");
  if (normalized.length === 0 || normalized.length % 2 !== 0) return null;
  if (!/^[0-9a-fA-F]+$/.test(normalized)) return null;
  const byteLen = normalized.length / 2;
  if (expectedBytes !== undefined && byteLen !== expectedBytes) return null;
  const out = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    out[i] = parseInt(normalized.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function normalizeHashHex(hex: string): string | null {
  const bytes = hexToBytes(hex, 32);
  if (!bytes) return null;
  return `0x${bytesToHex(bytes)}`;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const subtle = getSubtleCrypto();
  const digest = await subtle.digest("SHA-256", toArrayBuffer(bytes));
  return `0x${bytesToHex(new Uint8Array(digest))}`;
}

interface Ed25519KeyPairLike {
  readonly publicKey: CryptoKey;
  readonly privateKey: CryptoKey;
}

function isKeyPairLike(value: unknown): value is Ed25519KeyPairLike {
  return (
    typeof value === "object" &&
    value !== null &&
    "publicKey" in value &&
    "privateKey" in value
  );
}

/**
 * Deterministic canonical JSON serialization for PortableIncomeReceiptPayload.
 * Keys are emitted in fixed lexicographical order so signing and independent
 * verification always hash/sign byte-identical UTF-8 regardless of JS key order.
 */
export function canonicalizeReceiptPayload(payload: PortableIncomeReceiptPayload): string {
  const canonical = {
    expertId: payload.expertId,
    expertName: payload.expertName,
    fundingTxHash: payload.fundingTxHash,
    openingHoldPaymentHash: payload.openingHoldPaymentHash,
    openingHoldPreimage: payload.openingHoldPreimage,
    railMode: payload.railMode,
    receiptVersion: payload.receiptVersion,
    settledAt: payload.settledAt,
    settlementAsset: payload.settlementAsset,
    sessionId: payload.sessionId,
    slicePaymentHashes: [...payload.slicePaymentHashes],
    totalCkb: payload.totalCkb,
    totalUsd: payload.totalUsd,
  };
  return JSON.stringify(canonical);
}

/**
 * Computes the canonical SHA-256 hash (`0x` + 64 lowercase hex chars) of a receipt payload.
 */
export async function computeReceiptPayloadHash(
  payload: PortableIncomeReceiptPayload,
): Promise<string> {
  const canonicalBytes = TEXT_ENCODER.encode(canonicalizeReceiptPayload(payload));
  return sha256Hex(canonicalBytes);
}

/**
 * Generates an RFC 8410 Ed25519 issuer keypair using pure Web Standard WebCrypto.
 * The private key remains encapsulated inside the closure; only the 32-byte raw
 * public key hex is exposed.
 */
export async function generateReceiptIssuerKeyPair(): Promise<ReceiptIssuerKeyPair> {
  const subtle = getSubtleCrypto();
  const generated = await subtle.generateKey(ED25519_ALGO, false, ["sign", "verify"]);
  if (!isKeyPairLike(generated)) {
    throw new Error("WebCrypto Ed25519 generateKey did not return a CryptoKeyPair.");
  }
  const rawPub = new Uint8Array(await subtle.exportKey("raw", generated.publicKey));
  const publicKeyHex = bytesToHex(rawPub);

  return {
    algorithm: "Ed25519",
    publicKeyHex,
    async signBytes(data: Uint8Array): Promise<Uint8Array> {
      const signature = await subtle.sign(ED25519_ALGO, generated.privateKey, toArrayBuffer(data));
      return new Uint8Array(signature);
    },
  };
}

/**
 * Signs a canonical PortableIncomeReceiptPayload using RFC 8410 Ed25519 (WebCrypto).
 * If no issuer keypair is passed, generates an ephemeral Ed25519 keypair automatically.
 */
export async function signPortableReceipt(
  payload: PortableIncomeReceiptPayload,
  issuerKeyPair?: ReceiptIssuerKeyPair,
): Promise<PortableIncomeReceipt> {
  const keyPair = issuerKeyPair ?? (await generateReceiptIssuerKeyPair());
  const normalizedPayload: PortableIncomeReceiptPayload = {
    receiptVersion: PORTABLE_RECEIPT_VERSION,
    sessionId: payload.sessionId,
    expertId: payload.expertId,
    expertName: payload.expertName,
    railMode: payload.railMode,
    settlementAsset: payload.settlementAsset,
    fundingTxHash: payload.fundingTxHash,
    openingHoldPaymentHash: payload.openingHoldPaymentHash,
    openingHoldPreimage: payload.openingHoldPreimage,
    slicePaymentHashes: [...payload.slicePaymentHashes],
    totalCkb: payload.totalCkb,
    totalUsd: payload.totalUsd,
    settledAt: payload.settledAt,
  };

  const canonicalJson = canonicalizeReceiptPayload(normalizedPayload);
  const canonicalBytes = TEXT_ENCODER.encode(canonicalJson);
  const sha256PayloadHash = await sha256Hex(canonicalBytes);
  const signatureBytes = await keyPair.signBytes(canonicalBytes);

  return {
    ...normalizedPayload,
    sha256PayloadHash,
    signatureAlgorithm: "Ed25519",
    issuerPublicKeyHex: keyPair.publicKeyHex,
    signatureHex: bytesToHex(signatureBytes),
  };
}

function extractValidPayload(
  candidate: Record<string, unknown>,
): { payload: PortableIncomeReceiptPayload | null; missingFields: string[] } {
  const missing: string[] = [];

  // Unsigned additions must not ride along inside a verified certificate.
  const fields = new Set([
    "receiptVersion", "sessionId", "expertId", "expertName", "railMode", "settlementAsset",
    "fundingTxHash", "openingHoldPaymentHash", "openingHoldPreimage", "slicePaymentHashes",
    "totalCkb", "totalUsd", "settledAt", "sha256PayloadHash",
    "signatureAlgorithm", "issuerPublicKeyHex", "signatureHex",
  ]);
  if (Object.keys(candidate).some(k => !fields.has(k))) missing.push("unexpected fields");
  if (candidate.signatureAlgorithm !== "Ed25519") missing.push("signatureAlgorithm");

  if (candidate.receiptVersion !== PORTABLE_RECEIPT_VERSION) missing.push("receiptVersion");
  if (typeof candidate.sessionId !== "string" || !candidate.sessionId.trim()) missing.push("sessionId");
  if (typeof candidate.expertId !== "string" || !candidate.expertId.trim()) missing.push("expertId");
  if (typeof candidate.expertName !== "string" || !candidate.expertName.trim()) missing.push("expertName");
  if (candidate.railMode !== "live_fiber" && candidate.railMode !== "sandbox_verified_proof") {
    missing.push("railMode");
  }
  if (candidate.settlementAsset !== "CKB" && candidate.settlementAsset !== "RUSD") {
    missing.push("settlementAsset");
  }
  if (typeof candidate.fundingTxHash !== "string" || !/^0x[a-f0-9]{64}$/i.test(candidate.fundingTxHash)) {
    missing.push("fundingTxHash");
  }
  if (typeof candidate.openingHoldPaymentHash !== "string" || !candidate.openingHoldPaymentHash.trim()) {
    missing.push("openingHoldPaymentHash");
  }
  if (typeof candidate.openingHoldPreimage !== "string" || !candidate.openingHoldPreimage.trim()) {
    missing.push("openingHoldPreimage");
  }
  if (
    !Array.isArray(candidate.slicePaymentHashes) ||
    !candidate.slicePaymentHashes.every((v) => typeof v === "string" && /^0x[a-f0-9]{64}$/i.test(v)) ||
    new Set(candidate.slicePaymentHashes.map(v => v.toLowerCase())).size !== candidate.slicePaymentHashes.length
  ) {
    missing.push("slicePaymentHashes");
  }
  if (typeof candidate.totalCkb !== "number" || !Number.isFinite(candidate.totalCkb) || candidate.totalCkb < 0) {
    missing.push("totalCkb");
  }
  if (typeof candidate.totalUsd !== "number" || !Number.isFinite(candidate.totalUsd) || candidate.totalUsd < 0) {
    missing.push("totalUsd");
  }
  if (typeof candidate.settledAt !== "string" || !Number.isFinite(Date.parse(candidate.settledAt))) {
    missing.push("settledAt");
  }

  if (missing.length > 0) {
    return { payload: null, missingFields: missing };
  }

  return {
    payload: {
      receiptVersion: PORTABLE_RECEIPT_VERSION,
      sessionId: candidate.sessionId as string,
      expertId: candidate.expertId as string,
      expertName: candidate.expertName as string,
      railMode: candidate.railMode as RuntimeMode,
      settlementAsset: candidate.settlementAsset as "CKB" | "RUSD",
      fundingTxHash: candidate.fundingTxHash as string,
      openingHoldPaymentHash: candidate.openingHoldPaymentHash as string,
      openingHoldPreimage: candidate.openingHoldPreimage as string,
      slicePaymentHashes: [...(candidate.slicePaymentHashes as string[])],
      totalCkb: candidate.totalCkb as number,
      totalUsd: candidate.totalUsd as number,
      settledAt: candidate.settledAt as string,
    },
    missingFields: [],
  };
}

/**
 * Pure, stateless verification of a PortableIncomeReceipt.
 * Independently verifies:
 *  1) Schema & version (`pulsedesk-income-v1`),
 *  2) Canonical SHA-256 payload digest match,
 *  3) RFC 8410 Ed25519 cryptographic signature via WebCrypto,
 *  4) SHA-256 HTLC preimage-to-payment-hash settlement proof (`sha256(preimage) === paymentHash`),
 *  5) Honest railMode disclosure (`live_fiber` vs `sandbox_verified_proof`).
 */
export async function verifyPortableReceipt(
  input: unknown,
  options: VerifyPortableReceiptOptions = {},
): Promise<ReceiptVerificationResult> {
  const verifiedAt = new Date().toISOString();
  const checks: ReceiptVerificationCheck[] = [];

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    checks.push({
      id: "schema_version",
      label: "Receipt schema & version",
      passed: false,
      detail: "Receipt payload must be a JSON object.",
    });
    return {
      ok: true,
      valid: false,
      ed25519Valid: false,
      htlcPreimageValid: false,
      payloadHashValid: false,
      tamperDetected: true,
      receiptVersion: null,
      railMode: null,
      recomputedSha256PayloadHash: null,
      recomputedHoldPaymentHash: null,
      checks,
      verifiedAt,
    };
  }

  const record = input as Record<string, unknown>;
  const receiptVersion = typeof record.receiptVersion === "string" ? record.receiptVersion : null;
  const railMode: RuntimeMode | null =
    record.railMode === "live_fiber" || record.railMode === "sandbox_verified_proof"
      ? record.railMode
      : null;

  const { payload, missingFields } = extractValidPayload(record);
  const schemaValid = payload !== null;

  checks.push({
    id: "schema_version",
    label: "Receipt schema & version",
    passed: schemaValid,
    detail: schemaValid
      ? `Valid ${PORTABLE_RECEIPT_VERSION} portable income statement schema.`
      : `Invalid or missing required field(s): ${missingFields.join(", ")}.`,
  });

  // 1. Canonical SHA-256 payload digest check
  let payloadHashValid = false;
  let recomputedSha256PayloadHash: string | null = null;
  let canonicalBytes: Uint8Array | null = null;

  if (payload) {
    canonicalBytes = TEXT_ENCODER.encode(canonicalizeReceiptPayload(payload));
    recomputedSha256PayloadHash = await sha256Hex(canonicalBytes);
    const declaredHash =
      typeof record.sha256PayloadHash === "string"
        ? normalizeHashHex(record.sha256PayloadHash)
        : null;
    payloadHashValid =
      declaredHash !== null && declaredHash.toLowerCase() === recomputedSha256PayloadHash;
  }

  checks.push({
    id: "payload_sha256",
    label: "Canonical JSON SHA-256 integrity",
    passed: payloadHashValid,
    detail: payloadHashValid
      ? `Canonical payload SHA-256 matches (${recomputedSha256PayloadHash}).`
      : recomputedSha256PayloadHash
        ? `Payload digest mismatch! Recomputed ${recomputedSha256PayloadHash} != declared ${String(record.sha256PayloadHash ?? "<missing>")}.`
        : "Cannot compute canonical payload digest due to invalid schema.",
  });

  // 2. RFC 8410 Ed25519 signature check
  let ed25519Valid = false;
  let ed25519Detail = "Ed25519 signature verification failed.";

  if (canonicalBytes) {
    const pubKeyHexRaw = typeof record.issuerPublicKeyHex === "string" ? record.issuerPublicKeyHex : "";
    const sigHexRaw = typeof record.signatureHex === "string" ? record.signatureHex : "";
    const pubKeyBytes = hexToBytes(pubKeyHexRaw, 32);
    const sigBytes = hexToBytes(sigHexRaw, 64);

    if (!pubKeyBytes) {
      ed25519Detail = "Invalid issuerPublicKeyHex (expected 32-byte Ed25519 raw public key).";
    } else if (!sigBytes) {
      ed25519Detail = "Invalid signatureHex (expected 64-byte Ed25519 signature).";
    } else if (
      options.expectedIssuerPublicKeyHex !== undefined &&
      bytesToHex(pubKeyBytes) !==
        options.expectedIssuerPublicKeyHex.trim().replace(/^0x/i, "").toLowerCase()
    ) {
      ed25519Detail = "Issuer public key does not match expected pinned issuer key.";
    } else {
      try {
        const subtle = getSubtleCrypto();
        const cryptoPubKey = await subtle.importKey(
          "raw",
          toArrayBuffer(pubKeyBytes),
          ED25519_ALGO,
          false,
          ["verify"],
        );
        ed25519Valid = await subtle.verify(
          ED25519_ALGO,
          cryptoPubKey,
          toArrayBuffer(sigBytes),
          toArrayBuffer(canonicalBytes),
        );
        ed25519Detail = ed25519Valid
          ? `RFC 8410 Ed25519 signature verified against issuer pubkey ${bytesToHex(pubKeyBytes).slice(0, 16)}...`
          : "Ed25519 cryptographic signature is INVALID — receipt fields were tampered or forged.";
      } catch (err) {
        ed25519Valid = false;
        ed25519Detail = `Ed25519 verification error: ${err instanceof Error ? err.message : String(err)}`;
      }
    }
  } else {
    ed25519Detail = "Skipped Ed25519 verification because canonical payload could not be parsed.";
  }

  checks.push({
    id: "ed25519_signature",
    label: "RFC 8410 Ed25519 issuer signature",
    passed: ed25519Valid,
    detail: ed25519Detail,
  });

  // 3. Independent HTLC preimage -> SHA-256(preimage) === openingHoldPaymentHash check
  let htlcPreimageValid = false;
  let recomputedHoldPaymentHash: string | null = null;
  let htlcDetail = "Missing or malformed HTLC preimage/paymentHash.";

  const preimageRaw =
    typeof record.openingHoldPreimage === "string" ? record.openingHoldPreimage : "";
  const paymentHashRaw =
    typeof record.openingHoldPaymentHash === "string" ? record.openingHoldPaymentHash : "";
  const preimageBytes = hexToBytes(preimageRaw, 32);
  const declaredPaymentHash = normalizeHashHex(paymentHashRaw);

  if (!preimageBytes) {
    htlcDetail = "Invalid openingHoldPreimage (expected 32-byte hex preimage).";
  } else if (!declaredPaymentHash) {
    htlcDetail = "Invalid openingHoldPaymentHash (expected 32-byte SHA-256 hex hash).";
  } else {
    recomputedHoldPaymentHash = await sha256Hex(preimageBytes);
    htlcPreimageValid = recomputedHoldPaymentHash === declaredPaymentHash.toLowerCase();
    htlcDetail = htlcPreimageValid
      ? `SHA-256(openingHoldPreimage) matches openingHoldPaymentHash (${recomputedHoldPaymentHash}).`
      : `HTLC preimage mismatch! sha256(preimage)=${recomputedHoldPaymentHash} != paymentHash=${declaredPaymentHash}.`;
  }

  checks.push({
    id: "htlc_preimage_sha256",
    label: "Fiber HTLC SHA-256 preimage settlement proof",
    passed: htlcPreimageValid,
    detail: htlcDetail,
  });

  // 4. Honest rail mode disclosure check
  const railModeValid = railMode !== null;
  checks.push({
    id: "rail_mode_disclosure",
    label: "Settlement rail provenance disclosure",
    passed: railModeValid,
    detail:
      railMode === "live_fiber"
        ? "The signer declared a local testnet session. This check does not query the network."
        : railMode === "sandbox_verified_proof"
          ? "The signer declared a simulated session. No funds moved."
          : `Unknown railMode: ${String(record.railMode ?? "<missing>")}.`,
  });

  const valid = schemaValid && payloadHashValid && ed25519Valid && htlcPreimageValid && railModeValid;
  const tamperDetected = !payloadHashValid || !ed25519Valid || !htlcPreimageValid;

  return {
    ok: true,
    valid,
    ed25519Valid,
    htlcPreimageValid,
    payloadHashValid,
    tamperDetected,
    receiptVersion,
    railMode,
    recomputedSha256PayloadHash,
    recomputedHoldPaymentHash,
    checks,
    verifiedAt,
  };
}
