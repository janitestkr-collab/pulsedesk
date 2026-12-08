export type RuntimeMode = "live_fiber" | "sandbox_verified_proof";

export type SessionState =
  | "IDLE"
  | "HOLD_LOCKED"
  | "ACTIVE"
  | "CANCELLED_REFUNDED"
  | "SETTLED";

export type DemoSpeed = "real_30s" | "fast_5s";

export interface ExpertProfile {
  id: string;
  name: string;
  handle: string;
  role: string;
  headline: string;
  location: string;
  timezone: string;
  languages: string[];
  tags: string[];
  bio: string;
  rating: number;
  sessionsCompleted: number;
  avgResponseSec: number;
  avatarInitials: string;
  accentColor: string;
  online: boolean;
  sliceSeconds: number;
  rateCkbPerSlice: number;
  rateUsdPerSlice: number;
  hourlyUsdEquivalent: number;
  openingHoldCkb: number;
  openingHoldUsd: number;
  holdWindowSeconds: number;
  samplePrompt: string;
}

export interface ExpertWithAffordability extends ExpertProfile {
  affordable: boolean;
  maxAffordableSlices: number;
  maxAffordableMinutes: number;
}

export interface HoldInvoiceRecord {
  paymentHash: string;
  invoiceAddress: string;
  amountCkb: number;
  amountShannons: string;
  amountUsd: number;
  currency: "Fibt";
  hashAlgorithm: "sha256";
  nodeBStatus: "Open" | "Received" | "Paid" | "Cancelled" | "Expired";
  nodeAStatus: "Created" | "Inflight" | "Success" | "Failed";
  lockedAt: string;
  lockLatencyMs: number;
  settledAt?: string;
  settleLatencyMs?: number;
  cancelledAt?: string;
  cancelLatencyMs?: number;
  /** Strictly undefined while HOLD_LOCKED; only revealed after mutual join settle_invoice. */
  preimageRevealed?: string;
  refundedCkb?: number;
  refundedUsd?: number;
  shannonsLost?: number;
}

export interface SliceReceipt {
  index: number;
  sessionElapsedSec: number;
  sliceSeconds: number;
  amountCkb: number;
  amountShannons: string;
  amountUsd: number;
  paymentHash: string;
  invoiceAddress: string;
  status: "Paid";
  latencyMs: number;
  settledAt: string;
  nodeABalanceAfterCkb: number;
  nodeBBalanceAfterCkb: number;
  mode: RuntimeMode;
}

export interface ChatMessage {
  id: string;
  sender: "learner" | "expert" | "system";
  senderName: string;
  text: string;
  timestamp: string;
}

export interface PresenceState {
  learnerOnline: boolean;
  expertOnline: boolean;
  connectionHealthy: boolean;
  meteringPaused: boolean;
  pauseReason?: string;
  lastHeartbeatAt: string;
  staleAfterMs?: number;
}

export interface EconomicsComparison {
  sessionTotalUsd: number;
  sessionTotalCkb: number;
  sliceCount: number;
  rateUsdPerSlice: number;
  pulsedesk: {
    platformFeePct: number;
    platformFeeUsd: number;
    custodyUsd: number;
    expertNetUsd: number;
    payoutDelayLabel: string;
    noShowRefundLabel: string;
  };
  traditionalPlatform: {
    benchmarkName: string;
    platformFeePct: number;
    feeRangeLabel: string;
    platformFeeUsd: number;
    expertNetUsd: number;
    expertSavingsOnPulseDeskUsd: number;
    payoutDelayLabel: string;
    noShowRefundLabel: string;
  };
  stripeMicroBilling: {
    fixedFeeUsd: number;
    percentFeePct: number;
    perSliceFeeUsd: number;
    perSliceEffectiveFeePct: number;
    totalFeesIfBilledPerSliceUsd: number;
    totalEffectiveFeePct: number;
    economicallyImpossible: boolean;
    explanation: string;
  };
}

export interface SessionReceipt {
  outcome: "CANCELLED_REFUNDED" | "SETTLED";
  durationSec: number;
  openingHoldCkb: number;
  openingHoldUsd: number;
  streamingSlicesCount: number;
  streamingCkb: number;
  streamingUsd: number;
  totalPaidCkb: number;
  totalPaidUsd: number;
  refundedCkb: number;
  refundedUsd: number;
  shannonsLost: number;
  expertInstantNetCkb: number;
  expertInstantNetUsd: number;
  avgSettlementMs: number;
  holdActionLatencyMs: number;
  fundingTxHash: string;
  pudgeExplorerUrl: string;
  economics: EconomicsComparison;
  finalizedAt: string;
}

