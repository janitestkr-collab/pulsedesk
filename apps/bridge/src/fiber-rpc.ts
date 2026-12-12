import { performance } from "node:perf_hooks";
import {
  RUSD_UDT_SPEC,
  buildUdtInvoiceParams,
  buildUdtOpenChannelParams,
  type FiberNewInvoiceRpcParams,
  type FiberOpenChannelRpcParams,
  type FiberScript,
} from "@pulsedesk/shared";

export { RUSD_UDT_SPEC, buildUdtInvoiceParams, buildUdtOpenChannelParams };

export interface FiberUdtCfgInfo {
  name: string;
  script: FiberScript;
  auto_accept_amount?: string | number | null;
  cell_deps?: unknown[];
}

export interface FiberNodeInfo {
  version: string;
  commit_hash: string;
  pubkey: string;
  addresses: string[];
  chain_hash: string;
  tlc_min_value?: string;
  udt_cfg_infos?: FiberUdtCfgInfo[];
  default_funding_lock_script?: {
    code_hash: string;
    hash_type: string;
    args: string;
  };
}

export interface FiberPeer {
  pubkey: string;
  address: string;
}

export interface FiberChannel {
  channel_id: string;
  funding_udt_type_script?: FiberScript | null;
  enabled?: boolean;
  pubkey: string;
  channel_outpoint: string | null;
  local_balance: string;
  offered_tlc_balance: string;
  remote_balance: string;
  received_tlc_balance: string;
  state: {
    state_name: string;
    state_flags?: string;
  };
  failure_detail?: string | null;
}

export type FiberNewInvoiceParams = FiberNewInvoiceRpcParams;

export type FiberOpenChannelParams = FiberOpenChannelRpcParams;

export interface FiberOpenChannelResult {
  temporary_channel_id: string;
}

export interface FiberNewInvoiceResult {
  invoice_address: string;
  invoice: {
    currency: string;
    amount: string;
    data: {
      timestamp: string;
      payment_hash: string;
      attrs: unknown[];
    };
  };
}

export interface FiberGetInvoiceResult {
  invoice_address: string;
  status: "Open" | "Received" | "Paid" | "Expired" | "Cancelled";
  invoice: FiberNewInvoiceResult["invoice"];
}

export interface FiberPaymentResult {
  payment_hash: string;
  payment_preimage?: string | null;
  status: "Created" | "Inflight" | "Success" | "Failed";
  created_at?: string;
  last_updated_at?: string;
  failed_error?: string | null;
  fee?: string;
}

export interface RpcCallResult<T> {
  result: T;
  latencyMs: number;
}

export class FiberRpcError extends Error {
  readonly method: string;
  readonly rpcUrl: string;
  readonly code?: number;
  readonly data?: unknown;

  constructor(method: string, rpcUrl: string, message: string, code?: number, data?: unknown) {
    super(`Fiber RPC ${method} @ ${rpcUrl} failed: ${message}`);
    this.name = "FiberRpcError";
    this.method = method;
    this.rpcUrl = rpcUrl;
    this.code = code;
    this.data = data;
  }
}

export class FiberRpcClient {
  readonly label: "nodeA" | "nodeB";
  readonly rpcUrl: string;
  private reqId = 1;

  constructor(label: "nodeA" | "nodeB", rpcUrl: string) {
    this.label = label;
    this.rpcUrl = rpcUrl;
  }

  async call<T>(method: string, params: unknown[] = [], timeoutMs = 15_000): Promise<RpcCallResult<T>> {
    const id = this.reqId++;
    const started = performance.now();

    let response: Response;
    try {
      response = await fetch(this.rpcUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "pulsedesk-bridge/0.1",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id,
          method,
          params,
        }),
        signal: AbortSignal.timeout(timeoutMs),
        redirect: "error",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new FiberRpcError(method, this.rpcUrl, `network error: ${msg}`);
    }

    const latencyMs = Math.round((performance.now() - started) * 10) / 10;

    if (!response.ok) {
      throw new FiberRpcError(method, this.rpcUrl, `HTTP ${response.status} ${response.statusText}`);
    }

    const payload = (await response.json()) as {
      jsonrpc: string;
      id: number;
      result?: T;
      error?: { code?: number; message?: string; data?: unknown } | null;
    };

    if (payload?.jsonrpc !== "2.0" || payload.id !== id || (!payload.error && !("result" in payload))) {
      throw new FiberRpcError(method, this.rpcUrl, "Invalid JSON-RPC response.");
    }
    if (payload.error) {
      throw new FiberRpcError(
        method,
        this.rpcUrl,
        payload.error.message ?? JSON.stringify(payload.error),
        payload.error.code,
        payload.error.data,
      );
    }

    return { result: payload.result as T, latencyMs };
  }

  nodeInfo() {
    return this.call<FiberNodeInfo>("node_info", []);
  }

  listPeers() {
    return this.call<{ peers: FiberPeer[] }>("list_peers", []);
  }

  connectPeer(params: { address?: string; pubkey?: string; save?: boolean }) {
    return this.call<null>("connect_peer", [params]);
  }

  listChannels(params: { pubkey?: string; include_closed?: boolean } = {}) {
    return this.call<{ channels: FiberChannel[] }>("list_channels", [params]);
  }

  openChannel(params: FiberOpenChannelParams) {
    return this.call<FiberOpenChannelResult>("open_channel", [params]);
  }

  newInvoice(params: FiberNewInvoiceParams) {
    return this.call<FiberNewInvoiceResult>("new_invoice", [params]);
  }

  getInvoice(paymentHash: string) {
    return this.call<FiberGetInvoiceResult>("get_invoice", [{ payment_hash: paymentHash }]);
  }

  cancelInvoice(paymentHash: string) {
    return this.call<FiberGetInvoiceResult>("cancel_invoice", [{ payment_hash: paymentHash }]);
  }

  settleInvoice(paymentHash: string, paymentPreimage: string) {
    return this.call<null>("settle_invoice", [
      { payment_hash: paymentHash, payment_preimage: paymentPreimage },
    ]);
  }

  sendPayment(invoice: string) {
    return this.call<FiberPaymentResult>("send_payment", [{ invoice }]);
  }

  getPayment(paymentHash: string) {
    return this.call<FiberPaymentResult>("get_payment", [{ payment_hash: paymentHash }]);
  }
}

export async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function pollUntil<T>(
  fn: () => Promise<T>,
  predicate: (val: T) => boolean,
  options: { timeoutMs: number; intervalMs: number; label: string },
): Promise<T> {
  const deadline = performance.now() + options.timeoutMs;
  let lastVal: T | undefined;
  let lastErr: unknown;

  while (performance.now() < deadline) {
    try {
      const val = await fn();
      lastVal = val;
      if (predicate(val)) {
        return val;
      }
    } catch (err) {
      lastErr = err;
    }
    await sleep(options.intervalMs);
  }

  const detail = lastErr
    ? `last error: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`
    : `last value: ${JSON.stringify(lastVal)}`;
  throw new Error(`Timed out waiting for ${options.label} after ${options.timeoutMs}ms (${detail})`);
}
