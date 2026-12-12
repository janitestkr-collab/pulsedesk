import { createHash, randomBytes, randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import {
  CURATED_EXPERTS,
  DISPLAY_USD_PER_CKB,
  PORTABLE_RECEIPT_VERSION,
  VERIFIED_PUDGE_PROOF,
  attachAffordability,
  buildRusdProtocolSpec,
  ckbToShannons,
  ckbToUsd,
  computeEconomicsComparison,
  generateReceiptIssuerKeyPair,
  getExpertById,
  limitReached,
  recordInterval,
  hexToShannons,
  round1,
  round4,
  shannonsToCkb,
  shannonsToHex,
  signPortableReceipt,
  verifyPortableReceipt,
  type ChannelSnapshot,
  type ChatMessage,
  type CreateSessionInput,
  type DemoSpeed,
  type ExpertWithAffordability,
  type FiberRpcAuditEvent,
  type HoldInvoiceRecord,
  type NodeSnapshot,
  type PortableIncomeReceipt,
  type ReceiptIssuerKeyPair,
  type ReceiptVerificationResult,
  type RusdProtocolSpecResponse,
  type SessionReceipt,
  type SessionRecord,
  type SliceReceipt,
  type StatusResponse,
  type VerifyPortableReceiptOptions,
} from "@pulsedesk/shared";
import { FiberRpcClient, pollUntil, sleep, type FiberChannel, type FiberNodeInfo } from "./fiber-rpc.js";

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly extra?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, extra?: Record<string, unknown>) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export interface BridgeStreamEvent {
  type: "audit" | "session" | "channel";
  data: unknown;
}

export interface BridgeEngineOptions {
  nodeARpcUrl?: string;
  nodeBRpcUrl?: string;
  bridgeUrl?: string;
}

const PUDGE_EXPLORER_TX_BASE = "https://pudge.explorer.nervos.org/transaction/";
const MAX_AUDIT_LOG = 500;

function readyCkbChannel(channels: FiberChannel[], peer: string) {
  return channels.find(c => c.pubkey === peer && c.state?.state_name === "ChannelReady" &&
    c.enabled !== false && c.funding_udt_type_script == null &&
    typeof c.channel_outpoint === "string" && /^0x[0-9a-f]{72}$/i.test(c.channel_outpoint));
}

export class LiveFiberBridgeEngine {
  readonly nodeA: FiberRpcClient;
  readonly nodeB: FiberRpcClient;
  readonly bridgeUrl: string;

  private readonly sessions = new Map<string, SessionRecord>();
  /** Secret 32-byte preimages held strictly in gatekeeper memory until mutual join settle_invoice. */
  private readonly holdPreimages = new Map<string, string>();
  /** Baseline nodeA local_balance right before lock-hold to verify exact 0-shannon-loss refund. */
  private readonly holdBaselineShannons = new Map<string, bigint>();
  /** Per-session serialization mutex to prevent concurrent payment/state races. */
  private readonly sessionLocks = new Map<string, Promise<unknown>>();
  private readonly auditLog: FiberRpcAuditEvent[] = [];
  private readonly listeners = new Set<(event: BridgeStreamEvent) => void>();

  private cachedNodeBPubkey: string | null = null;
  private cachedChannel: ChannelSnapshot | null = null;
  private issuerKeyPairPromise: Promise<ReceiptIssuerKeyPair> | null = null;

  constructor(options: BridgeEngineOptions = {}) {
    this.nodeA = new FiberRpcClient("nodeA", options.nodeARpcUrl ?? "http://127.0.0.1:8227");
    this.nodeB = new FiberRpcClient("nodeB", options.nodeBRpcUrl ?? "http://127.0.0.1:8237");
    this.bridgeUrl = options.bridgeUrl ?? "http://127.0.0.1:3001";
  }

  private getIssuerKeyPair(): Promise<ReceiptIssuerKeyPair> {
    if (!this.issuerKeyPairPromise) {
      this.issuerKeyPairPromise = generateReceiptIssuerKeyPair();
    }
    return this.issuerKeyPairPromise;
  }

  async verifyReceipt(
    input: unknown,
    options?: VerifyPortableReceiptOptions,
  ): Promise<ReceiptVerificationResult> {
    return verifyPortableReceipt(input, options);
  }

  async getRusdProtocolSpec(): Promise<RusdProtocolSpecResponse> {
    let expertNodePubkey = this.cachedNodeBPubkey ?? VERIFIED_PUDGE_PROOF.nodeB.pubkey;
    let liveNodeUdtWhitelist: unknown[] | undefined;

    try {
      const infoB = (await this.nodeB.nodeInfo()).result;
      if (infoB.chain_hash !== VERIFIED_PUDGE_PROOF.chainHash) throw new Error("Wrong test network");
      expertNodePubkey = infoB.pubkey;
      if (Array.isArray(infoB.udt_cfg_infos)) {
        liveNodeUdtWhitelist = infoB.udt_cfg_infos;
      }
    } catch {
      // Allow spec inspection even if local nodes are currently offline
    }

    return buildRusdProtocolSpec({
      mode: "live_fiber",
      expertNodePubkey,
      sampleHoldPaymentHash: VERIFIED_PUDGE_PROOF.holdSettleProof.paymentHash,
      liveNodeUdtWhitelist,
    });
  }

