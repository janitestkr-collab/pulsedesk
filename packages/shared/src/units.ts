import type {
  FiberNewInvoiceRpcParams,
  FiberOpenChannelRpcParams,
  FiberUdtAssetSpec,
  RusdProtocolSpecResponse,
  RuntimeMode,
  SettlementAsset,
} from "./types.js";

export const SHANNONS_PER_CKB = 100_000_000n;
export const SHANNONS_PER_CKB_NUMBER = 100_000_000;

export const RUSD_DECIMALS = 8 as const;
export const RUSD_BASE_UNITS_PER_TOKEN = 100_000_000n;
export const RUSD_BASE_UNITS_PER_TOKEN_NUMBER = 100_000_000;

/**
 * Verified fnn v0.10.1 CKB Pudge Testnet RUSD UDT Type Script specification,
 * extracted directly from official fnn v0.10.1 `config/testnet/config.yml` (`ckb.udt_whitelist`).
 */
export const RUSD_UDT_SPEC: FiberUdtAssetSpec = {
  name: "RUSD",
  symbol: "RUSD",
  network: "CKB Pudge Testnet",
  fnnVersion: "0.10.1",
  sourceConfig: "fnn v0.10.1 config/testnet/config.yml (ckb.udt_whitelist)",
  currency: "Fibt",
  decimals: 8,
  baseUnitsPerToken: "100000000",
  usdPeg: 1,
  code_hash: "0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a",
  hash_type: "type",
  args: "0x878fcc6f1f08d48e87bb1c3b3d5083f23f8a39c5d5c764f253b55b998526439b",
  script: {
    code_hash: "0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a",
    hash_type: "type",
    args: "0x878fcc6f1f08d48e87bb1c3b3d5083f23f8a39c5d5c764f253b55b998526439b",
  },
  cell_deps: [
    {
      type_id: {
        code_hash: "0x00000000000000000000000000000000000000000000000000545950455f4944",
        hash_type: "type",
        args: "0x97d30b723c0b2c66e9cb8d4d0df4ab5d7222cbb00d4a9a2055ce2e5d7f0d8b0f",
      },
    },
  ],
  auto_accept_amount: 1_000_000_000,
  auto_accept_amount_hex: "0x3b9aca00",
  min_tlc_value: "0x0",
  min_tlc_value_decimal: 0,
  recommended_slice_min_tlc_value: "0xf4240",
  recommended_slice_min_tlc_usd: 0.01,
};

/**
 * Illustrative Pudge Testnet CKB -> USD display rate:
 * 2 CKB = $0.50 per 30s slice, 10 CKB = $2.50 opening hold.
 * No conversion or exchange takes place.
 */
export const DISPLAY_USD_PER_CKB = 0.25;

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round4(value: number): number {
  return Math.round((value + Number.EPSILON) * 10_000) / 10_000;
}

export function round1(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

export function ckbToShannons(ckb: number): bigint {
  if (!Number.isFinite(ckb) || ckb < 0) {
    throw new RangeError(`Invalid CKB amount: ${ckb}`);
  }
  return BigInt(Math.round(ckb * SHANNONS_PER_CKB_NUMBER));
}

export function parseShannons(value: bigint | number | string): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new RangeError(`Invalid shannons number: ${value}`);
    return BigInt(Math.trunc(value));
  }
  const trimmed = value.trim();
  if (trimmed.startsWith("0x") || trimmed.startsWith("0X")) {
    return BigInt(trimmed);
  }
  return BigInt(trimmed);
}

export function shannonsToCkb(value: bigint | number | string): number {
  const shannons = parseShannons(value);
  return round4(Number(shannons) / SHANNONS_PER_CKB_NUMBER);
}

export function shannonsToHex(value: bigint | number): string {
  const shannons = typeof value === "bigint" ? value : BigInt(Math.trunc(value));
  if (shannons < 0n) {
    throw new RangeError(`Negative shannons cannot be encoded as hex: ${shannons}`);
  }
  return `0x${shannons.toString(16)}`;
}

export function hexToShannons(hex: string): bigint {
  if (typeof hex !== "string" || !/^0x[0-9a-fA-F]+$/.test(hex.trim())) {
    throw new RangeError(`Invalid hex shannons string: ${hex}`);
  }
  return BigInt(hex.trim());
}

export function ckbToUsd(ckb: number, usdPerCkb = DISPLAY_USD_PER_CKB): number {
  return round2(ckb * usdPerCkb);
}

