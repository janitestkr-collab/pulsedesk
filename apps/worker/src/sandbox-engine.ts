import {
  CURATED_EXPERTS,
  DISPLAY_USD_PER_CKB,
  PORTABLE_RECEIPT_VERSION,
  PUDGE_RUN,
  VERIFIED_PUDGE_PROOF,
  attachAffordability,
  buildRusdProtocolSpec,
  ckbToShannons,
  ckbToUsd,
  computeEconomicsComparison,
  createInitialSandboxChannel,
  createProofNodeSnapshots,
  generateReceiptIssuerKeyPair,
  getExpertById,
  limitReached,
  recordInterval,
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

export class SandboxHttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly extra?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, extra?: Record<string, unknown>) {
    super(message);
    this.name = "SandboxHttpError";
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const MAX_AUDIT_LOG = 300;

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy.buffer);
  return `0x${bytesToHex(new Uint8Array(digest))}`;
}

function randomHex32(): { bytes: Uint8Array; hex: string } {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return { bytes, hex: `0x${bytesToHex(bytes)}` };
}

function makeSandboxInvoiceAddress(paymentHash: string, amountShannons: bigint): string {
  const shortHash = paymentHash.replace(/^0x/, "").slice(0, 32);
  return `fibt1sandbox${amountShannons.toString(16)}p${shortHash}`;
}

function shortId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
}

export class SandboxFiberEngine {
  private readonly sessions = new Map<string, SessionRecord>();
  private readonly holdPreimages = new Map<string, string>();
  private readonly auditLog: FiberRpcAuditEvent[] = [];

  private localShannons: bigint;
  private offeredTlcShannons: bigint;
  private remoteShannons: bigint;
  private receivedTlcShannons: bigint;
  private channelUpdatedAt: string;
  private readonly nodes = createProofNodeSnapshots();
  private issuerKeyPairPromise: Promise<ReceiptIssuerKeyPair> | null = null;

  constructor() {
    const initial = createInitialSandboxChannel();
    this.localShannons = BigInt(initial.localBalanceShannons);
    this.offeredTlcShannons = 0n;
    this.remoteShannons = BigInt(initial.remoteBalanceShannons);
    this.receivedTlcShannons = 0n;
    this.channelUpdatedAt = initial.updatedAt;
    this.seedInitialProofAudit();
  }

  private getIssuerKeyPair(): Promise<ReceiptIssuerKeyPair> {
    if (!this.issuerKeyPairPromise) {
      this.issuerKeyPairPromise = generateReceiptIssuerKeyPair();
    }
    return this.issuerKeyPairPromise;
  }

  verifyReceipt(
    input: unknown,
    options?: VerifyPortableReceiptOptions,
  ): Promise<ReceiptVerificationResult> {
    return verifyPortableReceipt(input, options);
  }

  getRusdProtocolSpec(): RusdProtocolSpecResponse {
    return buildRusdProtocolSpec({
      mode: "sandbox_verified_proof",
      expertNodePubkey: this.nodes.nodeB.pubkey,
      sampleHoldPaymentHash: VERIFIED_PUDGE_PROOF.holdSettleProof.paymentHash,
    });
  }

  private seedInitialProofAudit(): void {
    const proof = PUDGE_RUN;
    this.auditLog.push(
      {
        id: "aud_pudge_proof_settle",
        timestamp: proof.capturedAt,
        mode: "sandbox_verified_proof",
        node: "nodeB",
        method: "settle_invoice",
        summary: "Recorded Pudge opening payment",
        paymentHash: proof.settleHash,
        status: "Paid",
        latencyMs: proof.settleMs,
        amountCkb: proof.openingCkb,
        simulated: false,
        rawResult: {
          funding_tx_hash: proof.fundingTxHash,
        },
      },
      {
        id: "aud_pudge_proof_cancel",
        timestamp: proof.capturedAt,
        mode: "sandbox_verified_proof",
        node: "nodeB",
        method: "cancel_invoice",
        summary: "Recorded Pudge cancellation",
        paymentHash: proof.cancelHash,
        status: "Cancelled",
        latencyMs: proof.refundMs,
        amountCkb: proof.openingCkb,
        simulated: false,
        rawResult: {
          local_before_shannons: proof.balanceBefore,
          local_after_shannons: proof.balanceBefore,
          shannons_lost: 0,
        },
      },
    );
  }

