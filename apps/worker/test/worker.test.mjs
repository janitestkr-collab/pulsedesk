import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const workerEntry = path.resolve(__dirname, "../src/index.ts");

let createSandboxWorkerApp;
let worker;

test.before(async () => {
  const result = await build({
    entryPoints: [workerEntry],
    bundle: true,
    format: "esm",
    platform: "neutral",
    target: "es2022",
    mainFields: ["module", "main"],
    write: false,
  });
  const code = result.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, "utf-8").toString("base64")}`;
  const mod = await import(dataUrl);
  createSandboxWorkerApp = mod.createSandboxWorkerApp;
  worker = mod.default;
});

async function call(app, method, pathname, body) {
  const req = new Request(`https://pulsedesk.workers.dev${pathname}`, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const res = await app.fetch(req);
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, json };
}

test("status and experts expose honest sandbox mode and verified Pudge proof", async () => {
  const app = createSandboxWorkerApp();
  const status = await call(app, "GET", "/api/status");
  assert.equal(status.status, 200);
  assert.equal(status.json.mode, "sandbox_verified_proof");
  assert.equal(status.json.simulated, true);
  assert.equal(
    status.json.verifiedProof.channel.fundingTxHash,
    "0x26949681a78079ce7add33174a3b04f378af8f54d4f76e7273d7d541489cee0f",
  );
  assert.equal(status.json.channel.localBalanceCkb, 390);
  assert.equal(status.json.channel.remoteBalanceCkb, 10);
  assert.ok(
    typeof status.json.channel.updatedAt === "string" &&
      !status.json.channel.updatedAt.startsWith("1970-") &&
      Number.isFinite(Date.parse(status.json.channel.updatedAt)),
    `Expected real ISO channel.updatedAt, got: ${status.json.channel.updatedAt}`,
  );
  assert.equal(status.headers.get("x-content-type-options"), "nosniff");
  assert.equal(status.headers.get("x-frame-options"), "DENY");
  assert.equal(status.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.equal(
    status.headers.get("permissions-policy"),
    "camera=(), microphone=(), geolocation=()",
  );

  const fav = await call(app, "GET", "/favicon.ico");
  assert.equal(fav.status, 200);
  assert.ok(fav.headers.get("content-type").includes("image/svg+xml"));
  assert.ok(String(fav.json).includes("<svg"));
  assert.equal(fav.headers.get("x-content-type-options"), "nosniff");

  const experts = await call(app, "GET", "/api/experts");
  assert.equal(experts.status, 200);
  assert.equal(experts.json.experts.length, 3);
  assert.equal(experts.json.experts[0].affordable, true);

  const sse = await call(app, "GET", "/api/events");
  assert.equal(sse.status, 200);
  assert.ok(sse.headers.get("content-type").includes("text/event-stream"));
  assert.ok(String(sse.json).includes("event: snapshot"));
});

test("Flow 1: Hold Lock -> Cancel Refund restores 100% balance with 0 shannons lost", async () => {
  const app = createSandboxWorkerApp();
  const created = await call(app, "POST", "/api/sessions", {
    expertId: "sora-rust-fullstack",
    demoSpeed: "fast_5s",
  });
  assert.equal(created.status, 201);
  const id = created.json.session.id;

  const locked = await call(app, "POST", `/api/sessions/${id}/lock-hold`);
  assert.equal(locked.status, 200);
  assert.equal(locked.json.session.state, "HOLD_LOCKED");
  assert.equal(locked.json.hold.nodeBStatus, "Received");
  assert.equal(locked.json.hold.nodeAStatus, "Inflight");
  assert.equal(locked.json.hold.preimageRevealed, undefined);
  assert.equal(locked.json.channel.localBalanceCkb, 380);
  assert.equal(locked.json.channel.offeredTlcBalanceCkb, 10);

  const cancelled = await call(app, "POST", `/api/sessions/${id}/cancel-hold`, {
    reason: "Expert no-show within 2-minute window",
  });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.json.session.state, "CANCELLED_REFUNDED");
  assert.equal(cancelled.json.refundedCkb, 10);
  assert.equal(cancelled.json.shannonsLost, 0);
  assert.equal(cancelled.json.channel.localBalanceCkb, 390);
  assert.equal(cancelled.json.channel.offeredTlcBalanceCkb, 0);
  assert.equal(cancelled.json.channel.remoteBalanceCkb, 10);
});

