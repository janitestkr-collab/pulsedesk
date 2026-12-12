import { HOSTED_TARGET, isPudgeRusd, type RusdQuote } from "@pulsedesk/shared";

export interface HostedLspConfig {
  url?: string;
  token?: string;
  publicKey?: string;
}

export function hostedLspFromEnv(): HostedLspConfig {
  return {
    url: process.env.FIBER_LSP_RPC,
    token: process.env.FIBER_LSP_TENANT_TOKEN,
    publicKey: process.env.FIBER_LSP_PUBLIC_KEY,
  };
}

function parseConfig({ url, token, publicKey }: HostedLspConfig) {
  if (!url || !token || !publicKey || !/^(02|03)[a-f0-9]{64}$/i.test(publicKey) ||
      !/^[A-Za-z0-9_+\/-]+={0,2}$/.test(token)) return null;
  let endpoint: URL;
  try { endpoint = new URL(url); } catch { return null; }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname);
  if (endpoint.username || endpoint.password || endpoint.search || endpoint.hash ||
      (endpoint.protocol !== "https:" && !(loopback && endpoint.protocol === "http:"))) return null;
  return { endpoint, token, publicKey: publicKey.toLowerCase() };
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// Only private two-way channels qualify for this desk. Do not combine channels or
// count pending TLCs. remote_balance is the peer's currently available amount.
function inbound(channel: unknown, publicKey: string): bigint | null {
  if (!object(channel) || !object(channel.state) || channel.state.state_name !== "ChannelReady" ||
      channel.enabled !== true || channel.is_public !== false || channel.is_one_way !== false ||
      channel.channel_features !== "0x1" || channel.pubkey !== publicKey ||
      !isPudgeRusd(channel.funding_udt_type_script) ||
      typeof channel.channel_id !== "string" || !/^0x[0-9a-f]{64}$/i.test(channel.channel_id) ||
      typeof channel.remote_balance !== "string" || !/^0x[0-9a-f]{1,32}$/i.test(channel.remote_balance)) {
    return null;
  }
  return BigInt(channel.remote_balance);
}

/**
 * Tenant-scoped inspection only. rc2 does not let a tenant call node_info,
 * lsp_get_status or ordinary open_channel. Never forward the operator's secrets,
 * account identifiers, RPC errors, channel IDs or tenant filesystem paths.
 */
export async function inspectHostedLsp(config: HostedLspConfig, quote: RusdQuote) {
  const summary = {
    targetVersion: HOSTED_TARGET, rpcVersionVerified: false, settled: false,
    checked: false, requiredUnits: quote.totalUnits, asset: quote.asset,
  };
  if (!config.url && !config.token && !config.publicKey) return { ...summary, state: "not_configured" };
  const target = parseConfig(config);
  if (!target) return { ...summary, state: "invalid_config" };
  const unavailable = { ...summary, state: "unavailable" };
  try {
    const res = await fetch(target.endpoint, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(3500),
      headers: { authorization: "Bearer " + target.token, "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0", id: 1, method: "list_channels",
        params: [{ pubkey: target.publicKey, include_closed: false }],
      }),
    });
    if (!res.ok || !res.body) return unavailable;
    const chunks: Buffer[] = [];
    let length = 0;
    for await (const chunk of res.body) {
      length += chunk.byteLength;
      if (length > 1_048_576) return unavailable;
      chunks.push(Buffer.from(chunk));
    }
    const rpc: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!object(rpc) || rpc.jsonrpc !== "2.0" || rpc.id !== 1 || rpc.error != null ||
        !object(rpc.result) || !Array.isArray(rpc.result.channels)) return unavailable;
    let best: bigint | null = null;
    for (const channel of rpc.result.channels) {
      const capacity = inbound(channel, target.publicKey);
      if (capacity !== null && (best === null || capacity > best)) best = capacity;
    }
    return {
      ...summary, checked: true, maxInboundUnits: best?.toString() ?? null,
      state: best === null ? "no_matching_channel"
        : best < BigInt(quote.totalUnits) ? "insufficient_capacity" : "capacity_available",
    };
  } catch {
    return unavailable;
  }
}