  reset(): { mode: "sandbox_verified_proof"; channel: ChannelSnapshot } {
    const initial = createInitialSandboxChannel();
    this.sessions.clear();
    this.holdPreimages.clear();
    this.auditLog.length = 0;
    this.localShannons = BigInt(initial.localBalanceShannons);
    this.offeredTlcShannons = 0n;
    this.remoteShannons = BigInt(initial.remoteBalanceShannons);
    this.receivedTlcShannons = 0n;
    this.channelUpdatedAt = initial.updatedAt;
    this.seedInitialProofAudit();
    return { mode: "sandbox_verified_proof", channel: this.getChannelSnapshot() };
  }

  getChannelSnapshot(): ChannelSnapshot {
    if (!this.channelUpdatedAt || this.channelUpdatedAt.startsWith("1970-")) {
      const nowMs = Date.now();
      this.channelUpdatedAt =
        nowMs > 0
          ? new Date(nowMs).toISOString()
          : new Date(VERIFIED_PUDGE_PROOF.capturedAt).toISOString();
    }
    const localCkb = shannonsToCkb(this.localShannons);
    const offeredCkb = shannonsToCkb(this.offeredTlcShannons);
    const remoteCkb = shannonsToCkb(this.remoteShannons);
    const receivedCkb = shannonsToCkb(this.receivedTlcShannons);

    return {
      channelId: VERIFIED_PUDGE_PROOF.channel.channelId,
      channelOutpoint: VERIFIED_PUDGE_PROOF.channel.channelOutpoint,
      fundingTxHash: VERIFIED_PUDGE_PROOF.channel.fundingTxHash,
      pudgeExplorerUrl: VERIFIED_PUDGE_PROOF.channel.pudgeExplorerUrl,
      state: "ChannelReady",
      localBalanceShannons: this.localShannons.toString(),
      localBalanceCkb: localCkb,
      localBalanceUsd: ckbToUsd(localCkb),
      offeredTlcBalanceShannons: this.offeredTlcShannons.toString(),
      offeredTlcBalanceCkb: offeredCkb,
      remoteBalanceShannons: this.remoteShannons.toString(),
      remoteBalanceCkb: remoteCkb,
      remoteBalanceUsd: ckbToUsd(remoteCkb),
      receivedTlcBalanceShannons: this.receivedTlcShannons.toString(),
      receivedTlcBalanceCkb: receivedCkb,
      totalCapacityCkb: round4(localCkb + offeredCkb + remoteCkb + receivedCkb),
      updatedAt: this.channelUpdatedAt,
    };
  }

  private recordAudit(
    input: Omit<FiberRpcAuditEvent, "id" | "timestamp" | "mode" | "simulated">,
  ): FiberRpcAuditEvent {
    const event: FiberRpcAuditEvent = {
      id: shortId("aud"),
      timestamp: new Date().toISOString(),
      mode: "sandbox_verified_proof",
      simulated: true,
      ...input,
    };
    this.auditLog.push(event);
    if (this.auditLog.length > MAX_AUDIT_LOG) {
      this.auditLog.splice(0, this.auditLog.length - MAX_AUDIT_LOG);
    }
    return event;
  }

