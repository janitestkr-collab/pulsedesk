import assert from "node:assert/strict";
import http from "node:http";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { RUSD_UDT_SPEC, VERIFIED_PUDGE_PROOF } from "@pulsedesk/shared";
import { createBridgeServer } from "../dist/server.js";

const publicKey = VERIFIED_PUDGE_PROOF.nodeB.pubkey;
const probe = "/api/protocol/hosted-lsp?expert=dina-ielts-english&slices=2";
const token = randomUUID();
const readyChannel = {
  channel_id: "0x" + "bc".repeat(32), pubkey: publicKey, is_public: false, enabled: true,
  state: { state_name: "ChannelReady" }, channel_features: "0x1", is_one_way: false,
  funding_udt_type_script: RUSD_UDT_SPEC.script, local_balance: "0x0", remote_balance: "0xc845880",
};

async function rig(t, config = {}) {
  const requests = [];
  const stub = http.createServer(async (req, res) => {
    let text = "";
    for await (const chunk of req) text += chunk;
    const rpc = JSON.parse(text);
    requests.push({ method: req.method, auth: req.headers.authorization, rpc });
    const result = config.answer?.(rpc) ?? { channels: [readyChannel] };
    if (config.redirect) {
      res.writeHead(307, { Location: "/credentials-must-not-follow" });
      return res.end();
    }
    res.writeHead(config.status ?? 200, { "content-type": "application/json" });
    res.end(JSON.stringify({ jsonrpc: "2.0", id: rpc.id, result, ...config.envelope }));
  });
  await new Promise(resolve => stub.listen(0, "127.0.0.1", resolve));
  const url = "http://127.0.0.1:" + stub.address().port;
  const bridge = createBridgeServer({
    host: "127.0.0.1", port: 0, nodeARpcUrl: url, nodeBRpcUrl: url,
    hostedLsp: config.hostedLsp ?? { url, token, publicKey },
  });
  await bridge.start();
  t.after(async () => {
    await bridge.close();
    await new Promise(resolve => stub.close(resolve));
  });
  const read = async (path = probe, init = {}) => {
    const res = await fetch("http://127.0.0.1:" + bridge.server.address().port + path, init);
    const body = await res.json();
    assert.ok(!JSON.stringify(body).includes(token));
    return { status: res.status, body, headers: res.headers };
  };
  return { read, requests, bridge };
}

test("no LSP configuration makes no network call and leaves the old bridge available", async t => {
  const { read, requests } = await rig(t, { hostedLsp: {} });
  const result = await read();
  assert.equal(result.status, 200);
  assert.equal(result.body.state, "not_configured");
  assert.equal(result.body.checked, false);
  assert.equal((await read("/api/health")).body.mode, "live_fiber");
  assert.equal(requests.length, 0);
});

test("real loopback HTTP exchange sends only tenant list_channels and filters the reply", async t => {
  const { read, requests } = await rig(t);
  const { status, body } = await read();
  assert.equal(status, 200);
  assert.equal(body.state, "capacity_available");
  assert.equal(body.checked, true);
  assert.equal(body.targetVersion, "0.11.0-rc2");
  assert.equal(body.maxInboundUnits, "210000000");
  assert.equal(body.settled, false);
  assert.equal(body.rpcVersionVerified, false);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].method, "POST");
  assert.equal(requests[0].auth, "Bearer " + token);
  assert.deepEqual(requests[0].rpc, {
    id: 1, jsonrpc: "2.0", method: "list_channels",
    params: [{ pubkey: publicKey, include_closed: false }],
  });
  assert.ok(!JSON.stringify(body).includes(publicKey));
  assert.ok(!JSON.stringify(body).includes(readyChannel.channel_id));
});

test("a public, disabled, V1, unready, wrong-peer or wrong-asset channel cannot satisfy the quote", async t => {
  const variants = [
    { is_public: true }, { enabled: false }, { channel_features: "0x0" },
    { channel_features: undefined }, { state: { state_name: "ShuttingDown" } },
    { pubkey: VERIFIED_PUDGE_PROOF.nodeA.pubkey }, { funding_udt_type_script: null },
    { funding_udt_type_script: { ...RUSD_UDT_SPEC.script, args: "0x01" } },
    { remote_balance: "-1" }, { remote_balance: "1000000000000" },
    { remote_balance: "0x" + "f".repeat(33) },
  ];
  const { read } = await rig(t, { answer: () => ({
    channels: variants.map(change => ({ ...readyChannel, ...change })),
  }) });
  assert.equal((await read()).body.state, "no_matching_channel");
});

