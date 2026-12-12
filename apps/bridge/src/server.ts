import http, { type IncomingMessage, type ServerResponse } from "node:http";
import { parseRusdQuote, quoteRusd, validLimit, validPriceOverrides } from "@pulsedesk/shared";
import { LiveFiberBridgeEngine, HttpError, type BridgeEngineOptions } from "./bridge-engine.js";
import { hostedLspFromEnv, inspectHostedLsp, type HostedLspConfig } from "./hosted-lsp.js";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-PulseDesk-Client",
  "Access-Control-Expose-Headers": "Date",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  Vary: "Origin",
};

const MAX_BODY_BYTES = 256 * 1024;

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    ...CORS_HEADERS,
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      throw new HttpError(413, "PAYLOAD_TOO_LARGE", "Request body exceeds 256 KB limit.");
    }
    chunks.push(buf);
  }

  if (chunks.length === 0) {
    return {};
  }

  const raw = Buffer.concat(chunks).toString("utf-8").trim();
  if (!raw) {
    return {};
  }

  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    throw new HttpError(400, "INVALID_JSON", "JSON request body must be an object.");
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, "INVALID_JSON", "Malformed JSON request body.");
  }
}

export interface BridgeServerOptions extends BridgeEngineOptions {
  host?: string;
  port?: number;
  hostedLsp?: HostedLspConfig;
  allowedOrigin?: string;
}