  getStatus(): StatusResponse {
    const activeSessionsCount = [...this.sessions.values()].filter(
      (s) => s.state === "HOLD_LOCKED" || s.state === "ACTIVE",
    ).length;

    return {
      ok: true,
      mode: "sandbox_verified_proof",
      modeLabel: "Interactive Sandbox · Verified Pudge Proof",
      simulated: true,
      network: "CKB Pudge Testnet",
      currency: "Fibt",
      displayUsdPerCkb: DISPLAY_USD_PER_CKB,
      bridgeUrl: "http://127.0.0.1:3001",
      nodeA: this.nodes.nodeA,
      nodeB: this.nodes.nodeB,
      channel: this.getChannelSnapshot(),
      verifiedProof: VERIFIED_PUDGE_PROOF,
      activeSessionsCount,
      auditLogCount: this.auditLog.length,
      timestamp: new Date().toISOString(),
    };
  }

  getExperts(): {
    mode: "sandbox_verified_proof";
    channel: ChannelSnapshot;
    experts: ExpertWithAffordability[];
  } {
    const channel = this.getChannelSnapshot();
    return {
      mode: "sandbox_verified_proof",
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
      throw new SandboxHttpError(404, "SESSION_NOT_FOUND", `Session ${sessionId} not found.`);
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

  createSession(input: CreateSessionInput): SessionRecord {
    if (this.sessions.size >= 12) {
      const old = [...this.sessions.values()].find(s => s.state !== "ACTIVE" && s.state !== "HOLD_LOCKED");
      if (!old) throw new SandboxHttpError(409, "TOO_MANY_SESSIONS", "Finish an open session first.");
      this.sessions.delete(old.id);
    }
    const expert = getExpertById(input.expertId);
    if (!expert) {
      throw new SandboxHttpError(400, "INVALID_EXPERT", `Unknown expertId: ${input.expertId}`);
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

    const channel = this.getChannelSnapshot();
    if (channel.localBalanceCkb < openingHoldCkb) {
      throw new SandboxHttpError(
        402,
        "INSUFFICIENT_CHANNEL_BALANCE",
        `Need at least ${openingHoldCkb} CKB spendable in channel (current: ${channel.localBalanceCkb} CKB).`,
      );
    }

    const nowIso = new Date().toISOString();
    const id = "sess_" + crypto.randomUUID();
    const learnerName = input.learnerName?.trim() || "You (Learner)";

    const session: SessionRecord = {
      id,
      mode: "sandbox_verified_proof",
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
      createdAt: nowIso,
      updatedAt: nowIso,
      slices: [],
      totalPaidCkb: 0,
      totalPaidUsd: 0,
      chat: [
        {
          id: shortId("msg"),
          sender: "system",
          senderName: "PulseDesk",
          text: `Review the opening fee for ${expert.name} before reserving a spot.`,
          timestamp: nowIso,
        },
      ],
      scratchpad: expert.samplePrompt,
      presence: {
        learnerOnline: true,
        expertOnline: false,
        connectionHealthy: true,
        meteringPaused: false,
        lastHeartbeatAt: nowIso,
      },
      channel,
    };

    this.sessions.set(id, session);
    return session;
  }

  async lockHold(sessionId: string, maxSlices?: number): Promise<{
    mode: "sandbox_verified_proof";
    session: SessionRecord;
    hold: HoldInvoiceRecord;
    channel: ChannelSnapshot;
    latencyMs: number;
    auditEvents: FiberRpcAuditEvent[];
  }> {
    const session = this.getSession(sessionId);
    if (session.state !== "IDLE") {
      throw new SandboxHttpError(
        409,
        "INVALID_STATE",
        `Cannot lock hold in state ${session.state}; session must be IDLE.`,
      );
    }

    const amountShannons = ckbToShannons(session.openingHoldCkb);
    if (this.localShannons < amountShannons) {
      throw new SandboxHttpError(
        402,
        "INSUFFICIENT_CHANNEL_BALANCE",
        `Insufficient channel balance for ${session.openingHoldCkb} CKB hold.`,
      );
    }

    // Real Web Crypto SHA-256 preimage/hash pair (preimage held privately until mutual join)
    const { bytes: preimageBytes, hex: preimageHex } = randomHex32();
    const paymentHash = await sha256Hex(preimageBytes);
    const invoiceAddress = makeSandboxInvoiceAddress(paymentHash, amountShannons);

    if (this.localShannons < amountShannons) {
      throw new SandboxHttpError(402, "INSUFFICIENT_CHANNEL_BALANCE", "The available balance changed.");
    }
    this.holdPreimages.set(sessionId, preimageHex);
    this.localShannons -= amountShannons;
    this.offeredTlcShannons += amountShannons;
    const now = new Date();
    const nowIso = now.toISOString();
    this.channelUpdatedAt = nowIso;

    const lockLatencyMs = PUDGE_RUN.joinLockMs;
    const channelAfter = this.getChannelSnapshot();
    const events: FiberRpcAuditEvent[] = [
      this.recordAudit({
        sessionId,
        node: "nodeB",
        method: "new_invoice",
        summary: `[Sandbox] Created Hold Invoice (${session.openingHoldCkb} CKB, sha256 payment_hash only)`,
        paymentHash,
        status: "Open",
        latencyMs: 11.2,
        amountCkb: session.openingHoldCkb,
        rawParams: {
          amount: shannonsToHex(amountShannons),
          currency: "Fibt",
          payment_hash: paymentHash,
          hash_algorithm: "sha256",
        },
        rawResult: { invoice_address: invoiceAddress, payment_hash: paymentHash },
      }),
      this.recordAudit({
        sessionId,
        node: "nodeA",
        method: "send_payment",
        summary: `[Sandbox] Locked ${session.openingHoldCkb} CKB Hold HTLC (nodeB=Received, nodeA=Inflight)`,
        paymentHash,
        status: "Received",
        latencyMs: lockLatencyMs,
        amountCkb: session.openingHoldCkb,
        rawResult: {
          nodeB_status: "Received",
          nodeA_status: "Inflight",
          offered_tlc_ckb: channelAfter.offeredTlcBalanceCkb,
        },
      }),
    ];

    const hold: HoldInvoiceRecord = {
      paymentHash,
      invoiceAddress,
      amountCkb: session.openingHoldCkb,
      amountShannons: amountShannons.toString(),
      amountUsd: session.openingHoldUsd,
      currency: "Fibt",
      hashAlgorithm: "sha256",
      nodeBStatus: "Received",
      nodeAStatus: "Inflight",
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
      id: shortId("msg"),
      sender: "system",
      senderName: "PulseDesk",
      text: "Your deposit is on hold. Cancel before joining to release it.",
      timestamp: nowIso,
    });

    return {
      mode: "sandbox_verified_proof",
      session,
      hold,
      channel: channelAfter,
      latencyMs: lockLatencyMs,
      auditEvents: events,
    };
  }

  cancelHold(
    sessionId: string,
    reason?: string,
  ): {
    mode: "sandbox_verified_proof";
    session: SessionRecord;
    refundMs: number;
    refundedCkb: number;
    refundedUsd: number;
    shannonsLost: number;
    channel: ChannelSnapshot;
    receipt: SessionReceipt;
    auditEvents: FiberRpcAuditEvent[];
  } {
    const session = this.getSession(sessionId);
    if (session.state !== "HOLD_LOCKED" || !session.hold) {
      throw new SandboxHttpError(
        409,
        "INVALID_STATE",
        `Cannot cancel hold in state ${session.state}; session must be HOLD_LOCKED.`,
      );
    }

    const amountShannons = BigInt(session.hold.amountShannons);
    this.offeredTlcShannons =
      this.offeredTlcShannons >= amountShannons ? this.offeredTlcShannons - amountShannons : 0n;
    this.localShannons += amountShannons;
    this.holdPreimages.delete(sessionId);

    const nowIso = new Date().toISOString();
    this.channelUpdatedAt = nowIso;
    const channelAfter = this.getChannelSnapshot();
    const refundMs = PUDGE_RUN.refundMs;

    const events: FiberRpcAuditEvent[] = [
      this.recordAudit({
        sessionId,
        node: "nodeB",
        method: "cancel_invoice",
        summary: `[Sandbox] Released ${session.hold.amountCkb} CKB on cancellation.`,
        paymentHash: session.hold.paymentHash,
        status: "Cancelled",
        latencyMs: refundMs,
        amountCkb: session.hold.amountCkb,
        rawParams: { payment_hash: session.hold.paymentHash },
        rawResult: {
          nodeB_status: "Cancelled",
          nodeA_status: "Failed",
          shannons_lost: 0,
          local_balance_after_ckb: channelAfter.localBalanceCkb,
        },
      }),
    ];

    session.hold.nodeBStatus = "Cancelled";
    session.hold.nodeAStatus = "Failed";
    session.hold.cancelledAt = nowIso;
    session.hold.cancelLatencyMs = refundMs;
    session.hold.refundedCkb = session.hold.amountCkb;
    session.hold.refundedUsd = session.hold.amountUsd;
    session.hold.shannonsLost = 0;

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
      shannonsLost: 0,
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
      id: shortId("msg"),
      sender: "system",
      senderName: "PulseDesk",
      text: `Deposit returned. ${reason?.trim() || "Cancelled before joining."}`,
      timestamp: nowIso,
    });

    return {
      mode: "sandbox_verified_proof",
      session,
      refundMs,
      refundedCkb: session.hold.amountCkb,
      refundedUsd: session.hold.amountUsd,
      shannonsLost: 0,
      channel: channelAfter,
      receipt,
      auditEvents: events,
    };
  }