test("inbound capacity must cover the full quote on one private channel", async t => {
  const { read } = await rig(t, { answer: () => ({
    channels: [0, 1].map(n => ({ ...readyChannel, channel_id: "0x" + String(n + 1).repeat(64),
      local_balance: "0xdeadbeef", remote_balance: "0xc84587f" })),
  }) });
  assert.equal((await read()).body.state, "insufficient_capacity");
  assert.equal((await read(probe.replace("slices=2", "slices=1"))).body.state, "capacity_available");
});

test("reject partial configuration, plain remote HTTP, userinfo, query credentials and fragments", async t => {
  for (const url of ["http://example.invalid", "https://name@localhost/",
    "https://example.invalid/?secret=x", "https://example.invalid/#token", "ftp://localhost/"]) {
    const { read, requests } = await rig(t, { hostedLsp: { url, token, publicKey } });
    assert.equal((await read()).body.state, "invalid_config");
    assert.equal(requests.length, 0);
  }
  const { read } = await rig(t, { hostedLsp: { publicKey } });
  assert.equal((await read()).body.state, "invalid_config");
});

test("RPC errors, malformed responses, redirects and authentication failures stay private", async t => {
  for (const failure of [{ envelope: { id: 99 } }, { envelope: { jsonrpc: "1.0" } },
    { envelope: { error: { code: -1, message: token } } }, { status: 401 },
    { answer: () => ({ data: token }) }, { redirect: true }]) {
    const { read, requests } = await rig(t, failure);
    const { body } = await read();
    assert.equal(body.state, "unavailable");
    assert.equal(body.checked, false);
    assert.equal(requests.length, 1);
  }
});

test("the standalone path selects only a ready native CKB channel and never borrows the captured TX", async t => {
  const ckb = { ...readyChannel, funding_udt_type_script: null, offered_tlc_balance: "0x0",
    received_tlc_balance: "0x0", channel_outpoint: "0x" + "12".repeat(32) + "00000000",
    channel_id: "0x" + "13".repeat(32), local_balance: "0x3b9aca00" };
  let channels = [readyChannel, ckb];
  const { read } = await rig(t, { answer: rpc => {
    if (rpc.method === "list_channels") return { channels };
    if (rpc.method === "node_info") return { pubkey: publicKey, version: "0.10.1",
      addresses: [], chain_hash: VERIFIED_PUDGE_PROOF.chainHash };
    return { peers: [{ pubkey: publicKey }] };
  } });
  const live = await read("/api/status");
  assert.equal(live.body.channel?.channelId, ckb.channel_id);
  assert.equal(live.body.channel.fundingTxHash, "0x" + "12".repeat(32));
  for (channels of [[readyChannel], [{ ...ckb, channel_outpoint: null }],
    [{ ...ckb, state: { state_name: "Closed" } }]]) {
    assert.equal((await read("/api/status")).status, 503);
  }
});

test("browser requests from an unrelated origin cannot invoke the local bridge", async t => {
  const { read, requests } = await rig(t);
  const result = await read(probe, { headers: { origin: "https://unrelated.invalid" } });
  assert.equal(result.status, 403);
  assert.equal(result.headers.get("access-control-allow-origin"), null);
  assert.equal(requests.length, 0);
});