export interface NodeSnapshot {
  label: "nodeA" | "nodeB";
  role: "learner" | "expert";
  rpcUrl: string;
  version: string;
  commitHash: string;
  pubkey: string;
  cktAddress: string;
  chainHash: string;
  connectedPeers: number;
}

export interface ChannelSnapshot {
  channelId: string;
  channelOutpoint: string;
  fundingTxHash: string;
  pudgeExplorerUrl: string;
  state: string;
  localBalanceShannons: string;
  localBalanceCkb: number;
  localBalanceUsd: number;
  offeredTlcBalanceShannons: string;
  offeredTlcBalanceCkb: number;
  remoteBalanceShannons: string;
  remoteBalanceCkb: number;
  remoteBalanceUsd: number;
  receivedTlcBalanceShannons: string;
  receivedTlcBalanceCkb: number;
  totalCapacityCkb: number;
  updatedAt: string;
}

export interface FiberRpcAuditEvent {
  id: string;
  timestamp: string;
  mode: RuntimeMode;
  sessionId?: string;
  node: "nodeA" | "nodeB" | "bridge";
  method: string;
  summary: string;
  paymentHash?: string;
  status: string;
  latencyMs: number;
  amountCkb?: number;
  rawParams?: unknown;
  rawResult?: unknown;
  simulated: boolean;
}

export interface SessionRecord {
  id: string;
  mode: RuntimeMode;
  state: SessionState;
  expertId: string;
  expert: ExpertProfile;
  learnerName: string;
  demoSpeed: DemoSpeed;
  tickIntervalMs: number;
  openingHoldCkb: number;
  openingHoldUsd: number;
  rateCkbPerSlice: number;
  rateUsdPerSlice: number;
  createdAt: string;
  updatedAt: string;
  holdExpiresAt?: string;
  startedAt?: string;
  endedAt?: string;
  hold?: HoldInvoiceRecord;
  slices: SliceReceipt[];
  totalPaidCkb: number;
  totalPaidUsd: number;
  chat: ChatMessage[];
  scratchpad: string;
  presence: PresenceState;
  receipt?: SessionReceipt;
  channel: ChannelSnapshot;
}

export interface VerifiedPudgeProof {
  capturedAt: string;
  network: "CKB Pudge Testnet";
  chainHash: string;
  fnnVersion: string;
  fnnCommitHash: string;
  nodeA: {
    pubkey: string;
    cktAddress: string;
    rpcUrl: string;
    faucetClaimId: string;
    fundedCkb: number;
  };
  nodeB: {
    pubkey: string;
    cktAddress: string;
    rpcUrl: string;
    faucetClaimId: string;
    fundedCkb: number;
  };
  channel: {
    channelId: string;
    channelOutpoint: string;
    fundingTxHash: string;
    pudgeExplorerUrl: string;
    initialLocalBalanceCkb: number;
    initialRemoteBalanceCkb: number;
  };
  holdSettleProof: {
    amountCkb: number;
    paymentHash: string;
    paymentPreimage: string;
    statusOpen: "Open";
    statusHeldNodeB: "Received";
    statusHeldNodeA: "Inflight";
    offeredTlcWhileHeldCkb: number;
    statusFinalNodeB: "Paid";
    statusFinalNodeA: "Success";
    settleLatencyMs: number;
    nodeALocalAfterCkb: number;
    nodeARemoteAfterCkb: number;
  };
  holdCancelProof: {
    amountCkb: number;
    paymentHash: string;
    statusHeldNodeB: "Received";
    statusHeldNodeA: "Inflight";
    offeredTlcWhileHeldCkb: number;
    cancelRpcStatus: "Cancelled";
    statusFinalNodeB: "Cancelled";
    statusFinalNodeA: "Failed";
    cancelLatencyMs: number;
    localBeforeShannons: string;
    localAfterShannons: string;
    shannonsLost: number;
    exact100PctRefund: boolean;
  };
  rusdDropIn: {
    name: "RUSD";
    codeHash: string;
    hashType: "type";
    args: string;
    note: string;
  };
}

export interface StatusResponse {
  ok: boolean;
  mode: RuntimeMode;
  modeLabel: string;
  simulated: boolean;
  network: "CKB Pudge Testnet";
  currency: "Fibt";
  displayUsdPerCkb: number;
  bridgeUrl: string;
  nodeA: NodeSnapshot;
  nodeB: NodeSnapshot;
  channel: ChannelSnapshot;
  verifiedProof: VerifiedPudgeProof;
  activeSessionsCount: number;
  auditLogCount: number;
  timestamp: string;
}

export interface CreateSessionInput {
  expertId: string;
  demoSpeed?: DemoSpeed;
  holdCkb?: number;
  sliceCkb?: number;
  learnerName?: string;
}