  joinStart(sessionId: string): {
    mode: "sandbox_verified_proof";
    session: SessionRecord;
    settleMs: number;
    channel: ChannelSnapshot;
    auditEvents: FiberRpcAuditEvent[];
  } {
    const session = this.getSession(sessionId);
    if (session.state !== "HOLD_LOCKED" || !session.hold) {
      throw new SandboxHttpError(
        409,
        "INVALID_STATE",
        `Cannot start session in state ${session.state}; session must be HOLD_LOCKED.`,
      );
    }

    if (!session.holdExpiresAt || !(Date.parse(session.holdExpiresAt) > Date.now())) {
      throw new SandboxHttpError(409, "HOLD_EXPIRED", "The reservation expired. Cancel to release the hold.");
    }
    const preimageHex = this.holdPreimages.get(sessionId);
    if (!preimageHex) {
      throw new SandboxHttpError(500, "MISSING_PREIMAGE", "Hold preimage missing from gatekeeper.");
    }

    const amountShannons = BigInt(session.hold.amountShannons);
    this.offeredTlcShannons =
      this.offeredTlcShannons >= amountShannons ? this.offeredTlcShannons - amountShannons : 0n;
    this.remoteShannons += amountShannons;
    this.holdPreimages.delete(sessionId);

    const nowIso = new Date().toISOString();
    this.channelUpdatedAt = nowIso;
    const channelAfter = this.getChannelSnapshot();
    const settleMs = PUDGE_RUN.settleMs;

    const events: FiberRpcAuditEvent[] = [
      this.recordAudit({
        sessionId,
        node: "nodeB",
        method: "settle_invoice",
        summary: `[Sandbox] Mutual join confirmed — revealed preimage & settled ${session.hold.amountCkb} CKB opening hold (${settleMs}ms benchmark)`,
        paymentHash: session.hold.paymentHash,
        status: "Paid",
        latencyMs: settleMs,
        amountCkb: session.hold.amountCkb,
        rawParams: {
          payment_hash: session.hold.paymentHash,
          payment_preimage: preimageHex,
        },
        rawResult: {
          nodeB_status: "Paid",
          nodeA_status: "Success",
          nodeA_local_ckb: channelAfter.localBalanceCkb,
          nodeB_remote_ckb: channelAfter.remoteBalanceCkb,
        },
      }),
    ];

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
        id: shortId("msg"),
        sender: "system",
        senderName: "PulseDesk",
        text: `${session.expert.name} joined! Opening block (${session.hold.amountCkb} CKB) settled. Live per-30s metering is now active.`,
        timestamp: nowIso,
      },
      {
        id: shortId("msg"),
        sender: "expert",
        senderName: session.expert.name,
        text: session.expert.firstQuestion,
        timestamp: nowIso,
      },
    );

    return {
      mode: "sandbox_verified_proof",
      session,
      settleMs,
      channel: channelAfter,
      auditEvents: events,
    };
  }

  async tickSlice(sessionId: string): Promise<{
    mode: "sandbox_verified_proof";
    session: SessionRecord;
    slice: SliceReceipt;
    channel: ChannelSnapshot;
    auditEvents: FiberRpcAuditEvent[];
  }> {
    const session = this.getSession(sessionId);
    if (session.state !== "ACTIVE") {
      throw new SandboxHttpError(
        409,
        "INVALID_STATE",
        `Cannot tick slice in state ${session.state}; session must be ACTIVE.`,
      );
    }

    if (limitReached(session)) throw new SandboxHttpError(409, "SESSION_LIMIT", "Session limit reached.");
    if (session.presence.staleAfterMs) {
      const elapsed = Date.now() - Date.parse(session.presence.lastHeartbeatAt);
      if (elapsed > session.presence.staleAfterMs && !session.presence.meteringPaused) {
        session.presence.connectionHealthy = false;
        session.presence.meteringPaused = true;
        session.presence.pauseReason =
          "Heartbeat timeout detected — Auto-Disconnect Guard halted metering";
        session.updatedAt = new Date().toISOString();
      }
    }

    if (session.presence.meteringPaused || !session.presence.connectionHealthy) {
      throw new SandboxHttpError(
        409,
        "METERING_PAUSED",
        session.presence.pauseReason ?? "Metering paused by Auto-Disconnect Guard.",
        { presence: session.presence },
      );
    }

    const amountShannons = ckbToShannons(session.rateCkbPerSlice);
    if (this.localShannons < amountShannons) {
      throw new SandboxHttpError(
        402,
        "INSUFFICIENT_CHANNEL_BALANCE",
        `Channel budget exhausted (${shannonsToCkb(this.localShannons)} CKB left, need ${session.rateCkbPerSlice} CKB).`,
      );
    }

    const sliceIndex = session.slices.length + 1;
    const { bytes } = randomHex32();
    const paymentHash = await sha256Hex(bytes);
    const invoiceAddress = makeSandboxInvoiceAddress(paymentHash, amountShannons);

    if (this.localShannons < amountShannons || session.presence.meteringPaused) {
      throw new SandboxHttpError(409, "METERING_PAUSED", "The available balance or connection changed.");
    }
    this.localShannons -= amountShannons;
    this.remoteShannons += amountShannons;
    const nowIso = new Date().toISOString();
    this.channelUpdatedAt = nowIso;
    const channelAfter = this.getChannelSnapshot();
    const latencyMs = PUDGE_RUN.slicesMs[(sliceIndex - 1) % PUDGE_RUN.slicesMs.length];

    const events: FiberRpcAuditEvent[] = [
      this.recordAudit({
        sessionId,
        node: "nodeB",
        method: "new_invoice",
        summary: `[Sandbox] Issued streaming Slice #${sliceIndex} invoice (${session.rateCkbPerSlice} CKB)`,
        paymentHash,
        status: "Open",
        latencyMs: 9.4,
        amountCkb: session.rateCkbPerSlice,
        rawParams: {
          amount: shannonsToHex(amountShannons),
          currency: "Fibt",
          hash_algorithm: "sha256",
        },
        rawResult: { invoice_address: invoiceAddress, payment_hash: paymentHash },
      }),
      this.recordAudit({
        sessionId,
        node: "nodeA",
        method: "send_payment",
        summary: `[Sandbox] Simulated interval ${sliceIndex} for ${session.rateCkbPerSlice} CKB.`,
        paymentHash,
        status: "Success",
        latencyMs,
        amountCkb: session.rateCkbPerSlice,
        rawResult: {
          status: "Success",
          nodeA_local_ckb: channelAfter.localBalanceCkb,
          nodeB_remote_ckb: channelAfter.remoteBalanceCkb,
        },
      }),
    ];

    const slice: SliceReceipt = {
      index: sliceIndex,
      sessionElapsedSec: sliceIndex * session.expert.sliceSeconds,
      sliceSeconds: session.expert.sliceSeconds,
      amountCkb: session.rateCkbPerSlice,
      amountShannons: amountShannons.toString(),
      amountUsd: session.rateUsdPerSlice,
      paymentHash,
      invoiceAddress,
      status: "Paid",
      latencyMs,
      settledAt: nowIso,
      nodeABalanceAfterCkb: channelAfter.localBalanceCkb,
      nodeBBalanceAfterCkb: channelAfter.remoteBalanceCkb,
      mode: "sandbox_verified_proof",
    };

    recordInterval(session, slice);
    const slicesSumCkb = session.slices.reduce((acc, s) => acc + s.amountCkb, 0);
    session.totalPaidCkb = round4(session.openingHoldCkb + slicesSumCkb);
    session.totalPaidUsd = ckbToUsd(session.totalPaidCkb);
    session.updatedAt = nowIso;
    session.channel = channelAfter;

    return {
      mode: "sandbox_verified_proof",
      session,
      slice,
      channel: channelAfter,
      auditEvents: events,
    };
  }

  postChat(
    sessionId: string,
    input: { sender?: "learner" | "expert"; text: string },
  ): { mode: "sandbox_verified_proof"; message: ChatMessage; session: SessionRecord } {
    const session = this.getSession(sessionId);
    const text = input.text?.trim();
    if (!text) {
      throw new SandboxHttpError(400, "EMPTY_MESSAGE", "Chat message text cannot be empty.");
    }
    const sender = input.sender === "expert" ? "expert" : "learner";
    const nowIso = new Date().toISOString();
    const message: ChatMessage = {
      id: shortId("msg"),
      sender,
      senderName: sender === "expert" ? session.expert.name : session.learnerName,
      text: text.slice(0, 2000),
      timestamp: nowIso,
    };
    session.chat.push(message);
    if (session.chat.length > 80) session.chat.splice(0, session.chat.length - 80);
    session.updatedAt = nowIso;
    return { mode: "sandbox_verified_proof", message, session };
  }

  updateScratchpad(
    sessionId: string,
    input: { content: string },
  ): { mode: "sandbox_verified_proof"; scratchpad: string; updatedAt: string; session: SessionRecord } {
    const session = this.getSession(sessionId);
    if (typeof input.content !== "string") {
      throw new SandboxHttpError(400, "INVALID_SCRATCHPAD", "Scratchpad content must be a string.");
    }
    const nowIso = new Date().toISOString();
    session.scratchpad = input.content.slice(0, 20_000);
    session.updatedAt = nowIso;
    return {
      mode: "sandbox_verified_proof",
      scratchpad: session.scratchpad,
      updatedAt: nowIso,
      session,
    };
  }

  setDemoSpeed(
    sessionId: string,
    demoSpeed: DemoSpeed,
  ): { mode: "sandbox_verified_proof"; session: SessionRecord } {
    const session = this.getSession(sessionId);
    if (demoSpeed !== "real_30s" && demoSpeed !== "fast_5s") {
      throw new SandboxHttpError(400, "INVALID_SPEED", "demoSpeed must be 'real_30s' or 'fast_5s'.");
    }
    session.demoSpeed = demoSpeed;
    session.tickIntervalMs = demoSpeed === "fast_5s" ? 5_000 : 30_000;
    session.updatedAt = new Date().toISOString();
    return { mode: "sandbox_verified_proof", session };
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
  ): { mode: "sandbox_verified_proof"; presence: SessionRecord["presence"]; session: SessionRecord } {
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
        id: shortId("msg"),
        sender: "system",
        senderName: "PulseDesk Guard",
        text: `Auto-Disconnect Guard triggered: ${session.presence.pauseReason}. Billing paused immediately.`,
        timestamp: nowIso,
      });
      this.recordAudit({
        sessionId,
        node: "bridge",
        method: "heartbeat_disconnect_guard",
        summary: `[Sandbox] Metering halted immediately (${session.presence.pauseReason})`,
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
            id: shortId("msg"),
            sender: "system",
            senderName: "PulseDesk Guard",
            text: "Connection restored — live per-30s metering resumed.",
            timestamp: nowIso,
          });
          this.recordAudit({
            sessionId,
            node: "bridge",
            method: "heartbeat_reconnect",
            summary: "[Sandbox] Connection restored — metering resumed",
            status: "Resumed",
            latencyMs: 0.2,
          });
        }
      }
    }

    session.updatedAt = nowIso;
    return { mode: "sandbox_verified_proof", presence: session.presence, session };
  }

  async endSession(
    sessionId: string,
    input: { endedBy?: "learner" | "expert"; reason?: string } = {},
  ): Promise<{
    mode: "sandbox_verified_proof";
    session: SessionRecord;
    receipt: SessionReceipt;
    portableReceipt?: PortableIncomeReceipt;
    channel: ChannelSnapshot;
  }> {
    const session = this.getSession(sessionId);
    if (session.state === "SETTLED" && session.receipt) {
      const existingPortable = session.portableReceipt ?? session.receipt.portableReceipt;
      return {
        mode: "sandbox_verified_proof",
        session,
        receipt: session.receipt,
        portableReceipt: existingPortable,
        channel: this.getChannelSnapshot(),
      };
    }
    if (session.state !== "ACTIVE") {
      throw new SandboxHttpError(
        409,
        "INVALID_STATE",
        `Cannot end session in state ${session.state}; session must be ACTIVE.`,
      );
    }

    const channel = this.getChannelSnapshot();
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

    const latencies = [
      ...(session.hold?.settleLatencyMs ? [session.hold.settleLatencyMs] : []),
      ...session.slices.map((s) => s.latencyMs),
    ];
    const avgSettlementMs =
      latencies.length > 0
        ? round1(latencies.reduce((a, b) => a + b, 0) / latencies.length)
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
        railMode: "sandbox_verified_proof",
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
      id: shortId("msg"),
      sender: "system",
      senderName: "PulseDesk",
      text: `Session ended cleanly by ${input.endedBy === "expert" ? session.expert.name : session.learnerName}. Total settled: ${totalPaidCkb} CKB (${session.slices.length} slices). Ed25519 portable income receipt signed.`,
      timestamp: nowIso,
    });

    this.recordAudit({
      sessionId,
      node: "bridge",
      method: "session_finalize",
      summary: `[Sandbox] Session settled cleanly — ${totalPaidCkb} CKB (${session.slices.length} slices, $0 platform fee, Ed25519 receipt signed)`,
      status: "SETTLED",
      latencyMs: avgSettlementMs,
      amountCkb: totalPaidCkb,
      rawResult: {
        portableReceiptSha256: portableReceipt.sha256PayloadHash,
        issuerPublicKeyHex: portableReceipt.issuerPublicKeyHex,
      },
    });

    return {
      mode: "sandbox_verified_proof",
      session,
      receipt,
      portableReceipt,
      channel,
    };
  }
}