test("Expired holds cannot be joined and can still be refunded once", async (t) => {
  const app = createSandboxWorkerApp();
  const start = await call(app, "POST", "/api/sessions", { expertId: "dina-ielts-english" });
  const path = "/api/sessions/" + start.json.session.id;
  const held = await call(app, "POST", path + "/lock-hold", {});
  t.mock.method(Date, "now", () => Date.parse(held.json.session.holdExpiresAt));
  const late = await call(app, "POST", path + "/join-start", {});
  assert.equal(late.status, 409);
  assert.equal(late.json.code, "HOLD_EXPIRED");
  const refund = await call(app, "POST", path + "/cancel-hold", {});
  assert.equal(refund.json.refundedUsd, 1.5);
  assert.equal(refund.json.shannonsLost, 0);
  assert.equal((await call(app, "POST", path + "/cancel-hold", {})).status, 409);
});

test("a chosen limit stops the next debit even after a reconnect or a repeat click", async () => {
  const app = createSandboxWorkerApp();
  const create = await call(app, "POST", "/api/sessions", { expertId: "dina-ielts-english" });
  const base = "/api/sessions/" + create.json.session.id;
  const post = (action, data = {}) => call(app, "POST", base + "/" + action, data);
  for (const maxSlices of [0, -1, 121, 1.5, "2", null]) {
    assert.equal((await post("lock-hold", { maxSlices })).status, 400);
  }
  const held = await post("lock-hold", { maxSlices: 2 });
  assert.equal(held.json.session.maxSlices, 2);
  await post("join-start");
  await post("tick-slice", { expectedIndex: 1 });
  const last = await post("tick-slice", { expectedIndex: 2 });
  assert.equal(last.json.session.totalPaidUsd, 2.1);
  assert.equal(last.json.session.presence.meteringPaused, true);
  assert.equal((await post("heartbeat", { reconnect: true })).json.presence.meteringPaused, true);
  assert.equal((await post("tick-slice", { expectedIndex: 3 })).json.code, "SESSION_LIMIT");
  assert.equal((await post("tick-slice")).status, 409);
  const done = await post("end");
  assert.equal(done.json.receipt.totalPaidUsd, 2.1);
  assert.equal(done.json.portableReceipt.slicePaymentHashes.length, 2);
  assert.equal(done.json.channel.localBalanceUsd, 95.4);
});

