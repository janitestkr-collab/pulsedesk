export type RuntimeMode = "live_fiber" | "sandbox_verified_proof";

export type SettlementAsset = "CKB" | "RUSD";

export interface FiberScript {
  code_hash: string;
  hash_type: "type" | "data" | "data1" | "data2";
  args: string;
}

export interface FiberUdtCellDep {
  type_id?: FiberScript;
  cell_dep?: {
    out_point: {
      tx_hash: string;
      index: string;
    };
    dep_type: "code" | "dep_group";
  };
}

export interface FiberUdtAssetSpec {
  name: "RUSD";
  symbol: "RUSD";
  network: "CKB Pudge Testnet";
  fnnVersion: "0.10.1";
  sourceConfig: string;
  currency: "Fibt";
  decimals: 8;
  baseUnitsPerToken: string;
  usdPeg: 1;
  code_hash: string;
  hash_type: "type";
  args: string;
  script: FiberScript;
  cell_deps: readonly FiberUdtCellDep[];
  auto_accept_amount: number;
  auto_accept_amount_hex: string;
  min_tlc_value: string;
  min_tlc_value_decimal: number;
  recommended_slice_min_tlc_value: string;
  recommended_slice_min_tlc_usd: number;
}

export interface FiberNewInvoiceRpcParams {
  amount: string;
  currency: "Fibt" | "Fibb";
  description?: string;
  expiry?: string;
  payment_hash?: string;
  payment_preimage?: string;
  hash_algorithm?: "sha256" | "ckb_hash";
  udt_type_script?: FiberScript;
}

export interface FiberOpenChannelRpcParams {
  pubkey: string;
  funding_amount: string;
  public?: boolean;
  one_way?: boolean;
  funding_udt_type_script?: FiberScript;
  tlc_min_value?: string;
  tlc_expiry_delta?: string;
  tlc_fee_proportional_millionths?: string;
}

export interface PortableIncomeReceiptPayload {
  receiptVersion: "pulsedesk-income-v1";
  sessionId: string;
  expertId: string;
  expertName: string;
  railMode: RuntimeMode;
  settlementAsset: SettlementAsset;
  fundingTxHash: string;
  openingHoldPaymentHash: string;
  openingHoldPreimage: string;
  slicePaymentHashes: string[];
  totalCkb: number;
  totalUsd: number;
  settledAt: string;
}

export interface PortableIncomeReceipt extends PortableIncomeReceiptPayload {
  sha256PayloadHash: string;
  signatureAlgorithm: "Ed25519";
  issuerPublicKeyHex: string;
  signatureHex: string;
}

export interface ReceiptVerificationCheck {
  id:
    | "schema_version"
    | "payload_sha256"
    | "ed25519_signature"
    | "htlc_preimage_sha256"
    | "rail_mode_disclosure";
  label: string;
  passed: boolean;
  detail: string;
}

export interface ReceiptVerificationResult {
  ok: true;
  valid: boolean;
  ed25519Valid: boolean;
  htlcPreimageValid: boolean;
  payloadHashValid: boolean;
  tamperDetected: boolean;
  receiptVersion: string | null;
  railMode: RuntimeMode | null;
  recomputedSha256PayloadHash: string | null;
  recomputedHoldPaymentHash: string | null;
  checks: ReceiptVerificationCheck[];
  verifiedAt: string;
}

export interface RusdProtocolSpecResponse {
  ok: true;
  mode: RuntimeMode;
  activeDemoAsset: "CKB";
  activeDemoCurrency: "Fibt";
  honestDisclosure: string;
  rusdSpec: FiberUdtAssetSpec;
  examples: {
    openChannelRusd100Usd: {
      jsonrpc: "2.0";
      id: number;
      method: "open_channel";
      params: [FiberOpenChannelRpcParams];
    };
    holdInvoiceRusd250Usd: {
      jsonrpc: "2.0";
      id: number;
      method: "new_invoice";
      params: [FiberNewInvoiceRpcParams];
    };
    streamingSliceRusd050Usd: {
      jsonrpc: "2.0";
      id: number;
      method: "new_invoice";
      params: [FiberNewInvoiceRpcParams];
    };
    streamingSliceCkb050Usd: {
      jsonrpc: "2.0";
      id: number;
      method: "new_invoice";
      params: [FiberNewInvoiceRpcParams];
    };
  };
  liveNodeUdtWhitelist?: unknown[];
  timestamp: string;
}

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
  firstQuestion: string;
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
  portableReceipt?: PortableIncomeReceipt;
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
  /** Optional count agreed before the deposit. No extra debit once this is reached. */
  maxSlices?: number;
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
  portableReceipt?: PortableIncomeReceipt;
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
