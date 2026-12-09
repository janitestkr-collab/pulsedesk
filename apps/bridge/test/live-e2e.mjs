import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { verifyPortableReceipt } from "@pulsedesk/shared";
import { createBridgeServer } from "../dist/server.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");
const FIBER_NODES_ROOT =
  process.env.FIBER_NODES_ROOT ?? path.resolve(REPO_ROOT, ".fiber-nodes");
const FNN_BIN = path.join(
  FIBER_NODES_ROOT,
  "bin",
  process.platform === "win32" ? "fnn.exe" : "fnn",
);
const LOG_DIR = path.join(REPO_ROOT, "logs");
const PROOF_OUT = path.join(REPO_ROOT, "docs", "live-bridge-e2e-proof.json");
const PASSWORD = process.env.FIBER_SECRET_KEY_PASSWORD ?? "spike-testnet-pass-2026";
const BRIDGE_PORT = Number(process.env.E2E_BRIDGE_PORT ?? 3001);
const BRIDGE_URL = `http://127.0.0.1:${BRIDGE_PORT}`;

fs.mkdirSync(LOG_DIR, { recursive: true });
fs.mkdirSync(path.dirname(PROOF_OUT), { recursive: true });

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function rpcPing(url) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "node_info", params: [] }),
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(JSON.stringify(data.error));
  return data.result;
}

async function waitNodeReady(name, url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  let lastErr;
  while (Date.now() < deadline) {
    try {
      const info = await rpcPing(url);
      console.log(`[E2E] ${name} ready: fnn v${info.version} pubkey=${info.pubkey}`);
      return info;
    } catch (err) {
      lastErr = err;
      await sleep(500);
    }
  }
  throw new Error(`${name} did not become ready at ${url}: ${lastErr}`);
}

async function api(method, pathname, body) {
  const res = await fetch(`${BRIDGE_URL}${pathname}`, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(25_000),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, headers: res.headers, json };
}

function forceCleanupAllFnn() {
  if (process.platform === "win32") {
    spawnSync(
      "pwsh",
      [
        "-NoProfile",
        "-Command",
        "Get-Process -Name fnn -ErrorAction SilentlyContinue | Stop-Process -Force",
      ],
      { stdio: "ignore" },
    );
  }
}

function countRunningFnn() {
  if (process.platform !== "win32") return 0;
  const out = spawnSync(
    "pwsh",
    [
      "-NoProfile",
      "-Command",
      "@(Get-Process -Name fnn -ErrorAction SilentlyContinue).Count",
    ],
    { encoding: "utf-8" },
  );
  return Number((out.stdout || "0").trim()) || 0;
}

