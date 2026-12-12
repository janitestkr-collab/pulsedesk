import { getExpertById } from "./experts.js";
import { MAX_INTERVALS } from "./session-policy.js";
import { RUSD_UDT_SPEC, shannonsToHex, usdToRusdUnits } from "./units.js";
import type { FiberNewInvoiceRpcParams } from "./types.js";

export const HOSTED_TARGET = "0.11.0-rc2";
export const MAX_QUOTE_SLICES = MAX_INTERVALS;

export interface RusdQuote {
  expertId: string;
  asset: "RUSD";
  currency: "Fibt";
  settled: false;
  slices: number;
  openingUnits: string;
  sliceUnits: string;
  totalUnits: string;
  totalHex: string;
  total: string;
}

/** Desk prices are cent-denominated. Do all multiplication in integer UDT units. */
export function quoteRusd(expertId: string, slices: number): RusdQuote {
  const expert = getExpertById(expertId);
  if (!expert || !Number.isInteger(slices) || slices < 0 || slices > MAX_QUOTE_SLICES) {
    throw new RangeError("Choose a listed expert and 0 to 120 whole 30-second intervals.");
  }
  const opening = usdToRusdUnits(expert.openingHoldUsd);
  const slice = usdToRusdUnits(expert.rateUsdPerSlice);
  const total = opening + slice * BigInt(slices);
  const cents = total / 1_000_000n;
  return {
    expertId, asset: "RUSD", currency: "Fibt", settled: false, slices,
    openingUnits: String(opening), sliceUnits: String(slice),
    totalUnits: String(total), totalHex: shannonsToHex(total),
    total: String(cents / 100n) + "." + String(cents % 100n).padStart(2, "0"),
  };
}

export function parseRusdQuote(query: URLSearchParams): RusdQuote {
  const count = query.get("slices") ?? "";
  if (query.getAll("expert").length !== 1 || query.getAll("slices").length !== 1 ||
      !/^(0|[1-9]\d{0,2})$/.test(count)) throw new RangeError("Invalid quote parameters.");
  return quoteRusd(query.get("expert")!, Number(count));
}

function checkedQuote(q: RusdQuote): RusdQuote {
  const expected = quoteRusd(q.expertId, q.slices);
  if (Object.keys(expected).some((k) => expected[k as keyof RusdQuote] !== q[k as keyof RusdQuote])) {
    throw new RangeError("Quote no longer matches the listed price.");
  }
  return expected;
}

const hash32 = (v: unknown): v is string =>
  typeof v === "string" && /^0x[0-9a-fA-F]{64}$/.test(v) && !/^0x0+$/.test(v);

export function isPudgeRusd(script: unknown): boolean {
  if (!isRecord(script)) return false;
  const expected = RUSD_UDT_SPEC.script;
  return script.hash_type === expected.hash_type &&
    typeof script.args === "string" && script.args.toLowerCase() === expected.args &&
    typeof script.code_hash === "string" && script.code_hash.toLowerCase() === expected.code_hash;
}

/** A hosted tenant must supply a client-generated hash even for additional intervals. */
export function buildHostedInvoice(
  quote: RusdQuote, index: number, paymentHash: string,
): FiberNewInvoiceRpcParams {
  const q = checkedQuote(quote);
  if (!Number.isInteger(index) || index < 0 || index > q.slices || !hash32(paymentHash)) {
    throw new RangeError("A quoted interval and a fresh 32-byte payment hash are required.");
  }
  return {
    amount: shannonsToHex(BigInt(index === 0 ? q.openingUnits : q.sliceUnits)),
    currency: q.currency, expiry: "0xe10", hash_algorithm: "sha256",
    payment_hash: paymentHash, udt_type_script: { ...RUSD_UDT_SPEC.script },
  };
}

// get_invoice returns an Attribute::UdtScript as Molecule hex, unlike new_invoice.
// Fixed testnet RUSD Script table: 85 bytes, offsets 16/48/49, type=1, 32-byte args.
const encodedScript = "0x55000000100000003000000031000000" +
  RUSD_UDT_SPEC.script.code_hash.slice(2) + "0120000000" + RUSD_UDT_SPEC.script.args.slice(2);

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function singleAttribute(attrs: unknown[], name: string) {
  const items = attrs.filter(isRecord).filter((a) => Object.hasOwn(a, name));
  return items.length === 1 ? items[0][name] : undefined;
}

async function matchesPayment(entry: unknown, units: string, seen: Set<string>): Promise<boolean> {
  if (!isRecord(entry) || !isRecord(entry.invoice) || !isRecord(entry.payment)) return false;
  const { invoice: result, payment, paymentHash } = entry;
  const invoice = result.invoice;
  if (result.status !== "Paid" || payment.status !== "Success" || !hash32(paymentHash) ||
      !isRecord(invoice) || invoice.currency !== "Fibt" || !isRecord(invoice.data) ||
      !Array.isArray(invoice.data.attrs) || typeof invoice.amount !== "string" ||
      !/^0x[0-9a-f]{1,32}$/i.test(invoice.amount) || BigInt(invoice.amount) !== BigInt(units) ||
      payment.payment_hash !== paymentHash || invoice.data.payment_hash !== paymentHash ||
      !hash32(payment.payment_preimage) || seen.has(paymentHash.toLowerCase())) return false;
  const script = singleAttribute(invoice.data.attrs, "udt_script");
  if (typeof script !== "string" || script.toLowerCase() !== encodedScript ||
      singleAttribute(invoice.data.attrs, "hash_algorithm") !== "sha256") return false;
  const bytes = Uint8Array.from(payment.payment_preimage.slice(2).match(/../g)!, x => parseInt(x, 16));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const hash = "0x" + Array.from(digest, b => b.toString(16).padStart(2, "0")).join("");
  if (hash !== paymentHash.toLowerCase()) return false;
  seen.add(hash);
  return true;
}

/**
 * Reconcile trusted get_invoice / get_payment results against locally saved hashes.
 * A consistent transcript alone cannot authenticate its source or prove chain finality.
 */
export async function verifyRusdSettlement(quote: RusdQuote, entries: unknown) {
  const fail = { valid: false, verifiedUnits: "0", count: 0 };
  let q: RusdQuote;
  try { q = checkedQuote(quote); } catch { return fail; }
  if (!Array.isArray(entries) || entries.length !== q.slices + 1) return fail;
  const seen = new Set<string>();
  for (let i = 0; i < entries.length; i++) {
    if (!await matchesPayment(entries[i], i === 0 ? q.openingUnits : q.sliceUnits, seen)) return fail;
  }
  return { valid: true, verifiedUnits: q.totalUnits, count: seen.size };
}