test("Flow 2: Hold Lock -> Join Settle -> 3 Streaming Slices -> Disconnect Guard -> End Receipt", async () => {
  const app = createSandboxWorkerApp();
  const created = await call(app, "POST", "/api/sessions", {
    expertId: "sora-rust-fullstack",
    demoSpeed: "fast_5s",
  });
  assert.equal(created.status, 201);
  const id = created.json.session.id;

  // Lock 10 CKB hold
  const locked = await call(app, "POST", `/api/sessions/${id}/lock-hold`);
  assert.equal(locked.status, 200);
  assert.equal(locked.json.hold.preimageRevealed, undefined);

  // Mutual join releases preimage & settles hold
  const joined = await call(app, "POST", `/api/sessions/${id}/join-start`);
  assert.equal(joined.status, 200);
  assert.equal(joined.json.session.state, "ACTIVE");
  assert.equal(joined.json.channel.localBalanceCkb, 380);
  assert.equal(joined.json.channel.remoteBalanceCkb, 20);

  // Cryptographically verify revealed preimage hashes to locked payment_hash
  const preBuf = Buffer.from(joined.json.session.hold.preimageRevealed.slice(2), "hex");
  const expectedHash = `0x${createHash("sha256").update(preBuf).digest("hex")}`;
  assert.equal(expectedHash, locked.json.hold.paymentHash);

  // Execute 3 streaming slices (2 CKB each = 6 CKB)
  for (let i = 1; i <= 3; i++) {
    const ticked = await call(app, "POST", `/api/sessions/${id}/tick-slice`);
    assert.equal(ticked.status, 200);
    assert.equal(ticked.json.slice.index, i);
    assert.equal(ticked.json.slice.amountCkb, 2);
    assert.equal(ticked.json.slice.status, "Paid");
  }

  // Test chat + scratchpad
  const chat = await call(app, "POST", `/api/sessions/${id}/chat`, {
    sender: "learner",
    text: "Let's check the Fiber HTLC timeout delta",
  });
  assert.equal(chat.status, 200);

  const pad = await call(app, "POST", `/api/sessions/${id}/scratchpad`, {
    content: "// Shared live code notes",
  });
  assert.equal(pad.status, 200);
  assert.equal(pad.json.scratchpad, "// Shared live code notes");

  // Trigger Auto-Disconnect Guard -> must immediately block billing
  const drop = await call(app, "POST", `/api/sessions/${id}/heartbeat`, {
    disconnect: true,
    reason: "Network dropped",
  });
  assert.equal(drop.status, 200);
  assert.equal(drop.json.presence.meteringPaused, true);

  const blocked = await call(app, "POST", `/api/sessions/${id}/tick-slice`);
  assert.equal(blocked.status, 409);
  assert.equal(blocked.json.code, "METERING_PAUSED");

  // Reconnect & verify speed toggle
  const reconnected = await call(app, "POST", `/api/sessions/${id}/heartbeat`, {
    reconnect: true,
  });
  assert.equal(reconnected.status, 200);
  assert.equal(reconnected.json.presence.meteringPaused, false);

  // End session & verify receipt + economics math
  const ended = await call(app, "POST", `/api/sessions/${id}/end`, { endedBy: "learner" });
  assert.equal(ended.status, 200);
  assert.equal(ended.json.session.state, "SETTLED");
  assert.equal(ended.json.receipt.openingHoldCkb, 10);
  assert.equal(ended.json.receipt.streamingSlicesCount, 3);
  assert.equal(ended.json.receipt.streamingCkb, 6);
  assert.equal(ended.json.receipt.totalPaidCkb, 16);
  assert.equal(ended.json.receipt.totalPaidUsd, 4);
  assert.equal(ended.json.channel.localBalanceCkb, 374);
  assert.equal(ended.json.channel.remoteBalanceCkb, 26);

  // Economics check: $4.00 total -> PulseDesk $0 fee, Preply/Codementor 28% ($1.12), Stripe impossible (>60%)
  const econ = ended.json.receipt.economics;
  assert.equal(econ.pulsedesk.platformFeeUsd, 0);
  assert.equal(econ.pulsedesk.expertNetUsd, 4);
  assert.equal(econ.traditionalPlatform.platformFeeUsd, 1.12);
  assert.equal(econ.stripeMicroBilling.economicallyImpossible, true);

  // Audit log captures both seeded real Pudge proof + simulated sandbox events honestly
  const audit = await call(app, "GET", "/api/audit-log?limit=50");
  assert.equal(audit.status, 200);
  assert.ok(audit.json.events.some((e) => e.id === "aud_pudge_proof_settle" && e.simulated === false));
  assert.ok(audit.json.events.some((e) => e.sessionId === id && e.simulated === true));

  // Settled session attaches Ed25519 + HTLC portable income receipt
  const portable = ended.json.portableReceipt;
  assert.ok(portable, "Expected portableReceipt on settled endSession response");
  assert.deepEqual(ended.json.receipt.portableReceipt, portable);
  assert.deepEqual(ended.json.session.portableReceipt, portable);
  assert.equal(portable.receiptVersion, "pulsedesk-income-v1");
  assert.equal(portable.railMode, "sandbox_verified_proof");
  assert.equal(portable.settlementAsset, "CKB");
  assert.equal(portable.totalCkb, 16);
  assert.equal(portable.totalUsd, 4);
  assert.equal(portable.slicePaymentHashes.length, 3);
  assert.equal(portable.openingHoldPaymentHash, locked.json.hold.paymentHash);
  assert.equal(portable.openingHoldPreimage, joined.json.session.hold.preimageRevealed);

  // Verify unmodified receipt via POST /api/receipts/verify
  const verified = await call(app, "POST", "/api/receipts/verify", portable);
  assert.equal(verified.status, 200);
  assert.equal(verified.json.ok, true);
  assert.equal(verified.json.valid, true);
  assert.equal(verified.json.ed25519Valid, true);
  assert.equal(verified.json.htlcPreimageValid, true);
  assert.equal(verified.json.tamperDetected, false);
  assert.ok(Array.isArray(verified.json.checks) && verified.json.checks.length === 5);

  // Verify wrapped payload { receipt } works identically
  const wrappedVerify = await call(app, "POST", "/api/receipts/verify", { receipt: portable });
  assert.equal(wrappedVerify.status, 200);
  assert.equal(wrappedVerify.json.valid, true);

  // 1-byte tampered totalUsd must be caught by POST /api/receipts/verify
  const tamperedUsd = await call(app, "POST", "/api/receipts/verify", {
    ...portable,
    totalUsd: 4.01,
  });
  assert.equal(tamperedUsd.status, 200);
  assert.equal(tamperedUsd.json.valid, false);
  assert.equal(tamperedUsd.json.ed25519Valid, false);
  assert.equal(tamperedUsd.json.tamperDetected, true);

  // Mismatched HTLC preimage must fail htlcPreimageValid
  const badPreimage = await call(app, "POST", "/api/receipts/verify", {
    ...portable,
    openingHoldPreimage: "0x" + "ab".repeat(32),
  });
  assert.equal(badPreimage.status, 200);
  assert.equal(badPreimage.json.valid, false);
  assert.equal(badPreimage.json.htlcPreimageValid, false);
  assert.equal(badPreimage.json.tamperDetected, true);
});

