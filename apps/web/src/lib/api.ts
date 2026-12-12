import type {
  ChannelSnapshot,
  ChatMessage,
  CreateSessionInput,
  DemoSpeed,
  ExpertWithAffordability,
  FiberRpcAuditEvent,
  HoldInvoiceRecord,
  PortableIncomeReceipt,
  ReceiptVerificationResult,
  RusdProtocolSpecResponse,
  RusdQuote,
  RuntimeMode,
  SessionReceipt,
  SessionRecord,
  SliceReceipt,
  StatusResponse,
} from "@pulsedesk/shared";

export type RailPreference = "sandbox" | "live_bridge";

export const LOCAL_BRIDGE_BASE_URL = "http://127.0.0.1:3001";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function getApiBaseUrl(rail: RailPreference): string {
  return rail === "live_bridge" ? LOCAL_BRIDGE_BASE_URL : "";
}

async function requestJson<T>(
  rail: RailPreference,
  path: string,
  init: RequestInit = {},
  timeoutMs = 15_000,
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const url = `${getApiBaseUrl(rail)}${path}`;

  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "X-PulseDesk-Client": "web-ui",
        ...(init.headers ?? {}),
      },
    });

    const text = await response.text();
    let parsed: Record<string, unknown> = {};
    if (text) {
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        parsed = { error: text };
      }
    }

    if (!response.ok) {
      const code = typeof parsed.code === "string" ? parsed.code : `HTTP_${response.status}`;
      const message =
        typeof parsed.error === "string"
          ? parsed.error
          : `Request failed with status ${response.status}`;
      throw new ApiError(response.status, code, message);
    }

    // Anchor the countdown to the service clock, including after a reload.
    const serviceTime = Date.parse(response.headers.get("Date") ?? "");
    if (parsed.session && Number.isFinite(serviceTime)) parsed.serviceTime = serviceTime;
    return parsed as unknown as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError(408, "TIMEOUT", "Connection timed out. Check that the rail service is running.");
    }
    throw new ApiError(
      0,
      "NETWORK_UNREACHABLE",
      rail === "live_bridge"
        ? "Local Fiber Bridge (:3001) is not running on this machine."
        : "Unable to reach the PulseDesk API.",
    );
  } finally {
    window.clearTimeout(timer);
  }
}

export interface ExpertsResponse {
  mode: RuntimeMode;
  channel: ChannelSnapshot;
  experts: ExpertWithAffordability[];
}

export interface AuditLogResponse {
  mode: RuntimeMode;
  count: number;
  events: FiberRpcAuditEvent[];
}

export interface SessionEnvelope {
  mode: RuntimeMode;
  session: SessionRecord;
  serviceTime?: number;
}

export interface LockHoldResponse {
  mode: RuntimeMode;
  session: SessionRecord;
  hold: HoldInvoiceRecord;
  channel: ChannelSnapshot;
  latencyMs: number;
  auditEvents: FiberRpcAuditEvent[];
}

export interface CancelHoldResponse {
  mode: RuntimeMode;
  session: SessionRecord;
  refundMs: number;
  refundedCkb: number;
  refundedUsd: number;
  shannonsLost: number;
  channel: ChannelSnapshot;
  receipt: SessionReceipt;
  auditEvents: FiberRpcAuditEvent[];
}

export interface JoinStartResponse {
  mode: RuntimeMode;
  session: SessionRecord;
  settleMs: number;
  channel: ChannelSnapshot;
  auditEvents: FiberRpcAuditEvent[];
}

export interface TickSliceResponse {
  mode: RuntimeMode;
  session: SessionRecord;
  slice: SliceReceipt;
  channel: ChannelSnapshot;
  auditEvents: FiberRpcAuditEvent[];
}

export interface EndSessionResponse {
  mode: RuntimeMode;
  session: SessionRecord;
  receipt: SessionReceipt;
  portableReceipt?: PortableIncomeReceipt;
  channel: ChannelSnapshot;
}