  subscribe(listener: (event: BridgeStreamEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: BridgeStreamEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Ignore disconnected SSE listeners
      }
    }
  }

  private recordAudit(
    input: Omit<FiberRpcAuditEvent, "id" | "timestamp" | "mode" | "simulated">,
  ): FiberRpcAuditEvent {
    const event: FiberRpcAuditEvent = {
      id: `aud_${randomUUID().slice(0, 12)}`,
      timestamp: new Date().toISOString(),
      mode: "live_fiber",
      simulated: false,
      ...input,
    };
    this.auditLog.push(event);
    if (this.auditLog.length > MAX_AUDIT_LOG) {
      this.auditLog.splice(0, this.auditLog.length - MAX_AUDIT_LOG);
    }
    this.emit({ type: "audit", data: event });
    return event;
  }

  private async withSessionLock<T>(sessionId: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.sessionLocks.get(sessionId) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const nextChain = previous.catch(() => undefined).then(() => gate);
    this.sessionLocks.set(sessionId, nextChain);

    await previous.catch(() => undefined);
    try {
      return await fn();
    } finally {
      release();
      if (this.sessionLocks.get(sessionId) === nextChain) {
        this.sessionLocks.delete(sessionId);
      }
    }
  }

  private buildNodeSnapshot(
    label: "nodeA" | "nodeB",
    info: FiberNodeInfo,
    connectedPeers: number,
  ): NodeSnapshot {
    const proofNode = label === "nodeA" ? VERIFIED_PUDGE_PROOF.nodeA : VERIFIED_PUDGE_PROOF.nodeB;
    return {
      label,
      role: label === "nodeA" ? "learner" : "expert",
      rpcUrl: new URL(label === "nodeA" ? this.nodeA.rpcUrl : this.nodeB.rpcUrl).origin,
      version: info.version,
      commitHash: info.commit_hash,
      pubkey: info.pubkey,
      cktAddress: proofNode.pubkey === info.pubkey ? proofNode.cktAddress : "",
      chainHash: info.chain_hash,
      connectedPeers,
    };
  }

  private mapChannelSnapshot(channel: FiberChannel): ChannelSnapshot {
    const localShannons = hexToShannons(channel.local_balance);
    const offeredShannons = hexToShannons(channel.offered_tlc_balance);
    const remoteShannons = hexToShannons(channel.remote_balance);
    const receivedShannons = hexToShannons(channel.received_tlc_balance);

    const localCkb = shannonsToCkb(localShannons);
    const offeredCkb = shannonsToCkb(offeredShannons);
    const remoteCkb = shannonsToCkb(remoteShannons);
    const receivedCkb = shannonsToCkb(receivedShannons);

    const outpoint = channel.channel_outpoint;
    if (!outpoint) throw new HttpError(503, "NO_FUNDING_TX", "Missing channel funding outpoint.");
    const fundingTxHash = outpoint.slice(0, 66);

    return {
      channelId: channel.channel_id,
      channelOutpoint: outpoint,
      fundingTxHash,
      pudgeExplorerUrl: `${PUDGE_EXPLORER_TX_BASE}${fundingTxHash}`,
      state: channel.state?.state_name ?? "Unknown",
      localBalanceShannons: localShannons.toString(),
      localBalanceCkb: localCkb,
      localBalanceUsd: ckbToUsd(localCkb),
      offeredTlcBalanceShannons: offeredShannons.toString(),
      offeredTlcBalanceCkb: offeredCkb,
      remoteBalanceShannons: remoteShannons.toString(),
      remoteBalanceCkb: remoteCkb,
      remoteBalanceUsd: ckbToUsd(remoteCkb),
      receivedTlcBalanceShannons: receivedShannons.toString(),
      receivedTlcBalanceCkb: receivedCkb,
      totalCapacityCkb: round4(localCkb + offeredCkb + remoteCkb + receivedCkb),
      updatedAt: new Date().toISOString(),
    };
  }

  async ensureNodesAndChannel(): Promise<{
    nodeA: NodeSnapshot;
    nodeB: NodeSnapshot;
    channel: ChannelSnapshot;
  }> {
    let infoA: FiberNodeInfo;
    let infoB: FiberNodeInfo;
    try {
      const [resA, resB] = await Promise.all([this.nodeA.nodeInfo(), this.nodeB.nodeInfo()]);
      infoA = resA.result;
      infoB = resB.result;
    } catch (err) {
      throw new HttpError(
        503,
        "FIBER_NODES_OFFLINE",
        "Local nodes are unreachable. Check the two testnet nodes before starting a session.",
      );
    }

    if (infoA.chain_hash !== VERIFIED_PUDGE_PROOF.chainHash || infoB.chain_hash !== infoA.chain_hash) {
      throw new HttpError(503, "WRONG_NETWORK", "Both local nodes must be on the Pudge testnet.");
    }
    this.cachedNodeBPubkey = infoB.pubkey;

    const [peersARes, peersBRes] = await Promise.all([
      this.nodeA.listPeers(),
      this.nodeB.listPeers(),
    ]);
    let peersA = peersARes.result.peers ?? [];
    const peersB = peersBRes.result.peers ?? [];

    const alreadyConnected = peersA.some((p) => p.pubkey === infoB.pubkey);
    if (!alreadyConnected) {
      const targetAddr =
        infoB.addresses.find((a) => a.includes("/tcp/") && !a.includes("/ws/")) ??
        infoB.addresses[0];
      if (targetAddr) {
        const localAddr = targetAddr.replace("/ip4/0.0.0.0/", "/ip4/127.0.0.1/");
        const connRes = await this.nodeA.connectPeer({ address: localAddr });
        this.recordAudit({
          node: "nodeA",
          method: "connect_peer",
          summary: `Auto-connected Learner nodeA -> Expert nodeB (${localAddr})`,
          status: "Connected",
          latencyMs: connRes.latencyMs,
          rawParams: { address: localAddr },
        });
        await sleep(300);
        peersA = (await this.nodeA.listPeers()).result.peers ?? [];
      }
    }

    const chRes = await this.nodeA.listChannels({ pubkey: infoB.pubkey });
    const channels = chRes.result.channels ?? [];
    const active = readyCkbChannel(channels, infoB.pubkey);

    if (!active) {
      throw new HttpError(
        503,
        "NO_READY_CHANNEL",
        "No active Fiber channel found between nodeA and nodeB.",
      );
    }

    const channelSnapshot = this.mapChannelSnapshot(active);
    this.cachedChannel = channelSnapshot;

    return {
      nodeA: this.buildNodeSnapshot("nodeA", infoA, peersA.length),
      nodeB: this.buildNodeSnapshot("nodeB", infoB, peersB.length),
      channel: channelSnapshot,
    };
  }

  async refreshChannel(): Promise<ChannelSnapshot> {
    if (!this.cachedNodeBPubkey) {
      const { channel } = await this.ensureNodesAndChannel();
      return channel;
    }
    const chRes = await this.nodeA.listChannels({ pubkey: this.cachedNodeBPubkey });
    const channels = chRes.result.channels ?? [];
    const active = readyCkbChannel(channels, this.cachedNodeBPubkey);
    if (!active) {
      throw new HttpError(503, "NO_READY_CHANNEL", "No ready Fiber channel between nodeA and nodeB.");
    }
    const snapshot = this.mapChannelSnapshot(active);
    this.cachedChannel = snapshot;
    this.emit({ type: "channel", data: snapshot });
    return snapshot;
  }

  async getStatus(): Promise<StatusResponse> {
    const { nodeA, nodeB, channel } = await this.ensureNodesAndChannel();
    const activeSessionsCount = [...this.sessions.values()].filter(
      (s) => s.state === "HOLD_LOCKED" || s.state === "ACTIVE",
    ).length;

    return {
      ok: true,
      mode: "live_fiber",
      modeLabel: `Live Local Fiber Bridge (fnn v${nodeA.version})`,
      simulated: false,
      network: "CKB Pudge Testnet",
      currency: "Fibt",
      displayUsdPerCkb: DISPLAY_USD_PER_CKB,
      bridgeUrl: this.bridgeUrl,
      nodeA,
      nodeB,
      channel,
      verifiedProof: VERIFIED_PUDGE_PROOF,
      activeSessionsCount,
      auditLogCount: this.auditLog.length,
      timestamp: new Date().toISOString(),
    };
  }

  async getExperts(): Promise<{
    mode: "live_fiber";
    channel: ChannelSnapshot;
    experts: ExpertWithAffordability[];
  }> {
    const channel = await this.refreshChannel();
    return {
      mode: "live_fiber",
      channel,
      experts: attachAffordability(CURATED_EXPERTS, channel),
    };
  }

  listSessions(): SessionRecord[] {
    return [...this.sessions.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getSession(sessionId: string): SessionRecord {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new HttpError(404, "SESSION_NOT_FOUND", `Session ${sessionId} not found.`);
    }
    return session;
  }

  getAuditLog(options: { limit?: number; sessionId?: string } = {}): FiberRpcAuditEvent[] {
    const limit = Math.min(Math.max(1, options.limit ?? 100), MAX_AUDIT_LOG);
    const filtered = options.sessionId
      ? this.auditLog.filter((e) => e.sessionId === options.sessionId)
      : this.auditLog;
    return filtered.slice(-limit);
  }

  async createSession(input: CreateSessionInput): Promise<SessionRecord> {
    const expert = getExpertById(input.expertId);
    if (!expert) {
      throw new HttpError(400, "INVALID_EXPERT", `Unknown expertId: ${input.expertId}`);
    }

    const demoSpeed: DemoSpeed = input.demoSpeed === "fast_5s" ? "fast_5s" : "real_30s";
    const openingHoldCkb =
      typeof input.holdCkb === "number" && Number.isFinite(input.holdCkb) && input.holdCkb > 0
        ? round4(input.holdCkb)
        : expert.openingHoldCkb;
    const rateCkbPerSlice =
      typeof input.sliceCkb === "number" && Number.isFinite(input.sliceCkb) && input.sliceCkb > 0
        ? round4(input.sliceCkb)
        : expert.rateCkbPerSlice;

    const channel = await this.refreshChannel();
    if (channel.localBalanceCkb < openingHoldCkb) {
      throw new HttpError(
        402,
        "INSUFFICIENT_CHANNEL_BALANCE",
        `Need at least ${openingHoldCkb} CKB spendable in channel (current: ${channel.localBalanceCkb} CKB).`,
      );
    }

    const now = new Date().toISOString();
    const id = `sess_${randomUUID()}`;
    const learnerName = input.learnerName?.trim() || "You (Learner)";

    const session: SessionRecord = {
      id,
      mode: "live_fiber",
      state: "IDLE",
      expertId: expert.id,
      expert,
      learnerName,
      demoSpeed,
      tickIntervalMs: demoSpeed === "fast_5s" ? 5_000 : 30_000,
      openingHoldCkb,
      openingHoldUsd: ckbToUsd(openingHoldCkb),
      rateCkbPerSlice,
      rateUsdPerSlice: ckbToUsd(rateCkbPerSlice),
      createdAt: now,
      updatedAt: now,
      slices: [],
      totalPaidCkb: 0,
      totalPaidUsd: 0,
      chat: [
        {
          id: `msg_${randomUUID().slice(0, 8)}`,
          sender: "system",
          senderName: "PulseDesk",
          text: `Review the opening fee for ${expert.name} before reserving a spot.`,
          timestamp: now,
        },
      ],
      scratchpad: expert.samplePrompt,
      presence: {
        learnerOnline: true,
        expertOnline: false,
        connectionHealthy: true,
        meteringPaused: false,
        lastHeartbeatAt: now,
      },
      channel,
    };

    this.sessions.set(id, session);
    this.emit({ type: "session", data: session });
    return session;
  }

  async lockHold(sessionId: string, maxSlices?: number): Promise<{
    mode: "live_fiber";
    session: SessionRecord;
    hold: HoldInvoiceRecord;
    channel: ChannelSnapshot;
    latencyMs: number;
    auditEvents: FiberRpcAuditEvent[];
  }> {
    return this.withSessionLock(sessionId, async () => {
      const session = this.getSession(sessionId);
      if (session.state !== "IDLE") {
        throw new HttpError(
          409,
          "INVALID_STATE",
          `Cannot lock hold in state ${session.state}; session must be IDLE.`,
        );
      }

      const channelBefore = await this.refreshChannel();
      const amountShannons = ckbToShannons(session.openingHoldCkb);
      const localBeforeShannons = BigInt(channelBefore.localBalanceShannons);

      if (localBeforeShannons < amountShannons) {
        throw new HttpError(
          402,
          "INSUFFICIENT_CHANNEL_BALANCE",
          `Insufficient spendable channel balance (${channelBefore.localBalanceCkb} CKB) for ${session.openingHoldCkb} CKB hold.`,
        );
      }

      // Generate 32-byte random preimage strictly in gatekeeper memory (never exposed until mutual join!)
      const preimageBytes = randomBytes(32);
      const preimageHex = `0x${preimageBytes.toString("hex")}`;
      const paymentHash = `0x${createHash("sha256").update(preimageBytes).digest("hex")}`;

      const events: FiberRpcAuditEvent[] = [];
      const flowStart = performance.now();

      // Step 1: nodeB creates Hold Invoice with payment_hash ONLY (no payment_preimage!)
      const invParams = {
        amount: shannonsToHex(amountShannons),
        currency: "Fibt" as const,
        description: `PulseDesk Protected Hold — ${session.id} (${session.expert.name})`,
        expiry: "0xe10",
        payment_hash: paymentHash,
        hash_algorithm: "sha256" as const,
      };
      const invRes = await this.nodeB.newInvoice(invParams);
      events.push(
        this.recordAudit({
          sessionId,
          node: "nodeB",
          method: "new_invoice",
          summary: `Created Hold Invoice (${session.openingHoldCkb} CKB, hash-only, preimage locked in gatekeeper)`,
          paymentHash,
          status: "Open",
          latencyMs: invRes.latencyMs,
          amountCkb: session.openingHoldCkb,
          rawParams: invParams,
          rawResult: {
            invoice_address: invRes.result.invoice_address,
            payment_hash: invRes.result.invoice?.data?.payment_hash ?? paymentHash,
          },
        }),
      );

      // Step 2: nodeA sends payment -> HTLC locks in-flight
      const sendRes = await this.nodeA.sendPayment(invRes.result.invoice_address);
      events.push(
        this.recordAudit({
          sessionId,
          node: "nodeA",
          method: "send_payment",
          summary: `Learner locked ${session.openingHoldCkb} CKB Hold HTLC (not settled yet)`,
          paymentHash,
          status: sendRes.result.status,
          latencyMs: sendRes.latencyMs,
          amountCkb: session.openingHoldCkb,
          rawParams: { invoice: `${invRes.result.invoice_address.slice(0, 36)}...` },
          rawResult: { status: sendRes.result.status, payment_hash: sendRes.result.payment_hash },
        }),
      );

      // Step 3: Poll nodeB.get_invoice until Received
      const heldPollStart = performance.now();
      const heldInv = await pollUntil(
        async () => (await this.nodeB.getInvoice(paymentHash)).result,
        (inv) => inv.status === "Received" || inv.status === "Cancelled" || inv.status === "Expired",
        { timeoutMs: 20_000, intervalMs: 40, label: `nodeB.get_invoice(${paymentHash}) == Received` },
      );

      if (heldInv.status !== "Received") {
        throw new HttpError(
          500,
          "HOLD_LOCK_FAILED",
          `Hold invoice reached unexpected status ${heldInv.status} instead of Received.`,
        );
      }

      const payWhileHeld = (await this.nodeA.getPayment(paymentHash)).result;
      const lockLatencyMs = round1(performance.now() - flowStart);

      events.push(
        this.recordAudit({
          sessionId,
          node: "nodeB",
          method: "get_invoice",
          summary: `Hold HTLC confirmed Received on Expert nodeB (nodeA=${payWhileHeld.status}, funds protected)`,
          paymentHash,
          status: heldInv.status,
          latencyMs: round1(performance.now() - heldPollStart),
          amountCkb: session.openingHoldCkb,
          rawResult: { nodeB_status: heldInv.status, nodeA_status: payWhileHeld.status },
        }),
      );

      // Store private preimage & pre-hold baseline ONLY after lock succeeded
      this.holdPreimages.set(sessionId, preimageHex);
      this.holdBaselineShannons.set(sessionId, localBeforeShannons);

      const channelAfter = await this.refreshChannel();
      const now = new Date();
      const nowIso = now.toISOString();

      const hold: HoldInvoiceRecord = {
        paymentHash,
        invoiceAddress: invRes.result.invoice_address,
        amountCkb: session.openingHoldCkb,
        amountShannons: amountShannons.toString(),
        amountUsd: session.openingHoldUsd,
        currency: "Fibt",
        hashAlgorithm: "sha256",
        nodeBStatus: "Received",
        nodeAStatus: payWhileHeld.status,
        lockedAt: nowIso,
        lockLatencyMs,
      };

      session.state = "HOLD_LOCKED";
      session.maxSlices = maxSlices;
      session.hold = hold;
      session.holdExpiresAt = new Date(
        now.getTime() + session.expert.holdWindowSeconds * 1000,
      ).toISOString();
      session.updatedAt = nowIso;
      session.channel = channelAfter;
      session.chat.push({
        id: `msg_${randomUUID().slice(0, 8)}`,
        sender: "system",
        senderName: "PulseDesk",
        text: "Your deposit is on hold. Cancel before joining to release it.",
        timestamp: nowIso,
      });

      this.emit({ type: "session", data: session });

      return {
        mode: "live_fiber",
        session,
        hold,
        channel: channelAfter,
        latencyMs: lockLatencyMs,
        auditEvents: events,
      };
    });
  }

  async cancelHold(
    sessionId: string,
    reason?: string,
  ): Promise<{
    mode: "live_fiber";
    session: SessionRecord;
    refundMs: number;
    refundedCkb: number;
    refundedUsd: number;
    shannonsLost: number;
    channel: ChannelSnapshot;
    receipt: SessionReceipt;
    auditEvents: FiberRpcAuditEvent[];
  }> {
    return this.withSessionLock(sessionId, async () => {
      const session = this.getSession(sessionId);
      if (session.state !== "HOLD_LOCKED" || !session.hold) {
        throw new HttpError(
          409,
          "INVALID_STATE",
          `Cannot cancel hold in state ${session.state}; session must be HOLD_LOCKED.`,
        );
      }

      const { paymentHash } = session.hold;
      const baselineShannons = this.holdBaselineShannons.get(sessionId);
      const events: FiberRpcAuditEvent[] = [];

      const t0 = performance.now();
      const cancelRes = await this.nodeB.cancelInvoice(paymentHash);
      events.push(
        this.recordAudit({
          sessionId,
          node: "nodeB",
          method: "cancel_invoice",
          summary: `Cancelled Hold Invoice (${session.hold.amountCkb} CKB) — failing HTLC back to Learner`,
          paymentHash,
          status: cancelRes.result.status,
          latencyMs: cancelRes.latencyMs,
          amountCkb: session.hold.amountCkb,
          rawParams: { payment_hash: paymentHash },
          rawResult: { status: cancelRes.result.status },
        }),
      );

      const finalState = await pollUntil(
        async () => {
          const [inv, pay] = await Promise.all([
            this.nodeB.getInvoice(paymentHash),
            this.nodeA.getPayment(paymentHash),
          ]);
          return { invStatus: inv.result.status, payStatus: pay.result.status };
        },
        (st) => st.invStatus === "Cancelled" && st.payStatus === "Failed",
        { timeoutMs: 15_000, intervalMs: 40, label: `cancel_invoice(${paymentHash}) -> Cancelled/Failed` },
      );

      const refundMs = round1(performance.now() - t0);

      // Destroy unrevealed preimage — never released
      this.holdPreimages.delete(sessionId);
      this.holdBaselineShannons.delete(sessionId);

      const channelAfter = await this.refreshChannel();
      const localAfterShannons = BigInt(channelAfter.localBalanceShannons);
      const shannonsLost =
        baselineShannons !== undefined && baselineShannons > localAfterShannons
          ? Number(baselineShannons - localAfterShannons)
          : 0;

      events.push(
        this.recordAudit({
          sessionId,
          node: "nodeA",
          method: "get_payment",
          summary: `Cancellation confirmed in ${refundMs} ms. Balance shortfall: ${shannonsLost} shannons.`,
          paymentHash,
          status: finalState.payStatus,
          latencyMs: refundMs,
          amountCkb: session.hold.amountCkb,
          rawResult: {
            nodeB_status: finalState.invStatus,
            nodeA_status: finalState.payStatus,
            shannons_lost: shannonsLost,
            local_balance_after_ckb: channelAfter.localBalanceCkb,
          },
        }),
      );

      const nowIso = new Date().toISOString();
      session.hold.nodeBStatus = "Cancelled";
      session.hold.nodeAStatus = "Failed";
      session.hold.cancelledAt = nowIso;
      session.hold.cancelLatencyMs = refundMs;
      session.hold.refundedCkb = session.hold.amountCkb;
      session.hold.refundedUsd = session.hold.amountUsd;
      session.hold.shannonsLost = shannonsLost;

      const economics = computeEconomicsComparison({
        sessionTotalUsd: 0,
        sessionTotalCkb: 0,
        sliceCount: 0,
        rateUsdPerSlice: session.rateUsdPerSlice,
        openingHoldSettled: false,
      });

      const receipt: SessionReceipt = {
        outcome: "CANCELLED_REFUNDED",
        durationSec: 0,
        openingHoldCkb: session.hold.amountCkb,
        openingHoldUsd: session.hold.amountUsd,
        streamingSlicesCount: 0,
        streamingCkb: 0,
        streamingUsd: 0,
        totalPaidCkb: 0,
        totalPaidUsd: 0,
        refundedCkb: session.hold.amountCkb,
        refundedUsd: session.hold.amountUsd,
        shannonsLost,
        expertInstantNetCkb: 0,
        expertInstantNetUsd: 0,
        avgSettlementMs: refundMs,
        holdActionLatencyMs: refundMs,
        fundingTxHash: channelAfter.fundingTxHash,
        pudgeExplorerUrl: channelAfter.pudgeExplorerUrl,
        economics,
        finalizedAt: nowIso,
      };

      session.state = "CANCELLED_REFUNDED";
      session.endedAt = nowIso;
      session.updatedAt = nowIso;
      session.channel = channelAfter;
      session.receipt = receipt;
      session.chat.push({
        id: `msg_${randomUUID().slice(0, 8)}`,
        sender: "system",
        senderName: "PulseDesk",
        text: shannonsLost ? "Cancellation confirmed. Check the balance difference."
          : `Deposit returned. ${reason?.trim() || "Cancelled before joining."}`,
        timestamp: nowIso,
      });

      this.emit({ type: "session", data: session });

      return {
        mode: "live_fiber",
        session,
        refundMs,
        refundedCkb: session.hold.amountCkb,
        refundedUsd: session.hold.amountUsd,
        shannonsLost,
        channel: channelAfter,
        receipt,
        auditEvents: events,
      };
    });
  }

  async joinStart(sessionId: string): Promise<{
    mode: "live_fiber";
    session: SessionRecord;
    settleMs: number;
    channel: ChannelSnapshot;
    auditEvents: FiberRpcAuditEvent[];
  }> {
    return this.withSessionLock(sessionId, async () => {
      const session = this.getSession(sessionId);
      if (session.state !== "HOLD_LOCKED" || !session.hold) {
        throw new HttpError(
          409,
          "INVALID_STATE",
          `Cannot start session in state ${session.state}; session must be HOLD_LOCKED.`,
        );
      }

      if (!session.holdExpiresAt || !(Date.parse(session.holdExpiresAt) > Date.now())) {
        throw new HttpError(409, "HOLD_EXPIRED", "The reservation expired. Cancel to release the hold.");
      }
      const preimageHex = this.holdPreimages.get(sessionId);
      if (!preimageHex) {
        throw new HttpError(
          500,
          "MISSING_PREIMAGE",
          "Hold preimage is missing from session gatekeeper.",
        );
      }

      const { paymentHash } = session.hold;
      const events: FiberRpcAuditEvent[] = [];

      const t0 = performance.now();
      const settleRes = await this.nodeB.settleInvoice(paymentHash, preimageHex);
      events.push(
        this.recordAudit({
          sessionId,
          node: "nodeB",
          method: "settle_invoice",
          summary: `Mutual join confirmed — released preimage & settled ${session.hold.amountCkb} CKB opening hold`,
          paymentHash,
          status: "Settling",
          latencyMs: settleRes.latencyMs,
          amountCkb: session.hold.amountCkb,
          rawParams: { payment_hash: paymentHash },
        }),
      );

      const finalState = await pollUntil(
        async () => {
          const [inv, pay] = await Promise.all([
            this.nodeB.getInvoice(paymentHash),
            this.nodeA.getPayment(paymentHash),
          ]);
          return { invStatus: inv.result.status, payStatus: pay.result.status };
        },
        (st) => st.invStatus === "Paid" && st.payStatus === "Success",
        { timeoutMs: 15_000, intervalMs: 40, label: `settle_invoice(${paymentHash}) -> Paid/Success` },
      );

      const settleMs = round1(performance.now() - t0);

      this.holdPreimages.delete(sessionId);
      this.holdBaselineShannons.delete(sessionId);

      const channelAfter = await this.refreshChannel();

      events.push(
        this.recordAudit({
          sessionId,
          node: "nodeA",
          method: "get_payment",
          summary: `Opening hold settled Paid/Success in ${settleMs}ms — live streaming meter active`,
          paymentHash,
          status: finalState.payStatus,
          latencyMs: settleMs,
          amountCkb: session.hold.amountCkb,
          rawResult: {
            nodeB_status: finalState.invStatus,
            nodeA_status: finalState.payStatus,
            nodeA_local_ckb: channelAfter.localBalanceCkb,
            nodeB_remote_ckb: channelAfter.remoteBalanceCkb,
          },
        }),
      );

      const nowIso = new Date().toISOString();
      session.hold.nodeBStatus = "Paid";
      session.hold.nodeAStatus = "Success";
      session.hold.settledAt = nowIso;
      session.hold.settleLatencyMs = settleMs;
      session.hold.preimageRevealed = preimageHex;

      session.state = "ACTIVE";
      session.startedAt = nowIso;
      session.updatedAt = nowIso;
      session.totalPaidCkb = session.hold.amountCkb;
      session.totalPaidUsd = session.hold.amountUsd;
      session.channel = channelAfter;
      session.presence = {
        learnerOnline: true,
        expertOnline: true,
        connectionHealthy: true,
        meteringPaused: false,
        lastHeartbeatAt: nowIso,
      };
      session.chat.push(
        {
          id: `msg_${randomUUID().slice(0, 8)}`,
          sender: "system",
          senderName: "PulseDesk",
          text: `${session.expert.name} joined! Opening block (${session.hold.amountCkb} CKB) confirmed in ${settleMs}ms. Live per-30s metering is now active.`,
          timestamp: nowIso,
        },
        {
          id: `msg_${randomUUID().slice(0, 8)}`,
          sender: "expert",
          senderName: session.expert.name,
          text: session.expert.firstQuestion,
          timestamp: nowIso,
        },
      );

      this.emit({ type: "session", data: session });

      return {
        mode: "live_fiber",
        session,
        settleMs,
        channel: channelAfter,
        auditEvents: events,
      };
    });
  }

  async tickSlice(sessionId: string, expectedIndex?: number): Promise<{
    mode: "live_fiber";
    session: SessionRecord;
    slice: SliceReceipt;
    channel: ChannelSnapshot;
    auditEvents: FiberRpcAuditEvent[];
  }> {
    return this.withSessionLock(sessionId, async () => {
      const session = this.getSession(sessionId);
      if (session.state !== "ACTIVE") {
        throw new HttpError(
          409,
          "INVALID_STATE",
          `Cannot tick slice in state ${session.state}; session must be ACTIVE.`,
        );
      }

      if (expectedIndex !== undefined && session.slices.length + 1 !== expectedIndex) {
        throw new HttpError(409, "STALE_INTERVAL", "That billing interval has changed.");
      }
      if (limitReached(session)) throw new HttpError(409, "SESSION_LIMIT", "Session limit reached.");
      // Auto-Disconnect Guard check
      if (session.presence.staleAfterMs) {
        const elapsed = Date.now() - Date.parse(session.presence.lastHeartbeatAt);
        if (elapsed > session.presence.staleAfterMs && !session.presence.meteringPaused) {
          session.presence.connectionHealthy = false;
          session.presence.meteringPaused = true;
          session.presence.pauseReason =
            "Heartbeat timeout detected — Auto-Disconnect Guard halted metering";
          session.updatedAt = new Date().toISOString();
          this.emit({ type: "session", data: session });
        }
      }

      if (session.presence.meteringPaused || !session.presence.connectionHealthy) {
        throw new HttpError(
          409,
          "METERING_PAUSED",
          session.presence.pauseReason ?? "Metering paused by Auto-Disconnect Guard.",
          { presence: session.presence },
        );
      }

      const sliceIndex = session.slices.length + 1;
      const amountShannons = ckbToShannons(session.rateCkbPerSlice);
      const channelBefore = await this.refreshChannel();
      if (BigInt(channelBefore.localBalanceShannons) < amountShannons) {
        throw new HttpError(
          402,
          "INSUFFICIENT_CHANNEL_BALANCE",
          `Channel budget exhausted (${channelBefore.localBalanceCkb} CKB left, need ${session.rateCkbPerSlice} CKB).`,
        );
      }

      const events: FiberRpcAuditEvent[] = [];
      const t0 = performance.now();

      // Regular auto-settling streaming invoice (nodeB generates random preimage internally)
      const invParams = {
        amount: shannonsToHex(amountShannons),
        currency: "Fibt" as const,
        description: `PulseDesk Slice #${sliceIndex} — ${session.id}`,
        expiry: "0xe10",
        hash_algorithm: "sha256" as const,
      };
      const invRes = await this.nodeB.newInvoice(invParams);
      const paymentHash = invRes.result.invoice.data.payment_hash;

      events.push(
        this.recordAudit({
          sessionId,
          node: "nodeB",
          method: "new_invoice",
          summary: `Issued streaming Slice #${sliceIndex} invoice (${session.rateCkbPerSlice} CKB)`,
          paymentHash,
          status: "Open",
          latencyMs: invRes.latencyMs,
          amountCkb: session.rateCkbPerSlice,
          rawParams: invParams,
          rawResult: {
            invoice_address: invRes.result.invoice_address,
            payment_hash: paymentHash,
          },
        }),
      );

      await this.nodeA.sendPayment(invRes.result.invoice_address);

      const finalPayment = await pollUntil(
        async () => (await this.nodeA.getPayment(paymentHash)).result,
        (p) => p.status === "Success" || p.status === "Failed",
        { timeoutMs: 15_000, intervalMs: 40, label: `slice #${sliceIndex} payment(${paymentHash})` },
      );

      if (finalPayment.status !== "Success") {
        throw new HttpError(
          500,
          "SLICE_PAYMENT_FAILED",
          `Streaming slice #${sliceIndex} failed: ${finalPayment.failed_error ?? "unknown error"}`,
        );
      }

      const latencyMs = round1(performance.now() - t0);
      const channelAfter = await this.refreshChannel();

      events.push(
        this.recordAudit({
          sessionId,
          node: "nodeA",
          method: "send_payment",
          summary: `Interval ${sliceIndex} settled for ${session.rateCkbPerSlice} CKB in ${latencyMs} ms.`,
          paymentHash,
          status: "Success",
          latencyMs,
          amountCkb: session.rateCkbPerSlice,
          rawResult: {
            status: finalPayment.status,
            nodeA_local_ckb: channelAfter.localBalanceCkb,
            nodeB_remote_ckb: channelAfter.remoteBalanceCkb,
          },
        }),
      );

      const nowIso = new Date().toISOString();
      const slice: SliceReceipt = {
        index: sliceIndex,
        sessionElapsedSec: sliceIndex * session.expert.sliceSeconds,
        sliceSeconds: session.expert.sliceSeconds,
        amountCkb: session.rateCkbPerSlice,
        amountShannons: amountShannons.toString(),
        amountUsd: session.rateUsdPerSlice,
        paymentHash,
        invoiceAddress: invRes.result.invoice_address,
        status: "Paid",
        latencyMs,
        settledAt: nowIso,
        nodeABalanceAfterCkb: channelAfter.localBalanceCkb,
        nodeBBalanceAfterCkb: channelAfter.remoteBalanceCkb,
        mode: "live_fiber",
      };

      recordInterval(session, slice);
      const slicesSumCkb = session.slices.reduce((acc, s) => acc + s.amountCkb, 0);
      session.totalPaidCkb = round4(session.openingHoldCkb + slicesSumCkb);
      session.totalPaidUsd = ckbToUsd(session.totalPaidCkb);
      session.updatedAt = nowIso;
      session.channel = channelAfter;

      this.emit({ type: "session", data: session });

      return {
        mode: "live_fiber",
        session,
        slice,
        channel: channelAfter,
        auditEvents: events,
      };
    });
  }

  postChat(
    sessionId: string,
    input: { sender?: "learner" | "expert"; text: string },
  ): { mode: "live_fiber"; message: ChatMessage; session: SessionRecord } {
    const session = this.getSession(sessionId);
    const text = input.text?.trim();
    if (!text) {
      throw new HttpError(400, "EMPTY_MESSAGE", "Chat message text cannot be empty.");
    }
    const sender = input.sender === "expert" ? "expert" : "learner";
    const nowIso = new Date().toISOString();
    const message: ChatMessage = {
      id: `msg_${randomUUID().slice(0, 8)}`,
      sender,
      senderName: sender === "expert" ? session.expert.name : session.learnerName,
      text: text.slice(0, 2000),
      timestamp: nowIso,
    };
    session.chat.push(message);
    session.updatedAt = nowIso;
    this.emit({ type: "session", data: session });
    return { mode: "live_fiber", message, session };
  }

  updateScratchpad(
    sessionId: string,
    input: { content: string },
  ): { mode: "live_fiber"; scratchpad: string; updatedAt: string; session: SessionRecord } {
    const session = this.getSession(sessionId);
    if (typeof input.content !== "string") {
      throw new HttpError(400, "INVALID_SCRATCHPAD", "Scratchpad content must be a string.");
    }
    const nowIso = new Date().toISOString();
    session.scratchpad = input.content.slice(0, 20_000);
    session.updatedAt = nowIso;
    this.emit({ type: "session", data: session });
    return {
      mode: "live_fiber",
      scratchpad: session.scratchpad,
      updatedAt: nowIso,
      session,
    };
  }

  setDemoSpeed(
    sessionId: string,
    demoSpeed: DemoSpeed,
  ): { mode: "live_fiber"; session: SessionRecord } {
    const session = this.getSession(sessionId);
    if (demoSpeed !== "real_30s" && demoSpeed !== "fast_5s") {
      throw new HttpError(400, "INVALID_SPEED", "demoSpeed must be 'real_30s' or 'fast_5s'.");
    }
    session.demoSpeed = demoSpeed;
    session.tickIntervalMs = demoSpeed === "fast_5s" ? 5_000 : 30_000;
    session.updatedAt = new Date().toISOString();
    this.emit({ type: "session", data: session });
    return { mode: "live_fiber", session };
  }

  heartbeat(
    sessionId: string,
    input: {
      role?: "learner" | "expert";
      disconnect?: boolean;
      reconnect?: boolean;
      reason?: string;
      staleAfterMs?: number;
    } = {},
  ): { mode: "live_fiber"; presence: SessionRecord["presence"]; session: SessionRecord } {
    const session = this.getSession(sessionId);
    const nowIso = new Date().toISOString();
    const role = input.role === "expert" ? "expert" : "learner";

    if (typeof input.staleAfterMs === "number" && input.staleAfterMs > 0) {
      session.presence.staleAfterMs = input.staleAfterMs;
    }

    if (input.disconnect === true) {
      session.presence.connectionHealthy = false;
      session.presence.meteringPaused = true;
      session.presence.pauseReason =
        input.reason?.trim() || "Connection drop detected — Auto-Disconnect Guard halted metering";
      if (role === "expert") {
        session.presence.expertOnline = false;
      } else {
        session.presence.learnerOnline = false;
      }
      session.chat.push({
        id: `msg_${randomUUID().slice(0, 8)}`,
        sender: "system",
        senderName: "PulseDesk Guard",
        text: `Auto-Disconnect Guard triggered: ${session.presence.pauseReason}. No slices will be billed until reconnected.`,
        timestamp: nowIso,
      });
      this.recordAudit({
        sessionId,
        node: "bridge",
        method: "heartbeat_disconnect_guard",
        summary: `Metering immediately halted (${session.presence.pauseReason})`,
        status: "Paused",
        latencyMs: 0.2,
      });
    } else {
      const wasPaused = session.presence.meteringPaused;
      session.presence.lastHeartbeatAt = nowIso;
      if (!limitReached(session) && (input.reconnect === true || input.disconnect === false)) {
        session.presence.connectionHealthy = true;
        session.presence.meteringPaused = false;
        session.presence.pauseReason = undefined;
        session.presence.learnerOnline = true;
        if (session.state === "ACTIVE") {
          session.presence.expertOnline = true;
        }
        if (wasPaused) {
          session.chat.push({
            id: `msg_${randomUUID().slice(0, 8)}`,
            sender: "system",
            senderName: "PulseDesk Guard",
            text: "Connection restored — live per-30s metering resumed cleanly.",
            timestamp: nowIso,
          });
          this.recordAudit({
            sessionId,
            node: "bridge",
            method: "heartbeat_reconnect",
            summary: "Connection restored — live metering resumed",
            status: "Resumed",
            latencyMs: 0.2,
          });
        }
      }
    }

    session.updatedAt = nowIso;
    this.emit({ type: "session", data: session });
    return { mode: "live_fiber", presence: session.presence, session };
  }

  async endSession(
    sessionId: string,
    input: { endedBy?: "learner" | "expert"; reason?: string } = {},
  ): Promise<{
    mode: "live_fiber";
    session: SessionRecord;
    receipt: SessionReceipt;
    portableReceipt?: PortableIncomeReceipt;
    channel: ChannelSnapshot;
  }> {
    return this.withSessionLock(sessionId, async () => {
      const session = this.getSession(sessionId);
      if (session.state === "SETTLED" && session.receipt) {
        const ch = await this.refreshChannel();
        const existingPortable = session.portableReceipt ?? session.receipt.portableReceipt;
        return {
          mode: "live_fiber",
          session,
          receipt: session.receipt,
          portableReceipt: existingPortable,
          channel: ch,
        };
      }
      if (session.state !== "ACTIVE") {
        throw new HttpError(
          409,
          "INVALID_STATE",
          `Cannot end session in state ${session.state}; session must be ACTIVE.`,
        );
      }

      const channel = await this.refreshChannel();
      const nowIso = new Date().toISOString();

      const streamingCkb = round4(session.slices.reduce((sum, s) => sum + s.amountCkb, 0));
      const streamingUsd = ckbToUsd(streamingCkb);
      const totalPaidCkb = round4(session.openingHoldCkb + streamingCkb);
      const totalPaidUsd = ckbToUsd(totalPaidCkb);

      const wallDurationSec = session.startedAt
        ? Math.max(1, Math.round((Date.now() - Date.parse(session.startedAt)) / 1000))
        : 0;
      const billedDurationSec = Math.max(
        wallDurationSec,
        session.slices.length * session.expert.sliceSeconds,
      );

      const allLatencies = [
        ...(session.hold?.settleLatencyMs ? [session.hold.settleLatencyMs] : []),
        ...session.slices.map((s) => s.latencyMs),
      ];
      const avgSettlementMs =
        allLatencies.length > 0
          ? round1(allLatencies.reduce((a, b) => a + b, 0) / allLatencies.length)
          : 0;

      const economics = computeEconomicsComparison({
        sessionTotalUsd: totalPaidUsd,
        sessionTotalCkb: totalPaidCkb,
        sliceCount: session.slices.length,
        rateUsdPerSlice: session.rateUsdPerSlice,
        openingHoldSettled: true,
      });

      const issuerKeyPair = await this.getIssuerKeyPair();
      const portableReceipt = await signPortableReceipt(
        {
          receiptVersion: PORTABLE_RECEIPT_VERSION,
          sessionId: session.id,
          expertId: session.expertId,
          expertName: session.expert.name,
          railMode: "live_fiber",
          settlementAsset: "CKB",
          fundingTxHash: channel.fundingTxHash,
          openingHoldPaymentHash: session.hold?.paymentHash ?? "",
          openingHoldPreimage: session.hold?.preimageRevealed ?? "",
          slicePaymentHashes: session.slices.map((s) => s.paymentHash),
          totalCkb: totalPaidCkb,
          totalUsd: totalPaidUsd,
          settledAt: nowIso,
        },
        issuerKeyPair,
      );

      const receipt: SessionReceipt = {
        outcome: "SETTLED",
        durationSec: billedDurationSec,
        openingHoldCkb: session.openingHoldCkb,
        openingHoldUsd: session.openingHoldUsd,
        streamingSlicesCount: session.slices.length,
        streamingCkb,
        streamingUsd,
        totalPaidCkb,
        totalPaidUsd,
        refundedCkb: 0,
        refundedUsd: 0,
        shannonsLost: 0,
        expertInstantNetCkb: totalPaidCkb,
        expertInstantNetUsd: totalPaidUsd,
        avgSettlementMs,
        holdActionLatencyMs: session.hold?.settleLatencyMs ?? 0,
        fundingTxHash: channel.fundingTxHash,
        pudgeExplorerUrl: channel.pudgeExplorerUrl,
        economics,
        finalizedAt: nowIso,
        portableReceipt,
      };

      session.state = "SETTLED";
      session.endedAt = nowIso;
      session.updatedAt = nowIso;
      session.totalPaidCkb = totalPaidCkb;
      session.totalPaidUsd = totalPaidUsd;
      session.channel = channel;
      session.receipt = receipt;
      session.portableReceipt = portableReceipt;
      session.presence.meteringPaused = true;
      session.presence.pauseReason = "Session ended cleanly";
      session.chat.push({
        id: `msg_${randomUUID().slice(0, 8)}`,
        sender: "system",
        senderName: "PulseDesk",
        text: `Session ended cleanly by ${input.endedBy === "expert" ? session.expert.name : session.learnerName}. Total settled: ${totalPaidCkb} CKB (${session.slices.length} streaming slices, avg ${avgSettlementMs}ms). Ed25519 portable income receipt signed.`,
        timestamp: nowIso,
      });

      this.recordAudit({
        sessionId,
        node: "bridge",
        method: "session_finalize",
        summary: `Session settled cleanly — ${totalPaidCkb} CKB (${session.slices.length} slices, $0 platform fee, Ed25519 receipt signed)`,
        status: "SETTLED",
        latencyMs: avgSettlementMs,
        amountCkb: totalPaidCkb,
        rawResult: {
          openingHoldCkb: session.openingHoldCkb,
          streamingSlicesCount: session.slices.length,
          totalPaidCkb,
          nodeA_local_ckb: channel.localBalanceCkb,
          nodeB_remote_ckb: channel.remoteBalanceCkb,
          portableReceiptSha256: portableReceipt.sha256PayloadHash,
          issuerPublicKeyHex: portableReceipt.issuerPublicKeyHex,
        },
      });

      this.emit({ type: "session", data: session });

      return {
        mode: "live_fiber",
        session,
        receipt,
        portableReceipt,
        channel,
      };
    });
  }
}