async function main() {
  assert.ok(
    fs.existsSync(FNN_BIN),
    `Missing Fiber daemon binary at ${FNN_BIN}. Place fnn v0.10.1 in <FIBER_NODES_ROOT>/bin/ with nodeA/nodeB configs in <FIBER_NODES_ROOT>/nodes/, or set FIBER_NODES_ROOT=/path/to/fiber-nodes.`,
  );
  forceCleanupAllFnn();

  const childProcs = [];
  const logFds = [];
  let bridge = null;

  const proof = {
    startedAt: new Date().toISOString(),
    network: "CKB Pudge Testnet",
    mode: "live_fiber",
    bridgeUrl: BRIDGE_URL,
    nodes: {},
    peerConnectivityProof: null,
    rusdProtocolSpecVerified: null,
    channelInitial: null,
    flow1_noShowAutoRefund: null,
    flow2_liveMeteredSession: null,
    portableReceiptVerification: null,
    channelFinal: null,
    sseVerified: false,
    auditEventsCount: 0,
    finishedAt: null,
  };

  try {
    // 1. Boot live nodeA and nodeB from <FIBER_NODES_ROOT>/nodes/
    const env = {
      ...process.env,
      FIBER_SECRET_KEY_PASSWORD: PASSWORD,
      RUST_LOG: "info",
    };

    for (const name of ["nodeA", "nodeB"]) {
      const nodeDir = path.join(FIBER_NODES_ROOT, "nodes", name);
      const cfgPath = path.join(nodeDir, "config.yml");
      assert.ok(
        fs.existsSync(cfgPath),
        `Missing config for ${name} at ${cfgPath}. Set FIBER_NODES_ROOT to a directory containing bin/ and nodes/{nodeA,nodeB}/config.yml.`,
      );
      const fd = fs.openSync(path.join(LOG_DIR, `e2e-${name}.log`), "w");
      logFds.push(fd);
      const proc = spawn(FNN_BIN, ["-c", cfgPath, "-d", nodeDir], {
        cwd: nodeDir,
        env,
        stdio: ["ignore", fd, fd],
        windowsHide: true,
      });
      childProcs.push({ name, proc });
    }

    await waitNodeReady("nodeA", "http://127.0.0.1:8227");
    await waitNodeReady("nodeB", "http://127.0.0.1:8237");

    // 2. Start PulseDesk Local Fiber Bridge on :3001
    bridge = createBridgeServer({ host: "127.0.0.1", port: BRIDGE_PORT, bridgeUrl: BRIDGE_URL });
    await bridge.start();
    console.log(`[E2E] Bridge started on ${BRIDGE_URL}`);

    // 3. Verify GET /api/status & GET /api/experts
    const statusRes = await api("GET", "/api/status");
    assert.equal(statusRes.status, 200, `Expected 200 status, got ${JSON.stringify(statusRes.json)}`);
    assert.equal(statusRes.json.mode, "live_fiber");
    assert.equal(statusRes.json.simulated, false);
    assert.equal(statusRes.headers.get("access-control-allow-origin"), "*");
    assert.equal(statusRes.json.channel.state, "ChannelReady");
    proof.nodes = {
      nodeA: statusRes.json.nodeA,
      nodeB: statusRes.json.nodeB,
    };
    assert.ok(statusRes.json.nodeA.connectedPeers >= 1, "Expected nodeA connectedPeers >= 1");
    assert.ok(statusRes.json.nodeB.connectedPeers >= 1, "Expected nodeB connectedPeers >= 1");
    proof.peerConnectivityProof = {
      nodeAPubkey: statusRes.json.nodeA.pubkey,
      nodeAConnectedPeers: statusRes.json.nodeA.connectedPeers,
      nodeBPubkey: statusRes.json.nodeB.pubkey,
      nodeBConnectedPeers: statusRes.json.nodeB.connectedPeers,
      channelState: statusRes.json.channel.state,
      channelId: statusRes.json.channel.channelId,
      fundingTxHash: statusRes.json.channel.fundingTxHash,
      verifiedAt: new Date().toISOString(),
    };
    proof.channelInitial = statusRes.json.channel;

    // 3b. Verify GET /api/protocol/rusd-spec on live Bridge (including live node udt_cfg_infos)
    const rusdSpecRes = await api("GET", "/api/protocol/rusd-spec");
    assert.equal(rusdSpecRes.status, 200, `RUSD spec failed: ${JSON.stringify(rusdSpecRes.json)}`);
    assert.equal(rusdSpecRes.json.ok, true);
    assert.equal(rusdSpecRes.json.mode, "live_fiber");
    assert.equal(
      rusdSpecRes.json.rusdSpec.code_hash,
      "0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a",
    );
    assert.equal(rusdSpecRes.json.rusdSpec.decimals, 8);
    assert.equal(rusdSpecRes.json.examples.holdInvoiceRusd250Usd.params[0].amount, "0xee6b280");
    assert.equal(
      rusdSpecRes.json.examples.openChannelRusd100Usd.params[0].funding_udt_type_script.code_hash,
      "0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a",
    );
    const liveRusdWhitelisted =
      Array.isArray(rusdSpecRes.json.liveNodeUdtWhitelist) &&
      rusdSpecRes.json.liveNodeUdtWhitelist.some(
        (u) =>
          u &&
          u.name === "RUSD" &&
          u.script?.code_hash ===
            "0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a",
      );
    assert.equal(
      liveRusdWhitelisted,
      true,
      `Expected live fnn v0.10.1 nodeB udt_cfg_infos to whitelist RUSD, got: ${JSON.stringify(rusdSpecRes.json.liveNodeUdtWhitelist)}`,
    );
    proof.rusdProtocolSpecVerified = {
      code_hash: rusdSpecRes.json.rusdSpec.code_hash,
      hash_type: rusdSpecRes.json.rusdSpec.hash_type,
      args: rusdSpecRes.json.rusdSpec.args,
      decimals: rusdSpecRes.json.rusdSpec.decimals,
      auto_accept_amount: rusdSpecRes.json.rusdSpec.auto_accept_amount,
      min_tlc_value: rusdSpecRes.json.rusdSpec.min_tlc_value,
      liveNodeRusdWhitelisted: liveRusdWhitelisted,
      sampleHoldInvoiceRusdAmountHex:
        rusdSpecRes.json.examples.holdInvoiceRusd250Usd.params[0].amount,
      sampleOpenChannelRusdAmountHex:
        rusdSpecRes.json.examples.openChannelRusd100Usd.params[0].funding_amount,
    };
    console.log(
      `[E2E] RUSD spec verified! liveNodeRusdWhitelisted=${liveRusdWhitelisted} | peers: nodeA=${statusRes.json.nodeA.connectedPeers}, nodeB=${statusRes.json.nodeB.connectedPeers}`,
    );

    const expertsRes = await api("GET", "/api/experts");
    assert.equal(expertsRes.status, 200);
    assert.equal(expertsRes.json.experts.length, 3);
    assert.equal(expertsRes.json.experts[0].affordable, true);

    // Quick SSE snapshot verification
    const sseController = new AbortController();
    const sseRes = await fetch(`${BRIDGE_URL}/api/events`, { signal: sseController.signal });
    assert.equal(sseRes.status, 200);
    assert.ok(sseRes.headers.get("content-type")?.includes("text/event-stream"));
    const reader = sseRes.body.getReader();
    const firstChunk = await reader.read();
    const sseText = new TextDecoder().decode(firstChunk.value);
    assert.ok(sseText.includes("event: snapshot"), `Expected SSE snapshot event, got: ${sseText.slice(0, 120)}`);
    sseController.abort();
    proof.sseVerified = true;

    // =========================================================================
    // FLOW 1: No-Show Auto-Refund (5 CKB Hold -> Received -> cancel_invoice -> 0 shannons lost)
    // =========================================================================
    console.log("[E2E] Running Flow 1: No-Show Auto-Refund (5 CKB Hold -> Cancel)...");
    const f1BeforeLocal = BigInt(statusRes.json.channel.localBalanceShannons);
    const f1BeforeRemote = BigInt(statusRes.json.channel.remoteBalanceShannons);

    const f1Create = await api("POST", "/api/sessions", {
      expertId: "sora-rust-fullstack",
      demoSpeed: "fast_5s",
      holdCkb: 5,
      sliceCkb: 1,
      learnerName: "E2E Learner",
    });
    assert.equal(f1Create.status, 201);
    const f1Id = f1Create.json.session.id;

    const f1Lock = await api("POST", `/api/sessions/${f1Id}/lock-hold`);
    assert.equal(f1Lock.status, 200, `Flow 1 lock-hold failed: ${JSON.stringify(f1Lock.json)}`);
    assert.equal(f1Lock.json.session.state, "HOLD_LOCKED");
    assert.equal(f1Lock.json.hold.nodeBStatus, "Received");
    assert.equal(f1Lock.json.hold.nodeAStatus, "Inflight");
    assert.equal(f1Lock.json.hold.preimageRevealed, undefined, "Preimage must NEVER be exposed while HOLD_LOCKED!");
    assert.equal(f1Lock.json.channel.offeredTlcBalanceCkb, 5);

    const f1Cancel = await api("POST", `/api/sessions/${f1Id}/cancel-hold`, {
      reason: "E2E No-Show Auto-Refund verification",
    });
    assert.equal(f1Cancel.status, 200, `Flow 1 cancel-hold failed: ${JSON.stringify(f1Cancel.json)}`);
    assert.equal(f1Cancel.json.session.state, "CANCELLED_REFUNDED");
    assert.equal(f1Cancel.json.refundedCkb, 5);
    assert.equal(f1Cancel.json.shannonsLost, 0);
    assert.equal(f1Cancel.json.channel.offeredTlcBalanceCkb, 0);
    assert.equal(BigInt(f1Cancel.json.channel.localBalanceShannons), f1BeforeLocal);
    assert.equal(BigInt(f1Cancel.json.channel.remoteBalanceShannons), f1BeforeRemote);

    proof.flow1_noShowAutoRefund = {
      sessionId: f1Id,
      holdAmountCkb: 5,
      paymentHash: f1Lock.json.hold.paymentHash,
      lockLatencyMs: f1Lock.json.latencyMs,
      offeredTlcWhileHeldCkb: f1Lock.json.channel.offeredTlcBalanceCkb,
      refundLatencyMs: f1Cancel.json.refundMs,
      refundedCkb: f1Cancel.json.refundedCkb,
      shannonsLost: f1Cancel.json.shannonsLost,
      localBeforeShannons: f1BeforeLocal.toString(),
      localAfterShannons: f1Cancel.json.channel.localBalanceShannons,
      exact100PctRefund: BigInt(f1Cancel.json.channel.localBalanceShannons) === f1BeforeLocal,
    };
    console.log(
      `[E2E] Flow 1 PASS! lock=${f1Lock.json.latencyMs}ms | cancel_refund=${f1Cancel.json.refundMs}ms | shannons_lost=0`,
    );

    // =========================================================================
    // FLOW 2: Live Metered Session (5 CKB Hold -> settle_invoice -> 2x 1 CKB slices -> end -> -7/+7 CKB)
    // =========================================================================
    console.log("[E2E] Running Flow 2: Live Metered Session (5 CKB Hold + 2x 1 CKB Slices)...");
    const f2BeforeLocal = BigInt(f1Cancel.json.channel.localBalanceShannons);
    const f2BeforeRemote = BigInt(f1Cancel.json.channel.remoteBalanceShannons);

    const f2Create = await api("POST", "/api/sessions", {
      expertId: "sora-rust-fullstack",
      demoSpeed: "fast_5s",
      holdCkb: 5,
      sliceCkb: 1,
      learnerName: "E2E Learner",
    });
    assert.equal(f2Create.status, 201);
    const f2Id = f2Create.json.session.id;

    const f2Lock = await api("POST", `/api/sessions/${f2Id}/lock-hold`);
    assert.equal(f2Lock.status, 200);
    assert.equal(f2Lock.json.hold.nodeBStatus, "Received");
    assert.equal(f2Lock.json.hold.preimageRevealed, undefined);

    const f2Join = await api("POST", `/api/sessions/${f2Id}/join-start`);
    assert.equal(f2Join.status, 200, `Flow 2 join-start failed: ${JSON.stringify(f2Join.json)}`);
    assert.equal(f2Join.json.session.state, "ACTIVE");
    assert.equal(f2Join.json.session.hold.nodeBStatus, "Paid");
    assert.equal(f2Join.json.session.hold.nodeAStatus, "Success");
    assert.ok(f2Join.json.session.hold.preimageRevealed, "Revealed preimage should be recorded after settle");

    // Verify revealed preimage hashes cleanly to paymentHash
    const preimageBuf = Buffer.from(f2Join.json.session.hold.preimageRevealed.slice(2), "hex");
    const recomputedHash = `0x${createHash("sha256").update(preimageBuf).digest("hex")}`;
    assert.equal(recomputedHash, f2Lock.json.hold.paymentHash);

    // Verify live chat, scratchpad, and Auto-Disconnect Guard halt
    const chatRes = await api("POST", `/api/sessions/${f2Id}/chat`, {
      sender: "learner",
      text: "Can we inspect my Fiber HTLC settlement timing?",
    });
    assert.equal(chatRes.status, 200);

    const padRes = await api("POST", `/api/sessions/${f2Id}/scratchpad`, {
      content: "// Updated live during Pudge E2E verification",
    });
    assert.equal(padRes.status, 200);

    const dropRes = await api("POST", `/api/sessions/${f2Id}/heartbeat`, {
      disconnect: true,
      reason: "E2E simulated connection drop",
    });
    assert.equal(dropRes.status, 200);
    assert.equal(dropRes.json.presence.meteringPaused, true);

    const blockedSlice = await api("POST", `/api/sessions/${f2Id}/tick-slice`);
    assert.equal(blockedSlice.status, 409);
    assert.equal(blockedSlice.json.code, "METERING_PAUSED");

    const reconnectRes = await api("POST", `/api/sessions/${f2Id}/heartbeat`, {
      reconnect: true,
    });
    assert.equal(reconnectRes.status, 200);
    assert.equal(reconnectRes.json.presence.meteringPaused, false);

    // Execute 2 real streaming slices (1 CKB each)
    const slice1 = await api("POST", `/api/sessions/${f2Id}/tick-slice`);
    assert.equal(slice1.status, 200, `Slice #1 failed: ${JSON.stringify(slice1.json)}`);
    assert.equal(slice1.json.slice.index, 1);
    assert.equal(slice1.json.slice.amountCkb, 1);
    assert.equal(slice1.json.slice.status, "Paid");

    const slice2 = await api("POST", `/api/sessions/${f2Id}/tick-slice`);
    assert.equal(slice2.status, 200, `Slice #2 failed: ${JSON.stringify(slice2.json)}`);
    assert.equal(slice2.json.slice.index, 2);
    assert.equal(slice2.json.slice.amountCkb, 1);
    assert.equal(slice2.json.slice.status, "Paid");

    // End session and verify exact balance delta (-7.00 CKB nodeA, +7.00 CKB nodeB)
    const f2End = await api("POST", `/api/sessions/${f2Id}/end`, { endedBy: "learner" });
    assert.equal(f2End.status, 200);
    assert.equal(f2End.json.session.state, "SETTLED");
    assert.equal(f2End.json.receipt.totalPaidCkb, 7);
    assert.equal(f2End.json.receipt.streamingSlicesCount, 2);
    assert.equal(f2End.json.receipt.economics.pulsedesk.platformFeeUsd, 0);

    // Verify live Ed25519 + HTLC Portable Income Receipt attached to SETTLED session
    const portableReceipt = f2End.json.portableReceipt;
    assert.ok(portableReceipt, "Expected portableReceipt on live settled session");
    assert.deepEqual(f2End.json.receipt.portableReceipt, portableReceipt);
    assert.equal(portableReceipt.receiptVersion, "pulsedesk-income-v1");
    assert.equal(portableReceipt.railMode, "live_fiber");
    assert.equal(portableReceipt.settlementAsset, "CKB");
    assert.equal(portableReceipt.totalCkb, 7);
    assert.equal(portableReceipt.totalUsd, 1.75);
    assert.equal(portableReceipt.slicePaymentHashes.length, 2);
    assert.equal(portableReceipt.openingHoldPaymentHash, f2Lock.json.hold.paymentHash);
    assert.equal(portableReceipt.openingHoldPreimage, f2Join.json.session.hold.preimageRevealed);

    // Independent verification via Bridge POST /api/receipts/verify
    const liveVerifyRes = await api("POST", "/api/receipts/verify", portableReceipt);
    assert.equal(liveVerifyRes.status, 200);
    assert.equal(liveVerifyRes.json.ok, true);
    assert.equal(liveVerifyRes.json.valid, true);
    assert.equal(liveVerifyRes.json.ed25519Valid, true);
    assert.equal(liveVerifyRes.json.htlcPreimageValid, true);
    assert.equal(liveVerifyRes.json.payloadHashValid, true);
    assert.equal(liveVerifyRes.json.tamperDetected, false);

    // Offline client-side verification via @pulsedesk/shared pure WebCrypto
    const offlineVerify = await verifyPortableReceipt(portableReceipt);
    assert.equal(offlineVerify.valid, true);
    assert.equal(offlineVerify.ed25519Valid, true);
    assert.equal(offlineVerify.htlcPreimageValid, true);
    assert.equal(offlineVerify.tamperDetected, false);

    // Tamper tests against live Bridge verifier
    const tamperUsdRes = await api("POST", "/api/receipts/verify", {
      ...portableReceipt,
      totalUsd: 1.76,
    });
    assert.equal(tamperUsdRes.status, 200);
    assert.equal(tamperUsdRes.json.valid, false);
    assert.equal(tamperUsdRes.json.ed25519Valid, false);
    assert.equal(tamperUsdRes.json.tamperDetected, true);

    const tamperPreimageRes = await api("POST", "/api/receipts/verify", {
      ...portableReceipt,
      openingHoldPreimage: "0x" + "11".repeat(32),
    });
    assert.equal(tamperPreimageRes.status, 200);
    assert.equal(tamperPreimageRes.json.valid, false);
    assert.equal(tamperPreimageRes.json.htlcPreimageValid, false);
    assert.equal(tamperPreimageRes.json.tamperDetected, true);

    proof.portableReceiptVerification = {
      portableReceipt,
      liveApiVerify: {
        valid: liveVerifyRes.json.valid,
        ed25519Valid: liveVerifyRes.json.ed25519Valid,
        htlcPreimageValid: liveVerifyRes.json.htlcPreimageValid,
        payloadHashValid: liveVerifyRes.json.payloadHashValid,
        tamperDetected: liveVerifyRes.json.tamperDetected,
        checksPassed: liveVerifyRes.json.checks.filter((c) => c.passed).length,
        checksTotal: liveVerifyRes.json.checks.length,
      },
      offlineWebCryptoVerify: {
        valid: offlineVerify.valid,
        ed25519Valid: offlineVerify.ed25519Valid,
        htlcPreimageValid: offlineVerify.htlcPreimageValid,
        tamperDetected: offlineVerify.tamperDetected,
      },
      tamperDetectionChecks: {
        tamperedTotalUsdCaught:
          tamperUsdRes.json.tamperDetected === true && tamperUsdRes.json.ed25519Valid === false,
        tamperedPreimageCaught:
          tamperPreimageRes.json.tamperDetected === true &&
          tamperPreimageRes.json.htlcPreimageValid === false,
      },
    };
    console.log(
      `[E2E] Live Ed25519 + HTLC Receipt PASS! railMode=${portableReceipt.railMode} | ed25519Valid=true | htlcPreimageValid=true | sha256=${portableReceipt.sha256PayloadHash.slice(0, 18)}...`,
    );

    const f2AfterLocal = BigInt(f2End.json.channel.localBalanceShannons);
    const f2AfterRemote = BigInt(f2End.json.channel.remoteBalanceShannons);
    const deltaNodeAShannons = f2AfterLocal - f2BeforeLocal;
    const deltaNodeBShannons = f2AfterRemote - f2BeforeRemote;

    assert.equal(deltaNodeAShannons, -700_000_000n, `Expected nodeA delta -7.00 CKB, got ${deltaNodeAShannons}`);
    assert.equal(deltaNodeBShannons, 700_000_000n, `Expected nodeB delta +7.00 CKB, got ${deltaNodeBShannons}`);

    const auditRes = await api("GET", "/api/audit-log?limit=200");
    assert.equal(auditRes.status, 200);
    assert.ok(auditRes.json.events.length >= 10);
    assert.ok(auditRes.json.events.every((e) => e.simulated === false));

    proof.flow2_liveMeteredSession = {
      sessionId: f2Id,
      openingHoldCkb: 5,
      holdPaymentHash: f2Lock.json.hold.paymentHash,
      holdPreimageRevealed: f2Join.json.session.hold.preimageRevealed,
      lockLatencyMs: f2Lock.json.latencyMs,
      settleLatencyMs: f2Join.json.settleMs,
      disconnectGuardBlockedSlice409: true,
      slices: [
        {
          index: slice1.json.slice.index,
          amountCkb: slice1.json.slice.amountCkb,
          paymentHash: slice1.json.slice.paymentHash,
          latencyMs: slice1.json.slice.latencyMs,
          status: slice1.json.slice.status,
        },
        {
          index: slice2.json.slice.index,
          amountCkb: slice2.json.slice.amountCkb,
          paymentHash: slice2.json.slice.paymentHash,
          latencyMs: slice2.json.slice.latencyMs,
          status: slice2.json.slice.status,
        },
      ],
      totalPaidCkb: f2End.json.receipt.totalPaidCkb,
      nodeABalanceBeforeCkb: Number(f2BeforeLocal) / 1e8,
      nodeABalanceAfterCkb: Number(f2AfterLocal) / 1e8,
      nodeADeltaCkb: Number(deltaNodeAShannons) / 1e8,
      nodeBBalanceBeforeCkb: Number(f2BeforeRemote) / 1e8,
      nodeBBalanceAfterCkb: Number(f2AfterRemote) / 1e8,
      nodeBDeltaCkb: Number(deltaNodeBShannons) / 1e8,
      receipt: f2End.json.receipt,
    };
    proof.channelFinal = f2End.json.channel;
    proof.auditEventsCount = auditRes.json.events.length;
    proof.finishedAt = new Date().toISOString();

    fs.writeFileSync(PROOF_OUT, JSON.stringify(proof, null, 2), "utf-8");
    console.log(
      `[E2E] Flow 2 PASS! settle=${f2Join.json.settleMs}ms | slice1=${slice1.json.slice.latencyMs}ms | slice2=${slice2.json.slice.latencyMs}ms | delta nodeA=${Number(deltaNodeAShannons) / 1e8} CKB, nodeB=+${Number(deltaNodeBShannons) / 1e8} CKB`,
    );
    console.log(`[E2E] Saved live Pudge proof to ${PROOF_OUT}`);
  } finally {
    if (bridge) {
      try {
        await bridge.close();
        console.log("[E2E] Closed Bridge HTTP server.");
      } catch (err) {
        console.error("[E2E] Error closing bridge:", err);
      }
    }

    for (const { name, proc } of childProcs) {
      if (proc.exitCode === null) {
        try {
          proc.kill("SIGTERM");
        } catch {
          // ignore
        }
      }
      console.log(`[E2E] Terminated ${name} (pid=${proc.pid})`);
    }
    await sleep(600);
    forceCleanupAllFnn();
    await sleep(400);

    for (const fd of logFds) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore
      }
    }

    const remaining = countRunningFnn();
    console.log(`[E2E] Process hygiene check: ${remaining} fnn.exe running.`);
    if (remaining !== 0) {
      process.exitCode = 1;
      throw new Error(`PROCESS HYGIENE FAILURE: ${remaining} fnn.exe still running!`);
    }
  }
}

main().catch((err) => {
  console.error("[E2E] FAILED:", err);
  process.exit(1);
});