// Standalone RPC contract exercise only. No fnn process, live payment or historical replay.
test("the v0.10.1 bridge still cancels and settles CKB with a hosted tenant configured", async t => {
  const scale = 100_000_000n;
  const funds = { learner: 100n * scale, expert: 0n, held: 0n };
  const records = new Map();
  const nativeId = "0x" + "ab".repeat(32);
  const tx = "0x" + "23".repeat(32);
  let invoiceNumber = 0;
  const hex = n => "0x" + n.toString(16);
  const { read, requests } = await rig(t, { answer: rpc => {
    const [input] = rpc.params;
    switch (rpc.method) {
      case "node_info":
        return { pubkey: publicKey, version: "0.10.1", addresses: [], chain_hash: VERIFIED_PUDGE_PROOF.chainHash };
      case "list_peers": return { peers: [{ pubkey: publicKey }] };
      case "list_channels":
        return { channels: [readyChannel, {
          channel_id: nativeId, pubkey: publicKey, state: { state_name: "ChannelReady" },
          funding_udt_type_script: null, channel_outpoint: tx + "00000000",
          offered_tlc_balance: hex(funds.held), received_tlc_balance: "0x0",
          local_balance: hex(funds.learner), remote_balance: hex(funds.expert),
        }] };
      case "new_invoice": {
        const hash = input.payment_hash || "0x" + (++invoiceNumber).toString(16).padStart(64, "0");
        const entry = { invoice_address: "local_" + hash, status: "Open", auto: !input.payment_hash,
          invoice: { amount: input.amount, currency: input.currency, data: { payment_hash: hash, attrs: [] } } };
        records.set(hash, entry);
        return entry;
      }
      case "send_payment": {
        const hash = input.invoice.slice(6);
        const entry = records.get(hash);
        const units = BigInt(entry.invoice.amount);
        funds.learner -= units;
        if (entry.auto) funds.expert += units;
        else funds.held += units;
        entry.status = entry.auto ? "Paid" : "Received";
        return { payment_hash: hash, status: entry.auto ? "Success" : "Inflight" };
      }
      case "get_invoice": return records.get(input.payment_hash);
      case "get_payment": {
        const status = { Received: "Inflight", Paid: "Success", Cancelled: "Failed" }[records.get(input.payment_hash).status];
        return { status, payment_hash: input.payment_hash };
      }
      case "cancel_invoice":
        funds.learner += funds.held;
        funds.held = 0n;
        records.get(input.payment_hash).status = "Cancelled";
        return records.get(input.payment_hash);
      case "settle_invoice":
        funds.expert += funds.held;
        funds.held = 0n;
        records.get(input.payment_hash).status = "Paid";
        return null;
      default: return {};
    }
  } });
  async function post(path, data = {}, status = 200) {
    const res = await read(path, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(data) });
    assert.equal(res.status, status, path + " " + res.body.code);
    return res.body;
  }
  async function reserve(maxSlices) {
    const { session } = await post("/api/sessions", { expertId: "dina-ielts-english" }, 201);
    const base = "/api/sessions/" + session.id;
    const h = await post(base + "/lock-hold", { maxSlices });
    assert.equal(h.session.state, "HOLD_LOCKED");
    assert.equal(h.hold.preimageRevealed, undefined);
    assert.equal(h.channel.fundingTxHash, tx);
    return base;
  }
  assert.equal((await read(probe)).body.state, "capacity_available");
  const canceled = await post(await reserve() + "/cancel-hold");
  assert.equal(canceled.shannonsLost, 0);
  assert.equal(canceled.channel.localBalanceCkb, 100);
  const base = await reserve(2);
  const started = await post(base + "/join-start");
  assert.equal(started.session.state, "ACTIVE");
  assert.equal(started.session.totalPaidUsd, 1.5);
  await post(base + "/heartbeat", { disconnect: true });
  await post(base + "/tick-slice", { expectedIndex: 1 }, 409);
  await post(base + "/heartbeat", { reconnect: true });
  await post(base + "/tick-slice", { expectedIndex: 1 });
  await post(base + "/tick-slice", { expectedIndex: 1 }, 409);
  await post(base + "/tick-slice", { expectedIndex: 2 });
  assert.equal((await post(base + "/tick-slice", { expectedIndex: 3 }, 409)).code, "SESSION_LIMIT");
  const done = await post(base + "/end");
  assert.equal(done.receipt.totalPaidUsd, 2.1);
  assert.equal(done.receipt.fundingTxHash, tx);
  assert.equal(done.portableReceipt.settlementAsset, "CKB");
  assert.equal((await post("/api/receipts/verify", { receipt: done.portableReceipt })).valid, true);
  assert.equal(funds.learner, 9_160_000_000n);
  assert.equal(funds.expert, 840_000_000n);
  assert.equal(requests.filter(r => r.auth).length, 1);
  assert.ok(requests.filter(r => r.rpc.method === "new_invoice")
    .every(r => r.rpc.params[0].currency === "Fibt" && !r.rpc.params[0].udt_type_script));
  assert.equal(records.size, 4);
});

test("invalid amounts and interval limits stop before the bridge calls a node", async t => {
  const { read, requests } = await rig(t);
  const post = (url, value) => read(url, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(value),
  });
  for (const holdCkb of [-1, null, 1e-9, 9e18, "0.1"]) {
    assert.equal((await post("/api/sessions", { expertId: "dina-ielts-english", holdCkb })).status, 400);
  }
  assert.equal((await post("/api/sessions/test/lock-hold", { maxSlices: -1 })).status, 400);
  assert.equal(requests.length, 0);
});