export const pulseApi = {
  probeLocalBridge(): Promise<{ ok: boolean; mode: RuntimeMode; bridgeUrl?: string }> {
    return requestJson("live_bridge", "/api/health", { method: "GET" }, 2_500);
  },

  getStatus(rail: RailPreference): Promise<StatusResponse> {
    return requestJson(rail, "/api/status", { method: "GET" });
  },

  getExperts(rail: RailPreference): Promise<ExpertsResponse> {
    return requestJson(rail, "/api/experts", { method: "GET" });
  },

  getAuditLog(rail: RailPreference, limit = 80): Promise<AuditLogResponse> {
    return requestJson(rail, `/api/audit-log?limit=${limit}`, { method: "GET" });
  },

  resetSandbox(): Promise<{ mode: RuntimeMode; channel: ChannelSnapshot }> {
    return requestJson("sandbox", "/api/sandbox/reset", { method: "POST", body: "{}" });
  },

  createSession(rail: RailPreference, input: CreateSessionInput): Promise<SessionEnvelope> {
    return requestJson(rail, "/api/sessions", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  getSession(rail: RailPreference, sessionId: string): Promise<SessionEnvelope> {
    return requestJson(rail, `/api/sessions/${encodeURIComponent(sessionId)}`, { method: "GET" });
  },

  lockHold(rail: RailPreference, sessionId: string, maxSlices?: number): Promise<LockHoldResponse> {
    return requestJson(rail, `/api/sessions/${encodeURIComponent(sessionId)}/lock-hold`, {
      method: "POST",
      body: JSON.stringify({ maxSlices }),
    });
  },

  cancelHold(rail: RailPreference, sessionId: string, reason?: string): Promise<CancelHoldResponse> {
    return requestJson(rail, `/api/sessions/${encodeURIComponent(sessionId)}/cancel-hold`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    });
  },

  joinStart(rail: RailPreference, sessionId: string): Promise<JoinStartResponse> {
    return requestJson(rail, `/api/sessions/${encodeURIComponent(sessionId)}/join-start`, {
      method: "POST",
      body: "{}",
    });
  },

  tickSlice(rail: RailPreference, sessionId: string, expectedIndex: number): Promise<TickSliceResponse> {
    return requestJson(rail, `/api/sessions/${encodeURIComponent(sessionId)}/tick-slice`, {
      method: "POST",
      body: JSON.stringify({ expectedIndex }),
    });
  },

  postChat(
    rail: RailPreference,
    sessionId: string,
    payload: { sender: "learner" | "expert"; text: string },
  ): Promise<{ mode: RuntimeMode; message: ChatMessage; session: SessionRecord }> {
    return requestJson(rail, `/api/sessions/${encodeURIComponent(sessionId)}/chat`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateScratchpad(
    rail: RailPreference,
    sessionId: string,
    content: string,
  ): Promise<{ mode: RuntimeMode; scratchpad: string; updatedAt: string; session: SessionRecord }> {
    return requestJson(rail, `/api/sessions/${encodeURIComponent(sessionId)}/scratchpad`, {
      method: "POST",
      body: JSON.stringify({ content }),
    });
  },

  heartbeat(
    rail: RailPreference,
    sessionId: string,
    payload: {
      role?: "learner" | "expert";
      disconnect?: boolean;
      reconnect?: boolean;
      reason?: string;
    },
  ): Promise<{ mode: RuntimeMode; presence: SessionRecord["presence"]; session: SessionRecord }> {
    return requestJson(rail, `/api/sessions/${encodeURIComponent(sessionId)}/heartbeat`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  setSpeed(rail: RailPreference, sessionId: string, demoSpeed: DemoSpeed): Promise<SessionEnvelope> {
    return requestJson(rail, `/api/sessions/${encodeURIComponent(sessionId)}/speed`, {
      method: "POST",
      body: JSON.stringify({ demoSpeed }),
    });
  },

  endSession(
    rail: RailPreference,
    sessionId: string,
    payload: { endedBy?: "learner" | "expert"; reason?: string } = {},
  ): Promise<EndSessionResponse> {
    return requestJson(rail, `/api/sessions/${encodeURIComponent(sessionId)}/end`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  verifyReceipt(
    rail: RailPreference,
    receipt: PortableIncomeReceipt | Record<string, unknown>,
    expectedIssuerPublicKeyHex?: string,
  ): Promise<ReceiptVerificationResult> {
    return requestJson(rail, "/api/receipts/verify", {
      method: "POST",
      body: JSON.stringify({
        receipt,
        ...(expectedIssuerPublicKeyHex ? { expectedIssuerPublicKeyHex } : {}),
      }),
    });
  },

  quote(rail: RailPreference, expert: string, slices: number) {
    const query = new URLSearchParams({ expert, slices: String(slices) });
    return requestJson<RusdQuote>(rail, "/api/protocol/rusd-quote?" + query);
  },

  inspect(rail: RailPreference, expert: string, slices: number) {
    const query = new URLSearchParams({ expert, slices: String(slices) });
    return requestJson<{
      state: string; checked: boolean; requiredUnits: string; targetVersion: string;
      maxInboundUnits?: string | null;
    }>(rail, "/api/protocol/hosted-lsp?" + query);
  },

  getRusdProtocolSpec(rail: RailPreference): Promise<RusdProtocolSpecResponse> {
    return requestJson(rail, "/api/protocol/rusd-spec", { method: "GET" });
  },
};
