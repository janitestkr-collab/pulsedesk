import type { ChannelSnapshot, NodeSnapshot, VerifiedPudgeProof } from "./types.js";
import { ckbToShannons, ckbToUsd } from "./units.js";

/**
 * Earlier two-node capture preserved for backwards compatibility. Its balances seed
 * the sandbox. Use PUDGE_RUN for the later published 5 CKB benchmark.
 */
export const VERIFIED_PUDGE_PROOF: VerifiedPudgeProof = {
  capturedAt: "2026-12-09T01:17:10+09:00",
  network: "CKB Pudge Testnet",
  chainHash: "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606",
  fnnVersion: "0.10.1",
  fnnCommitHash: "d9b6bbd 2026-11-14",
  nodeA: {
    pubkey: "0226cb92c605fb99f8327ae66f7bca01b3caacfc0fff98ef9afb0c80a5d16156f4",
    cktAddress:
      "ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsq0w02g3t8azmfuu9ss0qssdfah0wglh9fslqaeqn",
    rpcUrl: "http://127.0.0.1:8227",
    faucetClaimId: "708803",
    fundedCkb: 10000.0,
  },
  nodeB: {
    pubkey: "03d4e6cf1b9b3ef8666e1a5acd4bfa58e5018a30c5eb588cafebe7214a71baee2f",
    cktAddress:
      "ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqgjq2sl5n9euvxjazvndegwp874jg5cmzge753gn",
    rpcUrl: "http://127.0.0.1:8237",
    faucetClaimId: "708804",
    fundedCkb: 10000.0,
  },
  channel: {
    channelId: "0x93261b0d6151c964592949429644216713ce2a6d84fd4ff7363109a35b763f9b",
    channelOutpoint:
      "0x26949681a78079ce7add33174a3b04f378af8f54d4f76e7273d7d541489cee0f00000000",
    fundingTxHash:
      "0x26949681a78079ce7add33174a3b04f378af8f54d4f76e7273d7d541489cee0f",
    pudgeExplorerUrl:
      "https://pudge.explorer.nervos.org/transaction/0x26949681a78079ce7add33174a3b04f378af8f54d4f76e7273d7d541489cee0f",
    initialLocalBalanceCkb: 400.0,
    initialRemoteBalanceCkb: 0.0,
  },
  holdSettleProof: {
    amountCkb: 10.0,
    paymentHash: "0xd0f0e3171d86e1f6f7414dfe80cd189c4ef1e5accb6a2305bbe8abc787076625",
    paymentPreimage:
      "0x6a3281a65fb298fdb20eeffdcbc61358174cbc56fffd8c3f8b98056f5ffd1389",
    statusOpen: "Open",
    statusHeldNodeB: "Received",
    statusHeldNodeA: "Inflight",
    offeredTlcWhileHeldCkb: 10.0,
    statusFinalNodeB: "Paid",
    statusFinalNodeA: "Success",
    settleLatencyMs: 56.8,
    nodeALocalAfterCkb: 390.0,
    nodeARemoteAfterCkb: 10.0,
  },
  holdCancelProof: {
    amountCkb: 15.0,
    paymentHash: "0x38680b309cbe799116238dfced48de280a81669222952031530ff221f3454782",
    statusHeldNodeB: "Received",
    statusHeldNodeA: "Inflight",
    offeredTlcWhileHeldCkb: 15.0,
    cancelRpcStatus: "Cancelled",
    statusFinalNodeB: "Cancelled",
    statusFinalNodeA: "Failed",
    cancelLatencyMs: 128.4,
    localBeforeShannons: "39000000000",
    localAfterShannons: "39000000000",
    shannonsLost: 0,
    exact100PctRefund: true,
  },
  rusdDropIn: {
    name: "RUSD",
    codeHash: "0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a",
    hashType: "type",
    args: "0x878fcc6f1f08d48e87bb1c3b3d5083f23f8a39c5d5c764f253b55b998526439b",
    note: "Testnet whitelist entry only. RUSD still needs a separately funded channel.",
  },
};