export function createBridgeServer(options: BridgeServerOptions = {}) {
  const host = options.host ?? process.env.HOST ?? "127.0.0.1";
  const port = options.port ?? Number(process.env.PORT ?? 3001);
  const bridgeUrl = options.bridgeUrl ?? `http://${host}:${port}`;
  const hostedLsp = options.hostedLsp ?? hostedLspFromEnv();
  const allowedOrigin = options.allowedOrigin ?? process.env.PULSEDESK_ORIGIN;

  const engine = new LiveFiberBridgeEngine({
    nodeARpcUrl: options.nodeARpcUrl ?? process.env.NODE_A_RPC ?? "http://127.0.0.1:8227",
    nodeBRpcUrl: options.nodeBRpcUrl ?? process.env.NODE_B_RPC ?? "http://127.0.0.1:8237",
    bridgeUrl,
  });

  const sseResponses = new Set<ServerResponse>();

  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    const authority = req.headers.host ?? "";
    const allowedHost = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(authority) ||
      authority === new URL(bridgeUrl).host;
    const allowedBrowser = !origin || origin === allowedOrigin || origin === "http://" + authority ||
      /^http:\/\/(localhost|127\.0\.0\.1):(4173|5173|8787)$/.test(origin);
    if (!allowedHost || !allowedBrowser) {
      sendJson(res, 403, { code: "ORIGIN_DENIED", error: "Local access only." });
      return;
    }
    if (origin) res.setHeader("Access-Control-Allow-Origin", origin);
    const method = (req.method ?? "GET").toUpperCase();
    let url: URL;
    try { url = new URL(req.url ?? "/", bridgeUrl); } catch {
      sendJson(res, 400, { code: "INVALID_URL", error: "Invalid request URL." });
      return;
    }
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    if (method === "OPTIONS") {
      res.writeHead(204, CORS_HEADERS);
      res.end();
      return;
    }

    try {
      // Health check
      if (method === "GET" && (pathname === "/api/health" || pathname === "/health")) {
        sendJson(res, 200, {
          ok: true,
          mode: "live_fiber",
          bridgeUrl,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      // Status
      if (method === "GET" && pathname === "/api/status") {
        sendJson(res, 200, await engine.getStatus());
        return;
      }

      // Experts
      if (method === "GET" && pathname === "/api/experts") {
        sendJson(res, 200, await engine.getExperts());
        return;
      }

      // Native RUSD UDT stablecoin protocol spec & copyable fnn v0.10.1 RPC payloads
      if (method === "GET" && pathname === "/api/protocol/rusd-spec") {
        sendJson(res, 200, await engine.getRusdProtocolSpec());
        return;
      }

      if (method === "GET" && (pathname === "/api/protocol/rusd-quote" ||
          pathname === "/api/protocol/hosted-lsp")) {
        const health = pathname.endsWith("/hosted-lsp");
        let quote;
        try {
          quote = health && !url.search ? quoteRusd("sora-rust-fullstack", 0)
            : parseRusdQuote(url.searchParams);
        } catch {
          throw new HttpError(400, "INVALID_QUOTE", "Choose a listed expert and 0 to 120 intervals.");
        }
        sendJson(res, 200, health ? await inspectHostedLsp(hostedLsp, quote) : quote);
        return;
      }

      // Independent Ed25519 + HTLC SHA-256 Portable Income Receipt verification
      if (method === "POST" && pathname === "/api/receipts/verify") {
        const body = await readJsonBody(req);
        if ("expectedIssuerPublicKeyHex" in body && typeof body.expectedIssuerPublicKeyHex !== "string") {
          throw new HttpError(400, "INVALID_PIN", "Invalid issuer key.");
        }
        const candidate =
          body.receipt && typeof body.receipt === "object" && !Array.isArray(body.receipt)
            ? body.receipt
            : body;
        const expectedIssuerPublicKeyHex =
          typeof body.expectedIssuerPublicKeyHex === "string"
            ? body.expectedIssuerPublicKeyHex
            : undefined;
        const verification = await engine.verifyReceipt(candidate, {
          expectedIssuerPublicKeyHex,
        });
        sendJson(res, 200, verification);
        return;
      }

      // Audit log
      if (method === "GET" && pathname === "/api/audit-log") {
        const limitParam = url.searchParams.get("limit");
        const sessionId = url.searchParams.get("sessionId") ?? undefined;
        const limit = limitParam ? Number(limitParam) : 100;
        const events = engine.getAuditLog({ limit, sessionId });
        sendJson(res, 200, { mode: "live_fiber", count: events.length, events });
        return;
      }

      // SSE stream
      if (method === "GET" && pathname === "/api/events") {
        res.writeHead(200, {
          ...CORS_HEADERS,
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        });
        sseResponses.add(res);

        const writeEvent = (eventName: string, data: unknown) => {
          if (!res.writableEnded) {
            res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
          }
        };

        try {
          const status = await engine.getStatus();
          writeEvent("snapshot", {
            status,
            auditLog: engine.getAuditLog({ limit: 50 }),
            sessions: engine.listSessions(),
          });
        } catch (err) {
          writeEvent("snapshot", {
            ok: false,
            mode: "live_fiber",
            error: err instanceof Error ? err.message : String(err),
            auditLog: engine.getAuditLog({ limit: 50 }),
          });
        }

        const unsubscribe = engine.subscribe((evt) => {
          writeEvent(evt.type, evt.data);
        });

        const keepalive = setInterval(() => {
          if (!res.writableEnded) {
            res.write(`: keepalive ${Date.now()}\n\n`);
          }
        }, 15_000);

        req.on("close", () => {
          clearInterval(keepalive);
          unsubscribe();
          sseResponses.delete(res);
        });
        return;
      }

      // Sessions collection
      if (method === "GET" && pathname === "/api/sessions") {
        sendJson(res, 200, { mode: "live_fiber", sessions: engine.listSessions() });
        return;
      }

      if (method === "POST" && pathname === "/api/sessions") {
        const body = await readJsonBody(req);
        if (!validPriceOverrides(body)) throw new HttpError(400, "INVALID_AMOUNT", "Invalid price.");
        if (typeof body.expertId !== "string" || !body.expertId) {
          throw new HttpError(400, "MISSING_EXPERT_ID", "expertId is required.");
        }
        const session = await engine.createSession({
          expertId: body.expertId,
          demoSpeed: body.demoSpeed === "fast_5s" ? "fast_5s" : "real_30s",
          holdCkb: typeof body.holdCkb === "number" ? body.holdCkb : undefined,
          sliceCkb: typeof body.sliceCkb === "number" ? body.sliceCkb : undefined,
          learnerName: typeof body.learnerName === "string" ? body.learnerName : undefined,
        });
        sendJson(res, 201, { mode: "live_fiber", session });
        return;
      }

      // Session item & actions: /api/sessions/:id[/:action]
      const sessionMatch = pathname.match(/^\/api\/sessions\/([^/]+)(?:\/([^/]+))?$/);
      if (sessionMatch) {
        const sessionId = decodeURIComponent(sessionMatch[1]);
        const action = sessionMatch[2];

        if (method === "GET" && !action) {
          sendJson(res, 200, { mode: "live_fiber", session: engine.getSession(sessionId) });
          return;
        }

        if (method === "POST" && action === "lock-hold") {
          const { maxSlices } = await readJsonBody(req);
          if (!validLimit(maxSlices)) throw new HttpError(400, "INVALID_LIMIT", "Invalid session limit.");
          sendJson(res, 200, await engine.lockHold(sessionId, maxSlices));
          return;
        }

        if (method === "POST" && action === "cancel-hold") {
          const body = await readJsonBody(req);
          const reason = typeof body.reason === "string" ? body.reason : undefined;
          sendJson(res, 200, await engine.cancelHold(sessionId, reason));
          return;
        }

        if (method === "POST" && action === "join-start") {
          sendJson(res, 200, await engine.joinStart(sessionId));
          return;
        }

        if (method === "POST" && action === "tick-slice") {
          const body = await readJsonBody(req);
          if ("expectedIndex" in body && !Number.isSafeInteger(body.expectedIndex)) {
            throw new HttpError(400, "INVALID_INTERVAL", "Use a whole interval index.");
          }
          sendJson(res, 200, await engine.tickSlice(sessionId, body.expectedIndex as number | undefined));
          return;
        }

        if (method === "POST" && action === "chat") {
          const body = await readJsonBody(req);
          sendJson(
            res,
            200,
            engine.postChat(sessionId, {
              sender: body.sender === "expert" ? "expert" : "learner",
              text: typeof body.text === "string" ? body.text : "",
            }),
          );
          return;
        }

        if (method === "POST" && action === "scratchpad") {
          const body = await readJsonBody(req);
          sendJson(
            res,
            200,
            engine.updateScratchpad(sessionId, {
              content: typeof body.content === "string" ? body.content : "",
            }),
          );
          return;
        }

        if (method === "POST" && action === "heartbeat") {
          const body = await readJsonBody(req);
          sendJson(
            res,
            200,
            engine.heartbeat(sessionId, {
              role: body.role === "expert" ? "expert" : "learner",
              disconnect: typeof body.disconnect === "boolean" ? body.disconnect : undefined,
              reconnect: typeof body.reconnect === "boolean" ? body.reconnect : undefined,
              reason: typeof body.reason === "string" ? body.reason : undefined,
              staleAfterMs: typeof body.staleAfterMs === "number" ? body.staleAfterMs : undefined,
            }),
          );
          return;
        }

        if (method === "POST" && action === "speed") {
          const body = await readJsonBody(req);
          sendJson(
            res,
            200,
            engine.setDemoSpeed(
              sessionId,
              body.demoSpeed === "fast_5s" ? "fast_5s" : "real_30s",
            ),
          );
          return;
        }

        if (method === "POST" && action === "end") {
          const body = await readJsonBody(req);
          sendJson(
            res,
            200,
            await engine.endSession(sessionId, {
              endedBy: body.endedBy === "expert" ? "expert" : "learner",
              reason: typeof body.reason === "string" ? body.reason : undefined,
            }),
          );
          return;
        }
      }

      sendJson(res, 404, {
        ok: false,
        code: "NOT_FOUND",
        error: `Route not found: ${method} ${pathname}`,
      });
    } catch (err) {
      if (err instanceof HttpError) {
        sendJson(res, err.status, {
          ok: false,
          code: err.code,
          error: err.message,
          ...(err.extra ?? {}),
        });
        return;
      }
      if (err instanceof URIError) {
        sendJson(res, 400, { code: "INVALID_URL", error: "Invalid session address." });
        return;
      }
      sendJson(res, 500, {
        ok: false,
        code: "INTERNAL_ERROR",
        error: "The bridge could not complete the request. Check the local node status.",
      });
    }
  });

  return {
    server,
    engine,
    host,
    port,
    bridgeUrl,
    start(): Promise<void> {
      return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, host, () => {
          server.removeListener("error", reject);
          resolve();
        });
      });
    },
    close(): Promise<void> {
      for (const sse of sseResponses) {
        try {
          sse.end();
        } catch {
          // ignore
        }
      }
      sseResponses.clear();
      return new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    },
  };
}
