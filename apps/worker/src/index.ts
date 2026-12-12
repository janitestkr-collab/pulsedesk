import { SandboxFiberEngine, SandboxHttpError } from "./sandbox-engine.js";
import { HOSTED_TARGET, parseRusdQuote, quoteRusd, validLimit, validPriceOverrides } from "@pulsedesk/shared";

export interface WorkerEnv {
  ASSETS?: {
    fetch(request: Request): Promise<Response>;
  };
}

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-PulseDesk-Client",
};

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

const HTML_CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self' http://127.0.0.1:3001 http://localhost:3001",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><rect width="64" height="64" rx="16" fill="#047857"/><path d="M10 34h11.5L28 17.5 36.5 47 43 34H54" stroke="#ECFDF5" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function applySecurityHeaders(response: Response, includeHtmlCsp = false): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(key, value);
  }
  if (includeHtmlCsp) {
    headers.set("Content-Security-Policy", HTML_CONTENT_SECURITY_POLICY);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function faviconResponse(): Response {
  return new Response(FAVICON_SVG, {
    status: 200,
    headers: {
      ...SECURITY_HEADERS,
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...SECURITY_HEADERS,
      ...CORS_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  const limit = 256 * 1024;
  const reader = request.body?.getReader();
  if (!reader) return {};
  let size = 0;
  let data = "";
  const decoder = new TextDecoder();
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > limit) {
      void reader.cancel().catch(() => {});
      throw new SandboxHttpError(413, "PAYLOAD_TOO_LARGE", "Request exceeds 256 KiB.");
    }
    data += decoder.decode(chunk.value, { stream: true });
  }
  const text = (data + decoder.decode()).trim();
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    throw new SandboxHttpError(400, "INVALID_JSON", "JSON request body must be an object.");
  } catch (err) {
    if (err instanceof SandboxHttpError) throw err;
    throw new SandboxHttpError(400, "INVALID_JSON", "Malformed JSON request body.");
  }
}

export function createSandboxWorkerApp(engine = new SandboxFiberEngine()) {
  const pending = new Set<string>();
  async function exclusive(id: string, action: () => Promise<unknown>): Promise<Response> {
    if (pending.has(id)) throw new SandboxHttpError(409, "BUSY", "Action in progress.");
    pending.add(id);
    try { return jsonResponse(await action()); } finally { pending.delete(id); }
  }
  async function handleApi(request: Request): Promise<Response> {
    const method = request.method.toUpperCase();
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    if (method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { ...SECURITY_HEADERS, ...CORS_HEADERS } });
    }

    try {
      if (method === "GET" && (pathname === "/api/health" || pathname === "/health")) {
        return jsonResponse({
          ok: true,
          mode: "sandbox_verified_proof",
          simulated: true,
          timestamp: new Date().toISOString(),
        });
      }

      if (method === "GET" && pathname === "/api/status") {
        return jsonResponse(engine.getStatus());
      }

      if (method === "GET" && pathname === "/api/experts") {
        return jsonResponse(engine.getExperts());
      }

      if (method === "GET" && pathname === "/api/protocol/rusd-spec") {
        return jsonResponse(engine.getRusdProtocolSpec());
      }

      if (method === "GET" && (pathname === "/api/protocol/rusd-quote" ||
          pathname === "/api/protocol/hosted-lsp")) {
        const health = pathname.endsWith("/hosted-lsp");
        try {
          const quote = health && !url.search ? quoteRusd("sora-rust-fullstack", 0)
            : parseRusdQuote(url.searchParams);
          return jsonResponse(health ? {
            state: "sandbox", checked: false, settled: false, targetVersion: HOSTED_TARGET,
            requiredUnits: quote.totalUnits, asset: "RUSD", rpcVersionVerified: false,
          } : quote);
        } catch {
          throw new SandboxHttpError(400, "INVALID_QUOTE", "Choose a listed expert and 0 to 120 intervals.");
        }
      }

      if (method === "POST" && pathname === "/api/receipts/verify") {
        const body = await readJson(request);
        if ("expectedIssuerPublicKeyHex" in body && typeof body.expectedIssuerPublicKeyHex !== "string") {
          throw new SandboxHttpError(400, "INVALID_PIN", "Invalid issuer key.");
        }
        const candidate =
          body.receipt && typeof body.receipt === "object" && !Array.isArray(body.receipt)
            ? body.receipt
            : body;
        const expectedIssuerPublicKeyHex =
          typeof body.expectedIssuerPublicKeyHex === "string"
            ? body.expectedIssuerPublicKeyHex
            : undefined;
        return jsonResponse(
          await engine.verifyReceipt(candidate, { expectedIssuerPublicKeyHex }),
        );
      }

      if (method === "GET" && pathname === "/api/audit-log") {
        const limitParam = url.searchParams.get("limit");
        const sessionId = url.searchParams.get("sessionId") ?? undefined;
        const limit = limitParam ? Number(limitParam) : 100;
        const events = engine.getAuditLog({ limit, sessionId });
        return jsonResponse({
          mode: "sandbox_verified_proof",
          count: events.length,
          events,
        });
      }

      if (method === "GET" && pathname === "/api/events") {
        const snapshot = {
          status: engine.getStatus(),
          auditLog: engine.getAuditLog({ limit: 50 }),
          sessions: engine.listSessions(),
        };
        const payload = `retry: 3000\nevent: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`;
        return new Response(payload, {
          status: 200,
          headers: {
            ...SECURITY_HEADERS,
            ...CORS_HEADERS,
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
          },
        });
      }

      if (method === "POST" && pathname === "/api/sandbox/reset") {
        if (pending.size) throw new SandboxHttpError(409, "BUSY", "Action in progress.");
        return jsonResponse(engine.reset());
      }

      if (method === "GET" && pathname === "/api/sessions") {
        return jsonResponse({
          mode: "sandbox_verified_proof",
          sessions: engine.listSessions(),
        });
      }

      if (method === "POST" && pathname === "/api/sessions") {
        const body = await readJson(request);
        if (!validPriceOverrides(body)) throw new SandboxHttpError(400, "INVALID_AMOUNT", "Invalid price.");
        if (typeof body.expertId !== "string" || !body.expertId) {
          throw new SandboxHttpError(400, "MISSING_EXPERT_ID", "expertId is required.");
        }
        const session = engine.createSession({
          expertId: body.expertId,
          demoSpeed: body.demoSpeed === "fast_5s" ? "fast_5s" : "real_30s",
          holdCkb: typeof body.holdCkb === "number" ? body.holdCkb : undefined,
          sliceCkb: typeof body.sliceCkb === "number" ? body.sliceCkb : undefined,
          learnerName: typeof body.learnerName === "string" ? body.learnerName : undefined,
        });
        return jsonResponse({ mode: "sandbox_verified_proof", session }, 201);
      }

      const sessionMatch = pathname.match(/^\/api\/sessions\/([^/]+)(?:\/([^/]+))?$/);
      if (sessionMatch) {
        const sessionId = decodeURIComponent(sessionMatch[1]);
        const action = sessionMatch[2];

        if (method === "GET" && !action) {
          return jsonResponse({
            mode: "sandbox_verified_proof",
            session: engine.getSession(sessionId),
          });
        }

        if (method === "POST" && action === "lock-hold") {
          const { maxSlices } = await readJson(request);
          if (!validLimit(maxSlices)) throw new SandboxHttpError(400, "INVALID_LIMIT", "Invalid session limit.");
          return await exclusive(sessionId, () => engine.lockHold(sessionId, maxSlices));
        }

        if (method === "POST" && action === "cancel-hold") {
          const body = await readJson(request);
          const reason = typeof body.reason === "string" ? body.reason : undefined;
          return jsonResponse(engine.cancelHold(sessionId, reason));
        }

        if (method === "POST" && action === "join-start") {
          return jsonResponse(engine.joinStart(sessionId));
        }

        if (method === "POST" && action === "tick-slice") {
          const body = await readJson(request);
          return await exclusive(sessionId, () => {
            if ("expectedIndex" in body && body.expectedIndex !== engine.getSession(sessionId).slices.length + 1) {
              throw new SandboxHttpError(409, "STALE_INTERVAL", "That interval has already changed.");
            }
            return engine.tickSlice(sessionId);
          });
        }

        if (method === "POST" && action === "chat") {
          const body = await readJson(request);
          return jsonResponse(
            engine.postChat(sessionId, {
              sender: body.sender === "expert" ? "expert" : "learner",
              text: typeof body.text === "string" ? body.text : "",
            }),
          );
        }

        if (method === "POST" && action === "scratchpad") {
          const body = await readJson(request);
          return jsonResponse(
            engine.updateScratchpad(sessionId, {
              content: typeof body.content === "string" ? body.content : "",
            }),
          );
        }

        if (method === "POST" && action === "heartbeat") {
          const body = await readJson(request);
          return jsonResponse(
            engine.heartbeat(sessionId, {
              role: body.role === "expert" ? "expert" : "learner",
              disconnect: typeof body.disconnect === "boolean" ? body.disconnect : undefined,
              reconnect: typeof body.reconnect === "boolean" ? body.reconnect : undefined,
              reason: typeof body.reason === "string" ? body.reason : undefined,
              staleAfterMs: typeof body.staleAfterMs === "number" ? body.staleAfterMs : undefined,
            }),
          );
        }

        if (method === "POST" && action === "speed") {
          const body = await readJson(request);
          return jsonResponse(
            engine.setDemoSpeed(
              sessionId,
              body.demoSpeed === "fast_5s" ? "fast_5s" : "real_30s",
            ),
          );
        }

        if (method === "POST" && action === "end") {
          const body = await readJson(request);
          return await exclusive(sessionId, () =>
            engine.endSession(sessionId, {
              endedBy: body.endedBy === "expert" ? "expert" : "learner",
              reason: typeof body.reason === "string" ? body.reason : undefined,
            }),
          );
        }
      }

      return jsonResponse(
        { ok: false, code: "NOT_FOUND", error: `API route not found: ${method} ${pathname}` },
        404,
      );
    } catch (err) {
      if (err instanceof SandboxHttpError) {
        return jsonResponse(
          { ok: false, code: err.code, error: err.message, ...(err.extra ?? {}) },
          err.status,
        );
      }
      if (err instanceof URIError) {
        return jsonResponse({ ok: false, code: "INVALID_URL", error: "Invalid session address." }, 400);
      }
      return jsonResponse({ ok: false, code: "INTERNAL_ERROR", error: "Unable to complete this action." }, 500);
    }
  }

  return {
    engine,
    async fetch(request: Request, env?: WorkerEnv): Promise<Response> {
      const url = new URL(request.url);
      if (url.pathname === "/favicon.ico" || url.pathname === "/favicon.svg") {
        return faviconResponse();
      }
      if (url.pathname.startsWith("/api/") || url.pathname === "/health") {
        return handleApi(request);
      }
      if (env?.ASSETS) {
        const assetRes = await env.ASSETS.fetch(request);
        const contentType = assetRes.headers.get("content-type") ?? "";
        const isHtml =
          contentType.includes("text/html") ||
          url.pathname === "/" ||
          url.pathname === "/index.html" ||
          !url.pathname.includes(".");
        return applySecurityHeaders(assetRes, isHtml);
      }
      return jsonResponse(
        {
          ok: true,
          mode: "sandbox_verified_proof",
          message: "PulseDesk Worker API ready. Frontend static assets are served from ../web/dist.",
        },
        200,
      );
    },
  };
}

