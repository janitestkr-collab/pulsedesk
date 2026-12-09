import { useEffect, useRef, useState } from "react";
import { Activity, Check, Coins, Copy, ExternalLink, X } from "lucide-react";
import type {
  ChannelSnapshot,
  FiberRpcAuditEvent,
  RusdProtocolSpecResponse,
  StatusResponse,
} from "@pulsedesk/shared";
import { pulseApi, type RailPreference } from "../lib/api";
import {
  formatCkb,
  formatShannonsWithCommas,
  formatTimestamp,
  truncateMiddle,
} from "../lib/format";

interface FiberProofDrawerProps {
  open: boolean;
  rail: RailPreference;
  status: StatusResponse | null;
  channel: ChannelSnapshot | null;
  auditEvents: FiberRpcAuditEvent[];
  onOpen: () => void;
  onClose: () => void;
}

type RusdSnippetKey = "slice" | "hold" | "channel";

export function FiberProofDrawer({
  open,
  rail,
  status,
  channel,
  auditEvents,
  onOpen,
  onClose,
}: FiberProofDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const loadedRusdRailRef = useRef<RailPreference | null>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyStatusText, setCopyStatusText] = useState("");
  const [rusdSpec, setRusdSpec] = useState<RusdProtocolSpecResponse | null>(null);
  const [rusdLoading, setRusdLoading] = useState(false);
  const [rusdError, setRusdError] = useState<string | null>(null);
  const [rusdReloadNonce, setRusdReloadNonce] = useState(0);
  const [activeRusdSnippet, setActiveRusdSnippet] = useState<RusdSnippetKey>("slice");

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

  useEffect(() => {
    if (!open) return;
    if (loadedRusdRailRef.current === rail && rusdSpec !== null && rusdReloadNonce === 0) {
      return;
    }

    let cancelled = false;
    setRusdLoading(true);
    setRusdError(null);

    const loadSpec = async () => {
      try {
        const res = await pulseApi.getRusdProtocolSpec(rail);
        if (!cancelled) {
          setRusdSpec(res);
          loadedRusdRailRef.current = rail;
        }
      } catch (err) {
        if (!cancelled) {
          setRusdError(
            err instanceof Error ? err.message : "Unable to load RUSD UDT protocol spec.",
          );
        }
      } finally {
        if (!cancelled) {
          setRusdLoading(false);
        }
      }
    };

    void loadSpec();
    return () => {
      cancelled = true;
    };
  }, [open, rail, rusdReloadNonce]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopy = async (key: string, value: string, label = "Value") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setCopyStatusText(`${label} copied`);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1600);
    } catch {
      setCopyStatusText(`Copy failed for ${label}`);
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

  const rusdInfo = rusdSpec?.rusdSpec ?? null;
  const autoAcceptRusd = rusdInfo
    ? Math.round(rusdInfo.auto_accept_amount / 10 ** rusdInfo.decimals)
    : 10;
  const selectedRusdPayload = rusdSpec
    ? activeRusdSnippet === "hold"
      ? rusdSpec.examples.holdInvoiceRusd250Usd
      : activeRusdSnippet === "channel"
        ? rusdSpec.examples.openChannelRusd100Usd
        : rusdSpec.examples.streamingSliceRusd050Usd
    : null;
  const selectedRusdJson = selectedRusdPayload ? JSON.stringify(selectedRusdPayload, null, 2) : "";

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
                          onClick={() => handleCopy("nodeA", status.nodeA.pubkey, "nodeA pubkey")}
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
                          onClick={() => handleCopy("nodeB", status.nodeB.pubkey, "nodeB pubkey")}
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
                              onClick={() =>
                                handleCopy(
                                  "outpoint",
                                  activeChannel.channelOutpoint,
                                  "channel outpoint",
                                )
                              }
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
                      shannons lost).
                    </p>
                  )}
                </section>
              )}

              {/* SECTION 3 — NATIVE RUSD STABLECOIN READINESS */}
              <section
                className="inspector-section rusd-panel"
                aria-labelledby="inspector-rusd-heading"
              >
                <div className="rusd-panel-head">
                  <h3 className="inspector-section-title" id="inspector-rusd-heading" style={{ margin: 0 }}>
                    <span className="rusd-title-inline">
                      <Coins size={15} aria-hidden="true" />
                      Native RUSD Stablecoin Readiness
                    </span>
                  </h3>
                  <span className="status-badge is-emerald">
                    RUSD UDT Whitelisted on fnn v{rusdInfo?.fnnVersion ?? "0.10.1"}
                  </span>
                </div>

                {rusdLoading && !rusdSpec ? (
                  <p className="helper-note">Loading RUSD UDT specification...</p>
                ) : rusdError && !rusdSpec ? (
                  <div className="rusd-error-row">
                    <p className="helper-note">{rusdError}</p>
                    <button
                      type="button"
                      className="copy-icon-btn"
                      onClick={() => setRusdReloadNonce((n) => n + 1)}
                    >
                      Retry
                    </button>
                  </div>
                ) : rusdSpec && rusdInfo ? (
                  <>
                    <div className="rusd-meta-grid tabular">
                      <div className="rusd-meta-cell">
                        <span className="kv-label">code_hash</span>
                        <div className="rusd-hash-inline">
                          <code className="rusd-code-pill" title={rusdInfo.code_hash}>
                            {truncateMiddle(rusdInfo.code_hash, 6, 4)}
                          </code>
                          <button
                            type="button"
                            className="copy-icon-btn"
                            onClick={() =>
                              handleCopy("rusdCodeHash", rusdInfo.code_hash, "RUSD code_hash")
                            }
                          >
                            {copiedKey === "rusdCodeHash" ? <Check size={12} /> : <Copy size={12} />}
                            {copiedKey === "rusdCodeHash" ? "Copied" : "Copy"}
                          </button>
                        </div>
                      </div>

                      <div className="rusd-meta-cell">
                        <span className="kv-label">Precision</span>
                        <span className="rusd-meta-value">{rusdInfo.decimals} decimals</span>
                      </div>

                      <div className="rusd-meta-cell">
                        <span className="kv-label">auto_accept</span>
                        <span className="rusd-meta-value">{autoAcceptRusd} RUSD</span>
                      </div>
                    </div>

                    <p className="rusd-honest-note">
                      Testnet demo settles in <code>Fibt</code> CKB; <strong>RUSD</strong> uses the
                      identical <code>new_invoice</code> / <code>open_channel</code> wire contract
                      by attaching <code>udt_type_script</code> ({rusdInfo.hash_type}).
                    </p>

                    <details className="audit-details rusd-snippet-details">
                      <summary>Copyable RUSD JSON-RPC invoice &amp; channel snippets</summary>

                      <div className="rusd-snippet-controls">
                        <div className="rusd-tab-row" role="group" aria-label="RUSD JSON-RPC examples">
                          <button
                            type="button"
                            className={`rusd-tab-btn ${activeRusdSnippet === "slice" ? "is-active" : ""}`}
                            aria-pressed={activeRusdSnippet === "slice"}
                            onClick={() => setActiveRusdSnippet("slice")}
                          >
                            new_invoice ($0.50)
                          </button>
                          <button
                            type="button"
                            className={`rusd-tab-btn ${activeRusdSnippet === "hold" ? "is-active" : ""}`}
                            aria-pressed={activeRusdSnippet === "hold"}
                            onClick={() => setActiveRusdSnippet("hold")}
                          >
                            Hold ($2.50)
                          </button>
                          <button
                            type="button"
                            className={`rusd-tab-btn ${activeRusdSnippet === "channel" ? "is-active" : ""}`}
                            aria-pressed={activeRusdSnippet === "channel"}
                            onClick={() => setActiveRusdSnippet("channel")}
                          >
                            open_channel
                          </button>
                        </div>

                        <button
                          type="button"
                          className="copy-icon-btn"
                          onClick={() =>
                            handleCopy(
                              `rusdSnippet_${activeRusdSnippet}`,
                              selectedRusdJson,
                              "RUSD JSON-RPC snippet",
                            )
                          }
                        >
                          {copiedKey === `rusdSnippet_${activeRusdSnippet}` ? (
                            <Check size={13} />
                          ) : (
                            <Copy size={13} />
                          )}
                          {copiedKey === `rusdSnippet_${activeRusdSnippet}`
                            ? "Copied JSON"
                            : "Copy JSON"}
                        </button>
                      </div>

                      <pre className="audit-pre">{selectedRusdJson}</pre>
                    </details>
                  </>
                ) : null}
              </section>

              {/* SECTION 4 — LIVE JSON-RPC AUDIT STREAM */}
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
                                onClick={() =>
                                  handleCopy(evt.id, jsonPayload, `${evt.method} JSON payload`)
                                }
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

              <span className="sr-only" role="status" aria-live="polite">
                {copyStatusText}
              </span>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