/** Public subset of docs/live-bridge-e2e-proof.json, checked against it in the test suite. */
export const PUDGE_RUN = {
  capturedAt: "2026-12-09T05:58:11.973Z",
  fundingTxHash: VERIFIED_PUDGE_PROOF.channel.fundingTxHash,
  cancelHash: "0x5ebc8c6bd03b6917b19acd26b78bf21e2b43a44a7232db68d463382a3c8195f9",
  settleHash: "0xeec22ed5dade5b95b7279df7fc5116f14b04a80a207ddb6623c11cc4ea9c6431",
  openingCkb: 5,
  totalCkb: 7,
  balanceBefore: "37460000000",
  refundLockMs: 161.2,
  joinLockMs: 121.6,
  refundMs: 89.8,
  settleMs: 28.0,
  slicesMs: [108.1, 107.6],
  meanMs: 81.2,
} as const;

export function createProofNodeSnapshots(): { nodeA: NodeSnapshot; nodeB: NodeSnapshot } {
  return {
    nodeA: {
      label: "nodeA",
      role: "learner",
      rpcUrl: VERIFIED_PUDGE_PROOF.nodeA.rpcUrl,
      version: VERIFIED_PUDGE_PROOF.fnnVersion,
      commitHash: VERIFIED_PUDGE_PROOF.fnnCommitHash,
      pubkey: VERIFIED_PUDGE_PROOF.nodeA.pubkey,
      cktAddress: VERIFIED_PUDGE_PROOF.nodeA.cktAddress,
      chainHash: VERIFIED_PUDGE_PROOF.chainHash,
      connectedPeers: 3,
    },
    nodeB: {
      label: "nodeB",
      role: "expert",
      rpcUrl: VERIFIED_PUDGE_PROOF.nodeB.rpcUrl,
      version: VERIFIED_PUDGE_PROOF.fnnVersion,
      commitHash: VERIFIED_PUDGE_PROOF.fnnCommitHash,
      pubkey: VERIFIED_PUDGE_PROOF.nodeB.pubkey,
      cktAddress: VERIFIED_PUDGE_PROOF.nodeB.cktAddress,
      chainHash: VERIFIED_PUDGE_PROOF.chainHash,
      connectedPeers: 3,
    },
  };
}

function resolveValidIsoTimestamp(candidate?: string): string {
  if (candidate && !candidate.startsWith("1970-")) {
    const parsed = Date.parse(candidate);
    if (Number.isFinite(parsed) && parsed > 0) {
      return candidate;
    }
  }
  const nowMs = Date.now();
  if (nowMs > 0) {
    return new Date(nowMs).toISOString();
  }
  return new Date(VERIFIED_PUDGE_PROOF.capturedAt).toISOString();
}

export function createInitialSandboxChannel(nowIso?: string): ChannelSnapshot {
  const localCkb = VERIFIED_PUDGE_PROOF.holdSettleProof.nodeALocalAfterCkb;
  const remoteCkb = VERIFIED_PUDGE_PROOF.holdSettleProof.nodeARemoteAfterCkb;
  return {
    channelId: VERIFIED_PUDGE_PROOF.channel.channelId,
    channelOutpoint: VERIFIED_PUDGE_PROOF.channel.channelOutpoint,
    fundingTxHash: VERIFIED_PUDGE_PROOF.channel.fundingTxHash,
    pudgeExplorerUrl: VERIFIED_PUDGE_PROOF.channel.pudgeExplorerUrl,
    state: "ChannelReady",
    localBalanceShannons: ckbToShannons(localCkb).toString(),
    localBalanceCkb: localCkb,
    localBalanceUsd: ckbToUsd(localCkb),
    offeredTlcBalanceShannons: "0",
    offeredTlcBalanceCkb: 0,
    remoteBalanceShannons: ckbToShannons(remoteCkb).toString(),
    remoteBalanceCkb: remoteCkb,
    remoteBalanceUsd: ckbToUsd(remoteCkb),
    receivedTlcBalanceShannons: "0",
    receivedTlcBalanceCkb: 0,
    totalCapacityCkb: localCkb + remoteCkb,
    updatedAt: resolveValidIsoTimestamp(nowIso),
  };
}
