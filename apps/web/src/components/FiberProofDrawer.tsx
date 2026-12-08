import { useEffect, useRef, useState } from "react";
import { Activity, Check, Copy, ExternalLink, X } from "lucide-react";
import type {
  ChannelSnapshot,
  FiberRpcAuditEvent,
  StatusResponse,
} from "@pulsedesk/shared";
import {
  formatCkb,
  formatShannonsWithCommas,
  formatTimestamp,
  truncateMiddle,
} from "../lib/format";

interface FiberProofDrawerProps {
  open: boolean;
  status: StatusResponse | null;
  channel: ChannelSnapshot | null;
  auditEvents: FiberRpcAuditEvent[];
  onOpen: () => void;
  onClose: () => void;
}

export function FiberProofDrawer({
  open,
  status,
  channel,
  auditEvents,
  onOpen,
  onClose,
}: FiberProofDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      if (bodyRef.current) {
        bodyRef.current.scrollTop = 0;
      }
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1600);
    } catch {
      // Fallback no-op if clipboard unavailable
    }
  };

  const isLive = status?.mode === "live_fiber";
  const activeChannel = channel ?? status?.channel ?? null;
  const reversedEvents = [...auditEvents].reverse();

  const totalCap = activeChannel
    ? Math.max(
        1,
        activeChannel.localBalanceCkb +
          activeChannel.offeredTlcBalanceCkb +
          activeChannel.remoteBalanceCkb,
      )
    : 1;
  const localPct = activeChannel ? Math.max(2, (activeChannel.localBalanceCkb / totalCap) * 100) : 0;
  const offeredPct =
    activeChannel && activeChannel.offeredTlcBalanceCkb > 0
      ? Math.max(4, (activeChannel.offeredTlcBalanceCkb / totalCap) * 100)
      : 0;
  const remotePct =
    activeChannel && activeChannel.remoteBalanceCkb > 0
      ? Math.max(2, (activeChannel.remoteBalanceCkb / totalCap) * 100)
      : 0;

  return (
    <>
      <button
        type="button"
        className="inspector-fab"
        onClick={onOpen}
        aria-expanded={open}
        aria-controls="fiber-proof-drawer"
        aria-label={
          isLive
            ? `Open Fiber Live Inspector (Live Rail, ${auditEvents.length} events)`
            : `Open Fiber Live Inspector (Pudge Testnet Proof, ${auditEvents.length} events)`
        }
      >
        <span className="inspector-fab-dot" aria-hidden="true" />
        <Activity size={14} aria-hidden="true" />
        <span className="inspector-fab-label-desktop">
          {isLive ? "Fiber Live" : "Fiber Inspector"}
        </span>
        <span className="inspector-fab-label-mobile">
          {isLive ? "Live Proof" : "Fiber Proof"}
        </span>
        <span className="inspector-fab-count tabular">{auditEvents.length}</span>
      </button>

      <dialog
        ref={dialogRef}
        id="fiber-proof-drawer"
        role="dialog"
        aria-modal="true"
        className="inspector-dialog"
        aria-labelledby="inspector-drawer-title"
        onCancel={(event) => {
          event.preventDefault();
          onClose();
        }}
        onClick={(event) => {
          if (event.target === dialogRef.current) {
            onClose();
          }
        }}
      >
        {open && (
          <>
            <header className="inspector-header">
              <div>
                <h2 className="inspector-title" id="inspector-drawer-title">
                  Fiber Live Proof Inspector
                </h2>
                <span className={`status-badge ${isLive ? "is-emerald" : "is-amber"}`}>
                  {isLive
                    ? `Live fnn v${status?.nodeA.version ?? "0.10.1"}`
                    : "Interactive Sandbox · Verified Pudge Proof"}
                </span>
              </div>
              <button
                type="button"
                className="inspector-close-btn"
                onClick={onClose}
                aria-label="Close Fiber Live Proof Inspector"
                autoFocus
              >
                <X size={18} aria-hidden="true" />
              </button>
            </header>

            <div ref={bodyRef} className="inspector-body">
              {/* SECTION 1 — ACTIVE RAIL & NODE IDENTITIES */}
              {status && (
                <section className="inspector-section" aria-labelledby="inspector-nodes-heading">
                  <h3 className="inspector-section-title" id="inspector-nodes-heading">
                    <span>Nodes &amp; On-Chain Pudge Channel</span>
                    <span className="sync-meta">
                      fnn v{status.nodeA.version} · {status.currency}
                    </span>
                  </h3>

                  <div className="kv-grid">
                    <div className="kv-row">
                      <span className="kv-label">
                        nodeA (Learner · {status.nodeA.rpcUrl})
                      </span>
                      <div className="kv-mono-row">
                        <span className="kv-mono">{status.nodeA.pubkey}</span>
                        <button
                          type="button"
                          className="copy-icon-btn"
                          onClick={() => handleCopy("nodeA", status.nodeA.pubkey)}
                        >
                          {copiedKey === "nodeA" ? <Check size={13} /> : <Copy size={13} />}
                          {copiedKey === "nodeA" ? "Copied" : "Copy"}
                        </button>
                      </div>
                    </div>

                    <div className="kv-row">
                      <span className="kv-label">
                        nodeB (Expert · {status.nodeB.rpcUrl})
                      </span>
                      <div className="kv-mono-row">
                        <span className="kv-mono">{status.nodeB.pubkey}</span>
                        <button
                          type="button"
                          className="copy-icon-btn"
                          onClick={() => handleCopy("nodeB", status.nodeB.pubkey)}
                        >
                          {copiedKey === "nodeB" ? <Check size={13} /> : <Copy size={13} />}
                          {copiedKey === "nodeB" ? "Copied" : "Copy"}
                        </button>
                      </div>
                    </div>

                    {activeChannel && (
                      <>
                        <div className="kv-row">
                          <span className="kv-label">channel_outpoint</span>
                          <div className="kv-mono-row">
                            <span className="kv-mono">{activeChannel.channelOutpoint}</span>
                            <button
                              type="button"
                              className="copy-icon-btn"
                              onClick={() => handleCopy("outpoint", activeChannel.channelOutpoint)}
                            >
                              {copiedKey === "outpoint" ? <Check size={13} /> : <Copy size={13} />}
                              {copiedKey === "outpoint" ? "Copied" : "Copy"}
                            </button>
                          </div>
                        </div>

                        <div className="kv-row">
                          <span className="kv-label">Pudge Testnet Funding TX</span>
                          <a
                            href={activeChannel.pudgeExplorerUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="explorer-inline-link"
                          >
                            {truncateMiddle(activeChannel.fundingTxHash, 18, 12)} · View on Pudge
                            Explorer
                            <ExternalLink size={13} aria-hidden="true" />
                          </a>
                        </div>
                      </>
                    )}
                  </div>
                </section>
              )}

              {/* SECTION 2 — LIVE CHANNEL BALANCE BAR */}
              {activeChannel && (
                <section className="inspector-section" aria-labelledby="inspector-balances-heading">
                  <h3 className="inspector-section-title" id="inspector-balances-heading">
                    <span>Channel Balances (CKB &amp; Shannons)</span>
                    <span className="sync-meta">{activeChannel.state}</span>
                  </h3>

                  <div className="stacked-bar" role="img" aria-label="Channel balance distribution">
                    <div className="stacked-seg-available" style={{ width: `${localPct}%` }} />
                    {offeredPct > 0 && (
                      <div className="stacked-seg-held" style={{ width: `${offeredPct}%` }} />
                    )}
                    {remotePct > 0 && (
                      <div className="stacked-seg-earned" style={{ width: `${remotePct}%` }} />
                    )}
                  </div>

                  <dl className="terms-list tabular" style={{ marginBottom: 0 }}>
                    <div className="term-row">
                      <dt className="term-label">local_balance (nodeA)</dt>
                      <dd className="term-value">
                        {formatCkb(activeChannel.localBalanceCkb)} ·{" "}
                        {formatShannonsWithCommas(activeChannel.localBalanceShannons)} shannons
                      </dd>
                    </div>
                    <div className="term-row">
                      <dt className="term-label">offered_tlc_balance (Hold HTLC)</dt>
                      <dd className="term-value">
                        {formatCkb(activeChannel.offeredTlcBalanceCkb)} ·{" "}
                        {formatShannonsWithCommas(activeChannel.offeredTlcBalanceShannons)} shannons
                      </dd>
                    </div>
                    <div className="term-row">
                      <dt className="term-label">remote_balance (nodeB)</dt>
                      <dd className="term-value is-emerald">
                        {formatCkb(activeChannel.remoteBalanceCkb)} ·{" "}
                        {formatShannonsWithCommas(activeChannel.remoteBalanceShannons)} shannons
                      </dd>
                    </div>
                  </dl>

                  {status?.verifiedProof && (
                    <p className="helper-note" style={{ marginTop: 12 }}>
                      Measured Pudge Testnet capture ({status.verifiedProof.fnnVersion}): Hold{" "}
                      <code>settle_invoice</code>{" "}
                      <strong>{status.verifiedProof.holdSettleProof.settleLatencyMs}ms</strong> ·
                      Hold <code>cancel_invoice</code>{" "}
                      <strong>{status.verifiedProof.holdCancelProof.cancelLatencyMs}ms</strong> (0
                      shannons lost). Production stablecoin drop-in:{" "}
                      <code>{status.verifiedProof.rusdDropIn.name}</code> UDT whitelisted natively.
                    </p>
                  )}
                </section>
              )}

              {/* SECTION 3 — LIVE JSON-RPC AUDIT STREAM */}
              <section className="inspector-section" aria-labelledby="inspector-audit-heading">
                <h3 className="inspector-section-title" id="inspector-audit-heading">
                  <span>Live JSON-RPC Audit Stream</span>
                  <span className="sync-meta tabular">{reversedEvents.length} events</span>
                </h3>

                {reversedEvents.length === 0 ? (
                  <p className="helper-note">
                    No JSON-RPC events captured yet. Lock a protected deposit to see live calls.
                  </p>
                ) : (
                  <div className="audit-list">
                    {reversedEvents.map((evt) => {
                      const jsonPayload = JSON.stringify(
                        {
                          method: evt.method,
                          node: evt.node,
                          status: evt.status,
                          latency_ms: evt.latencyMs,
                          payment_hash: evt.paymentHash,
                          params: evt.rawParams,
                          result: evt.rawResult,
                        },
                        null,
                        2,
                      );
                      const isHeldStatus =
                        evt.status === "Received" || evt.status === "Inflight" || evt.status === "Paused";

                      return (
                        <article key={evt.id} className="audit-card">
                          <div className="audit-head">
                            <div className="audit-method-wrap">
                              <span className="audit-node-tag">{evt.node}</span>
                              <span className="audit-method">{evt.method}</span>
                              <span className={`audit-status ${isHeldStatus ? "is-held" : ""}`}>
                                {evt.status}
                              </span>
                            </div>
                            <span className="audit-latency tabular">
                              {evt.latencyMs}ms · {formatTimestamp(evt.timestamp)}
                            </span>
                          </div>

                          <p className="audit-summary">{evt.summary}</p>

                          {evt.paymentHash && (
                            <div className="audit-hash">
                              payment_hash: {evt.paymentHash}
                            </div>
                          )}

                          <details className="audit-details">
                            <summary>Inspect raw JSON-RPC payload</summary>
                            <div style={{ marginTop: 8 }}>
                              <button
                                type="button"
                                className="copy-icon-btn"
                                onClick={() => handleCopy(evt.id, jsonPayload)}
                              >
                                {copiedKey === evt.id ? <Check size={13} /> : <Copy size={13} />}
                                {copiedKey === evt.id ? "Copied JSON" : "Copy JSON"}
                              </button>
                            </div>
                            <pre className="audit-pre">{jsonPayload}</pre>
                          </details>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