// A demo is disposable and isolate-local. Never share the chat, notes or balance
// of one browser with another. Only a successful reservation allocates a room.
type Room = { app: ReturnType<typeof createSandboxWorkerApp>; lastUsed: number };
const rooms = new Map<string, Room>();
const ttl = 30 * 60_000;

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const now = Date.now();
    for (const [id, room] of rooms) {
      if (now - room.lastUsed >= ttl) rooms.delete(id);
    }
    const cookie = request.headers.get("Cookie")?.match(/(?:^|;\s*)pd_room=([a-f0-9-]{36})(?:;|$)/);
    const room = cookie && rooms.get(cookie[1]);
    if (room) {
      room.lastUsed = now;
      return room.app.fetch(request, env);
    }
    const app = createSandboxWorkerApp();
    const response = await app.fetch(request, env);
    if (request.method === "POST" && /^\/api\/sessions\/*$/.test(url.pathname) && response.status === 201) {
      if (rooms.size >= 128) {
        const oldest = Array.from(rooms.entries()).sort((a, b) => a[1].lastUsed - b[1].lastUsed)[0];
        rooms.delete(oldest[0]);
      }
      const id = crypto.randomUUID();
      rooms.set(id, { app, lastUsed: now });
      const secure = url.protocol === "https:" ? "; Secure" : "";
      response.headers.set("Set-Cookie", `pd_room=${id}; Path=/api; HttpOnly; SameSite=Strict${secure}`);
    }
    return response;
  },
};