test("GET /api/protocol/rusd-spec exposes verified fnn v0.10.1 RUSD UDT wire contract", async () => {
  const app = createSandboxWorkerApp();
  const res = await call(app, "GET", "/api/protocol/rusd-spec");
  assert.equal(res.status, 200);
  assert.equal(res.json.ok, true);
  assert.equal(res.json.mode, "sandbox_verified_proof");
  assert.equal(res.json.activeDemoAsset, "CKB");
  assert.equal(res.json.activeDemoCurrency, "Fibt");
  assert.equal(
    res.json.rusdSpec.code_hash,
    "0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a",
  );
  assert.equal(res.json.rusdSpec.hash_type, "type");
  assert.equal(res.json.rusdSpec.decimals, 8);
  assert.equal(res.json.rusdSpec.min_tlc_value, "0x0");
  assert.equal(res.json.examples.openChannelRusd100Usd.method, "open_channel");
  assert.equal(
    res.json.examples.openChannelRusd100Usd.params[0].funding_udt_type_script.code_hash,
    "0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a",
  );
  assert.equal(res.json.examples.holdInvoiceRusd250Usd.method, "new_invoice");
  assert.equal(res.json.examples.holdInvoiceRusd250Usd.params[0].amount, "0xee6b280");
  assert.equal(res.json.examples.streamingSliceRusd050Usd.params[0].amount, "0x2faf080");
  assert.equal(res.json.examples.streamingSliceCkb050Usd.params[0].udt_type_script, undefined);
});

test("CORS preflight and sandbox reset work cleanly", async () => {
  const app = createSandboxWorkerApp();
  const opt = await call(app, "OPTIONS", "/api/sessions");
  assert.equal(opt.status, 204);
  assert.equal(opt.headers.get("access-control-allow-origin"), "*");

  const reset = await call(app, "POST", "/api/sandbox/reset");
  assert.equal(reset.status, 200);
  assert.equal(reset.json.channel.localBalanceCkb, 390);
});

test("sandbox quotes are exact, read-only and never claim a hosted connection", async () => {
  const app = createSandboxWorkerApp();
  const query = "?expert=dina-ielts-english&slices=2";
  const quote = await call(app, "GET", "/api/protocol/rusd-quote" + query);
  assert.equal(quote.status, 200);
  assert.equal(quote.json.total, "2.10");
  assert.equal(quote.json.settled, false);
  const check = await call(app, "GET", "/api/protocol/hosted-lsp" + query);
  assert.equal(check.json.state, "sandbox");
  assert.equal(check.json.checked, false);
  assert.equal(check.json.settled, false);
  assert.equal(check.json.targetVersion, "0.11.0-rc2");
  for (const suffix of ["", "?expert=missing&slices=2", query + "&slices=1",
    query + "e0", query + ".2", query.replace("2", "-1"), query + "00"]) {
    assert.equal((await call(app, "GET", "/api/protocol/rusd-quote" + suffix)).status, 400);
  }
  assert.equal((await call(app, "GET", "/api/sessions")).json.sessions.length, 0);
});