export function usdToCkb(usd: number, usdPerCkb = DISPLAY_USD_PER_CKB): number {
  if (!Number.isFinite(usd) || usd < 0) {
    throw new RangeError(`Invalid USD amount: ${usd}`);
  }
  if (!Number.isFinite(usdPerCkb) || usdPerCkb <= 0) {
    throw new RangeError(`Invalid usdPerCkb rate: ${usdPerCkb}`);
  }
  return round4(usd / usdPerCkb);
}

/**
 * Converts a USD amount to exact RUSD base units (8 decimals: 1 RUSD = 10^8 base units).
 */
export function usdToRusdUnits(usd: number): bigint {
  const units = Math.round(usd * RUSD_BASE_UNITS_PER_TOKEN_NUMBER);
  // Reject rounding across the eighth decimal, including tiny positive amounts.
  if (!Number.isSafeInteger(units) || units < 0 || units / RUSD_BASE_UNITS_PER_TOKEN_NUMBER !== usd) {
    throw new RangeError("RUSD requires an exact, nonnegative amount with at most 8 decimals.");
  }
  return BigInt(units);
}

/**
 * Converts RUSD base units (decimal string, hex `0x...`, number, or bigint) back to USD.
 */
export function rusdUnitsToUsd(value: bigint | number | string): number {
  const units = parseShannons(value);
  if (units < 0n || units > BigInt(Number.MAX_SAFE_INTEGER) ||
      (typeof value === "number" && !Number.isSafeInteger(value))) {
    throw new RangeError("Invalid RUSD base units.");
  }
  return Number(units) / RUSD_BASE_UNITS_PER_TOKEN_NUMBER;
}

export interface BuildUdtInvoiceInput {
  amountUsd: number;
  asset: SettlementAsset;
  currency?: "Fibt" | "Fibb";
  description?: string;
  expirySec?: number;
  paymentHash?: string;
  paymentPreimage?: string;
  hashAlgorithm?: "sha256" | "ckb_hash";
  usdPerCkb?: number;
}

/**
 * Builds exact `fnn v0.10.1` `new_invoice` JSON-RPC params for either native CKB
 * or dollar-pegged RUSD UDT (identical wire contract, adding `udt_type_script` for RUSD).
 */
export function buildUdtInvoiceParams(input: BuildUdtInvoiceInput): FiberNewInvoiceRpcParams {
  if (!Number.isFinite(input.amountUsd) || input.amountUsd <= 0) {
    throw new RangeError(`Invoice amountUsd must be a positive finite number, got: ${input.amountUsd}`);
  }
  if (input.paymentHash && input.paymentPreimage) {
    throw new Error(
      "Fiber new_invoice forbids setting both paymentHash and paymentPreimage simultaneously.",
    );
  }

  const baseUnits =
    input.asset === "RUSD"
      ? usdToRusdUnits(input.amountUsd)
      : ckbToShannons(usdToCkb(input.amountUsd, input.usdPerCkb ?? DISPLAY_USD_PER_CKB));

  const expirySec = input.expirySec ?? 3600;
  if (!Number.isSafeInteger(expirySec) || expirySec <= 0) {
    throw new RangeError(`Invalid expirySec: ${expirySec}`);
  }

  const params: FiberNewInvoiceRpcParams = {
    amount: shannonsToHex(baseUnits),
    currency: input.currency ?? "Fibt",
    expiry: shannonsToHex(Math.trunc(expirySec)),
    hash_algorithm: input.hashAlgorithm ?? "sha256",
  };

  if (input.description !== undefined) {
    params.description = input.description;
  }
  if (input.paymentHash !== undefined) {
    params.payment_hash = input.paymentHash;
  }
  if (input.paymentPreimage !== undefined) {
    params.payment_preimage = input.paymentPreimage;
  }
  if (input.asset === "RUSD") {
    params.udt_type_script = { ...RUSD_UDT_SPEC.script };
  }

  return params;
}

export interface BuildUdtOpenChannelInput {
  peerPubkey: string;
  fundingUsd: number;
  asset: SettlementAsset;
  publicChannel?: boolean;
  tlcMinValueHex?: string;
  usdPerCkb?: number;
}

/**
 * Builds exact `fnn v0.10.1` `open_channel` JSON-RPC params for either native CKB
 * or dollar-pegged RUSD UDT channels.
 */
