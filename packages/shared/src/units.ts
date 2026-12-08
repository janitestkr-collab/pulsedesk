export const SHANNONS_PER_CKB = 100_000_000n;
export const SHANNONS_PER_CKB_NUMBER = 100_000_000;

/**
 * Illustrative Pudge Testnet CKB -> USD display rate aligned with PRODUCT_CONTRACT.md:
 * 2 CKB = $0.50 per 30s slice, 10 CKB = $2.50 opening hold.
 * Production path uses native Fiber RUSD stablecoin UDT channels (zero price volatility).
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

export function formatCkb(ckb: number): string {
  const normalized = round4(ckb);
  return `${normalized.toFixed(normalized % 1 === 0 ? 2 : Math.abs((normalized * 10) % 1) < 1e-6 ? 1 : 2)} CKB`;
}

export function formatUsd(usd: number): string {
  return `$${round2(usd).toFixed(2)}`;
}