test("overlapping holds and duplicate meter requests cannot charge twice", async () => {
  const app = createSandboxWorkerApp();
  const created = await call(app, "POST", "/api/sessions", { expertId: "dina-ielts-english" });
  const path = "/api/sessions/" + created.json.session.id;
  const lock = () => call(app, "POST", path + "/lock-hold");
  const holds = await Promise.all([lock(), lock()]);
  assert.deepEqual(holds.map(r => r.status).sort(), [200, 409]);
  assert.equal((await call(app, "GET", "/api/status")).json.channel.offeredTlcBalanceCkb, 6);
  await call(app, "POST", path + "/join-start");
  const tick = () => call(app, "POST", path + "/tick-slice", { expectedIndex: 1 });
  const results = await Promise.all([tick(), tick()]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  assert.equal((await tick()).status, 409);
  const ended = await call(app, "POST", path + "/end");
  assert.equal(ended.json.receipt.totalPaidUsd, 1.8);
  assert.equal(ended.json.portableReceipt.slicePaymentHashes.length, 1);
});

test("malformed paths, oversized payloads, invalid prices and bad issuer pins fail closed", async () => {
  const app = createSandboxWorkerApp();
  assert.equal((await call(app, "GET", "/api/sessions/%E0%A4%A")).status, 400);
  const base = { expertId: "dina-ielts-english" };
  for (const bad of [0, -1, 0.00000001, "0.1", null]) {
    assert.equal((await call(app, "POST", "/api/sessions", { ...base, sliceCkb: bad })).status, 400);
  }
  assert.equal((await call(app, "POST", "/api/sessions", { ...base, extra: "a".repeat(270000) })).status, 413);
  const verify = await call(app, "POST", "/api/receipts/verify", { receipt: {}, expectedIssuerPublicKeyHex: 1 });
  assert.equal(verify.status, 400);
});

test("a second browser cannot list, inspect, mutate or reset another sandbox", async () => {
  const fetchApp = async (path, method = "GET", cookie = "", body) => worker.fetch(
    new Request("https://example.invalid/api/" + path, {
      headers: { cookie, "content-type": "application/json" }, method,
      body: body === undefined ? undefined : JSON.stringify(body),
    }), {});
  const created = await fetchApp("sessions", "POST", "", { expertId: "dina-ielts-english" });
  const { session } = await created.json();
  const setCookie = created.headers.get("set-cookie");
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Strict/i);
  assert.match(setCookie, /Secure/i);
  const cookie = setCookie.split(";")[0];
  assert.equal((await fetchApp("sessions/" + session.id, "GET", cookie)).status, 200);
  assert.equal((await (await fetchApp("sessions")).json()).sessions.length, 0);
  assert.equal((await fetchApp("sessions/" + session.id)).status, 404);
  assert.equal((await fetchApp("sessions/" + session.id + "/lock-hold", "POST")).status, 404);
  await fetchApp("sandbox/reset", "POST");
  assert.equal((await fetchApp("sessions/" + session.id, "GET", cookie)).status, 200);
});

test("State guards, insufficient balance, speed toggle, and ASSETS passthrough behave cleanly", async () => {
  const app = createSandboxWorkerApp();

  // Insufficient balance -> 402
  const tooBig = await call(app, "POST", "/api/sessions", {
    expertId: "sora-rust-fullstack",
    holdCkb: 500,
  });
  assert.equal(tooBig.status, 402);
  assert.equal(tooBig.json.code, "INSUFFICIENT_CHANNEL_BALANCE");

  // Create session -> cannot join-start or tick-slice from IDLE -> 409
  const created = await call(app, "POST", "/api/sessions", {
    expertId: "dina-ielts-english",
    demoSpeed: "real_30s",
  });
  assert.equal(created.status, 201);
  const id = created.json.session.id;
  assert.equal(created.json.session.tickIntervalMs, 30_000);

  const badJoin = await call(app, "POST", `/api/sessions/${id}/join-start`);
  assert.equal(badJoin.status, 409);
  assert.equal(badJoin.json.code, "INVALID_STATE");

  const speedToggle = await call(app, "POST", `/api/sessions/${id}/speed`, { demoSpeed: "fast_5s" });
  assert.equal(speedToggle.status, 200);
  assert.equal(speedToggle.json.session.tickIntervalMs, 5_000);

  // Non-/api route delegates to env.ASSETS
  let assetsCalled = false;
  const assetRes = await app.fetch(new Request("https://pulsedesk.workers.dev/session/demo"), {
    ASSETS: {
      async fetch() {
        assetsCalled = true;
        return new Response("<html>SPA</html>", { status: 200 });
      },
    },
  });
  assert.equal(assetsCalled, true);
  assert.equal(assetRes.status, 200);
  assert.equal(assetRes.headers.get("x-content-type-options"), "nosniff");
  assert.equal(assetRes.headers.get("x-frame-options"), "DENY");
  assert.equal(assetRes.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.equal(
    assetRes.headers.get("permissions-policy"),
    "camera=(), microphone=(), geolocation=()",
  );
  assert.ok(
    (assetRes.headers.get("content-security-policy") ?? "").includes("http://127.0.0.1:3001"),
  );
  assert.equal(await assetRes.text(), "<html>SPA</html>");
});