export function buildUdtOpenChannelParams(
  input: BuildUdtOpenChannelInput,
): FiberOpenChannelRpcParams {
  if (!input.peerPubkey || !input.peerPubkey.trim()) {
    throw new RangeError("peerPubkey is required for open_channel params.");
  }
  if (!Number.isFinite(input.fundingUsd) || input.fundingUsd <= 0) {
    throw new RangeError(`fundingUsd must be positive, got: ${input.fundingUsd}`);
  }

  const fundingUnits =
    input.asset === "RUSD"
      ? usdToRusdUnits(input.fundingUsd)
      : ckbToShannons(usdToCkb(input.fundingUsd, input.usdPerCkb ?? DISPLAY_USD_PER_CKB));

  const params: FiberOpenChannelRpcParams = {
    pubkey: input.peerPubkey.trim(),
    funding_amount: shannonsToHex(fundingUnits),
    public: input.publicChannel ?? true,
    tlc_min_value: input.tlcMinValueHex ?? RUSD_UDT_SPEC.min_tlc_value,
  };

  if (input.asset === "RUSD") {
    params.funding_udt_type_script = { ...RUSD_UDT_SPEC.script };
  }

  return params;
}

export interface BuildRusdProtocolSpecOptions {
  mode: RuntimeMode;
  expertNodePubkey: string;
  sampleHoldPaymentHash: string;
  liveNodeUdtWhitelist?: unknown[];
  timestamp?: string;
}

/**
 * Builds the `GET /api/protocol/rusd-spec` response payload exposing copyable,
 * verified `fnn v0.10.1` RUSD UDT channel and invoice JSON-RPC calls alongside
 * an honest disclosure that the live Pudge testnet demo settles in Fibt CKB.
 */
export function buildRusdProtocolSpec(
  options: BuildRusdProtocolSpecOptions,
): RusdProtocolSpecResponse {
  const openChannelParams = buildUdtOpenChannelParams({
    peerPubkey: options.expertNodePubkey,
    fundingUsd: 100,
    asset: "RUSD",
    publicChannel: true,
    tlcMinValueHex: RUSD_UDT_SPEC.min_tlc_value,
  });

  const holdInvoiceRusdParams = buildUdtInvoiceParams({
    amountUsd: 2.5,
    asset: "RUSD",
    currency: "Fibt",
    description: "PulseDesk Protected Opening Hold — $2.50 RUSD (hash-only HTLC)",
    expirySec: 3600,
    paymentHash: options.sampleHoldPaymentHash,
    hashAlgorithm: "sha256",
  });

  const sliceRusdParams = buildUdtInvoiceParams({
    amountUsd: 0.5,
    asset: "RUSD",
    currency: "Fibt",
    description: "PulseDesk Streaming 30s Slice — $0.50 RUSD",
    expirySec: 3600,
    hashAlgorithm: "sha256",
  });

  const sliceCkbParams = buildUdtInvoiceParams({
    amountUsd: 0.5,
    asset: "CKB",
    currency: "Fibt",
    description: "PulseDesk Streaming 30s Slice — 2.00 CKB ($0.50 demo display)",
    expirySec: 3600,
    hashAlgorithm: "sha256",
  });

  return {
    ok: true,
    mode: options.mode,
    activeDemoAsset: "CKB",
    activeDemoCurrency: "Fibt",
    honestDisclosure:
      "The recorded Pudge run used native CKB. These standalone v0.10.1 examples do not submit payments. Never reuse a sample hash. Hosted tenants need external funding and a fresh hash for each invoice.",
    rusdSpec: RUSD_UDT_SPEC,
    examples: {
      openChannelRusd100Usd: {
        jsonrpc: "2.0",
        id: 1,
        method: "open_channel",
        params: [openChannelParams],
      },
      holdInvoiceRusd250Usd: {
        jsonrpc: "2.0",
        id: 2,
        method: "new_invoice",
        params: [holdInvoiceRusdParams],
      },
      streamingSliceRusd050Usd: {
        jsonrpc: "2.0",
        id: 3,
        method: "new_invoice",
        params: [sliceRusdParams],
      },
      streamingSliceCkb050Usd: {
        jsonrpc: "2.0",
        id: 4,
        method: "new_invoice",
        params: [sliceCkbParams],
      },
    },
    ...(options.liveNodeUdtWhitelist !== undefined
      ? { liveNodeUdtWhitelist: options.liveNodeUdtWhitelist }
      : {}),
    timestamp: options.timestamp ?? new Date().toISOString(),
  };
}

export function formatCkb(ckb: number): string {
  const normalized = round4(ckb);
  return `${normalized.toFixed(normalized % 1 === 0 ? 2 : Math.abs((normalized * 10) % 1) < 1e-6 ? 1 : 2)} CKB`;
}

export function formatUsd(usd: number): string {
  return `$${round2(usd).toFixed(2)}`;
}
