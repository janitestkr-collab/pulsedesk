import { useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type {
  ReceiptVerificationCheck,
  ReceiptVerificationResult,
  RuntimeMode,
  SessionRecord,
} from "@pulsedesk/shared";
import { pulseApi, type RailPreference } from "../lib/api";
import {
  formatCkb,
  formatDurationClock,
  formatTimestamp,
  formatUsd,
  truncateMiddle,
} from "../lib/format";

interface ReceiptScreenProps {
  session: SessionRecord;
  rail: RailPreference;
  activeMode: RuntimeMode;
  busyAction: string | null;
  onBookAnother: () => void;
  onResetSandbox: () => void;
}

type VerificationOutcome =
  | { kind: "authentic"; result: ReceiptVerificationResult }
  | { kind: "tamper"; attemptedUsd: number; result: ReceiptVerificationResult };

const CONSUMER_CHECK_LABELS: Record<ReceiptVerificationCheck["id"], string> = {
  schema_version: "Certificate Format",
  payload_sha256: "Earnings Integrity Hash",
  ed25519_signature: "Issuer Digital Signature",
  htlc_preimage_sha256: "Deposit Settlement Proof",
  rail_mode_disclosure: "Honest Rail Disclosure",
};

function formatRailModeLabel(mode: RuntimeMode | null | undefined): string {
  return mode === "live_fiber" ? "Live Fiber" : "Interactive Sandbox";
}

export function ReceiptScreen({
  session,
  rail,
  activeMode,
  busyAction,
  onBookAnother,
  onResetSandbox,
}: ReceiptScreenProps) {
  const receipt = session.receipt;
  const portableReceipt = receipt?.portableReceipt ?? session.portableReceipt;

  const [verifyingAction, setVerifyingAction] = useState<"authentic" | "tamper" | null>(null);
  const [verification, setVerification] = useState<VerificationOutcome | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [proofDetailsOpen, setProofDetailsOpen] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const copyTimerRef = useRef<number | null>(null);
  const downloadTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setVerifyingAction(null);
    setVerification(null);
    setVerifyError(null);
    setProofDetailsOpen(false);
    setDownloaded(false);
    setCopiedKey(null);
    setLiveAnnouncement("");
  }, [portableReceipt?.sessionId]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (downloadTimerRef.current !== null) window.clearTimeout(downloadTimerRef.current);
    };
  }, []);

  if (!receipt) return null;

  const econ = receipt.economics;
  const traditionalKeptPct = Math.max(0, 100 - econ.traditionalPlatform.platformFeePct);
  const traditionalFeePct = econ.traditionalPlatform.platformFeePct;
  const stripeFeePct = Math.min(100, econ.stripeMicroBilling.perSliceEffectiveFeePct);
  const stripeKeptPct = Math.max(0, 100 - stripeFeePct);

  const handleVerifyAuthentic = async () => {
    if (!portableReceipt) return;
    setVerifyingAction("authentic");
    setVerifyError(null);
    try {
      const result = await pulseApi.verifyReceipt(rail, portableReceipt);
      setVerification({ kind: "authentic", result });
    } catch (err) {
      setVerifyError(
        err instanceof Error ? err.message : "Unable to verify income certificate right now.",
      );
    } finally {
      setVerifyingAction(null);
    }
  };

  const handleTestTamper = async () => {
    if (!portableReceipt) return;
    setVerifyingAction("tamper");
    setVerifyError(null);
    const attemptedUsd = Math.round((portableReceipt.totalUsd + 0.01) * 100) / 100;
    const tamperedClone = {
      ...portableReceipt,
      totalUsd: attemptedUsd,
    };
    try {
      const result = await pulseApi.verifyReceipt(rail, tamperedClone);
      setVerification({ kind: "tamper", attemptedUsd, result });
    } catch (err) {
      setVerifyError(
        err instanceof Error ? err.message : "Unable to run tamper verification right now.",
      );
    } finally {
      setVerifyingAction(null);
    }
  };

  const handleDownloadJson = () => {
    if (!portableReceipt) return;
    const json = JSON.stringify(portableReceipt, null, 2);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `pulsedesk-income-${portableReceipt.sessionId}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    setDownloaded(true);
    setLiveAnnouncement(`Downloaded pulsedesk-income-${portableReceipt.sessionId}.json`);
    if (downloadTimerRef.current !== null) window.clearTimeout(downloadTimerRef.current);
    downloadTimerRef.current = window.setTimeout(() => {
      setDownloaded(false);
    }, 1800);
  };

  const handleCopy = async (key: string, label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setLiveAnnouncement(`${label} copied`);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1600);
    } catch {
      setLiveAnnouncement(`Failed to copy ${label}`);
    }
  };

  const passedChecksCount = verification
    ? verification.result.checks.filter((check) => check.passed).length
    : 0;
  const totalChecksCount = verification ? verification.result.checks.length : 5;
  const isVerifiedAuthentic =
    verification !== null && verification.result.valid && !verification.result.tamperDetected;
  const isTamperBlocked = verification !== null && !isVerifiedAuthentic;

  return (
    <div>
      <div className="session-breadcrumb">
        <span className="status-badge is-emerald">
          <CheckCircle2 size={15} aria-hidden="true" />
          Session Complete · Instant Settlement Verified
        </span>

        <ol className="step-track" aria-label="Session progress">
          <li className="step-pill is-done">1. Select Expert</li>
          <li className="step-pill is-done">2. Deposit Confirmed</li>
          <li className="step-pill is-done">3. Live Meter</li>
          <li className="step-pill is-current">4. Instant Receipt</li>
        </ol>
      </div>

      <div className="receipt-grid">
        {/* LEFT — ITEMIZED SETTLEMENT RECEIPT */}
        <section className="surface-card" aria-labelledby="receipt-heading">
          <div className="receipt-banner">
            <div className="refund-icon-badge" aria-hidden="true">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <h1 className="card-title" id="receipt-heading" tabIndex={-1}>
                Instant Settlement Receipt
              </h1>
              <p className="card-subtitle">
                {session.expert.name} ({session.expert.role}) · Settled directly in{" "}
                <strong className="tabular">{Math.round(receipt.avgSettlementMs || 68)}ms</strong>{" "}
                average
              </p>
            </div>
          </div>

          <dl className="terms-list tabular">
            <div className="term-row">
              <dt className="term-label">Total Session Duration</dt>
              <dd className="term-value">{formatDurationClock(receipt.durationSec)}</dd>
            </div>
            <div className="term-row">
              <dt className="term-label">Opening Deposit Settled</dt>
              <dd className="term-value">
                {formatUsd(receipt.openingHoldUsd)} ({formatCkb(receipt.openingHoldCkb)})
              </dd>
            </div>
            <div className="term-row">
              <dt className="term-label">
                Live 30s Slices ({receipt.streamingSlicesCount} ×{" "}
                {formatUsd(session.rateUsdPerSlice)})
              </dt>
              <dd className="term-value">
                {formatUsd(receipt.streamingUsd)} ({formatCkb(receipt.streamingCkb)})
              </dd>
            </div>
            <div className="term-row">
              <dt className="term-label">Platform Fee &amp; Custody</dt>
              <dd className="term-value is-emerald">$0.00 · 0% Platform Custody</dd>
            </div>
            <div className="term-row">
              <dt className="term-label">Total Paid</dt>
              <dd className="term-value">
                {formatUsd(receipt.totalPaidUsd)} ({formatCkb(receipt.totalPaidCkb)})
              </dd>
            </div>
          </dl>

          <div className="receipt-total-highlight tabular">
            <div>
              <span className="receipt-total-label">Expert Net Instant Earnings</span>
              <span className="receipt-total-sub">
                0-Day Wait · 100% available immediately · $0 minimum withdrawal
              </span>
            </div>
            <span className="receipt-total-amount">
              {formatUsd(receipt.expertInstantNetUsd)}
            </span>
          </div>

          <div className="lobby-actions-stack">
            <div className="action-row">
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: "1 1 180px" }}
                onClick={onBookAnother}
              >
                Book Another Session
              </button>

              {activeMode === "sandbox_verified_proof" && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ flex: "1 1 180px" }}
                  disabled={busyAction === "reset"}
                  onClick={onResetSandbox}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  {busyAction === "reset" ? "Resetting..." : "Reset Sandbox Budget"}
                </button>
              )}
            </div>

            <a
              href={receipt.pudgeExplorerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-full"
            >
              Verify Channel on CKB Pudge Explorer
              <ExternalLink size={15} aria-hidden="true" />
            </a>
          </div>
        </section>

        {/* RIGHT — BRI / MDI UNIT-ECONOMICS & SEA IMPACT CARD */}
        <section className="surface-card" aria-labelledby="economics-heading">
          <div className="surface-card-header">
            <div>
              <h2 className="card-title" id="economics-heading">
                Unit Economics Comparison
              </h2>
              <p className="card-subtitle">
                How direct 30-second settlement compresses cross-border tutor &amp; mentor fees.
              </p>
            </div>
            <span className="status-badge is-emerald">Verified Instant Rail</span>
          </div>

          <div className="econ-stack tabular">
            {/* Bar 1: PulseDesk */}
            <div className="econ-item">
              <div className="econ-item-head">
                <span className="econ-item-name">PulseDesk on Fiber (Direct)</span>
                <span className="econ-item-metric is-emerald">
                  100% Kept · {formatUsd(econ.pulsedesk.expertNetUsd)}
                </span>
              </div>
              <div
                className="econ-bar-track"
                role="img"
                aria-label="PulseDesk 100 percent expert net earnings"
              >
                <div className="econ-bar-fill is-emerald" style={{ width: "100%" }} />
              </div>
              <p className="econ-item-note">
                0% platform custody · &lt;200ms instant payout · Instant 100% auto-refund on
                no-show.
              </p>
            </div>

            {/* Bar 2: Preply / Codementor */}
            <div className="econ-item">
              <div className="econ-item-head">
                <span className="econ-item-name">Traditional (Preply / Codementor)</span>
                <span className="econ-item-metric">
                  {traditionalKeptPct}% Kept · -{formatUsd(econ.traditionalPlatform.platformFeeUsd)}{" "}
                  lost
                </span>
              </div>
              <div
                className="econ-bar-track"
                role="img"
                aria-label={`Traditional platforms keep ${traditionalKeptPct} percent and take ${traditionalFeePct} percent commission`}
              >
                <div
                  className="econ-bar-fill is-slate"
                  style={{ width: `${traditionalKeptPct}%` }}
                />
                <div className="econ-bar-fill is-loss" style={{ width: `${traditionalFeePct}%` }} />
              </div>
              <p className="econ-item-note">
                28% average cut (18%–33% commission + FX fees) · 7–14 day payout delay · $50
                minimum withdrawal.
              </p>
            </div>

            {/* Bar 3: Stripe per-30s micro-billing floor */}
            <div className="econ-item">
              <div className="econ-item-head">
                <span className="econ-item-name">Card Rails (Stripe $0.30 + 2.9%)</span>
                <span className="econ-item-metric is-danger">
                  {econ.stripeMicroBilling.perSliceEffectiveFeePct.toFixed(1)}% Fee Loss / Slice
                </span>
              </div>
              <div
                className="econ-bar-track"
                role="img"
                aria-label={`Card billing loses ${econ.stripeMicroBilling.perSliceEffectiveFeePct.toFixed(1)} percent per 30 second slice`}
              >
                <div className="econ-bar-fill is-slate" style={{ width: `${stripeKeptPct}%` }} />
                <div className="econ-bar-fill is-loss" style={{ width: `${stripeFeePct}%` }} />
              </div>
              <p className="econ-item-note">
                Charging {formatUsd(session.rateUsdPerSlice)} every 30s on cards burns{" "}
                {formatUsd(econ.stripeMicroBilling.perSliceFeeUsd)} per slice — economically
                impossible on card rails.
              </p>
            </div>
          </div>

          <div className="sea-impact-callout tabular">
            <div>
              <span className="impact-stat-label">Expert Saved on This Session</span>
              <span className="impact-stat-value">
                +{formatUsd(econ.traditionalPlatform.expertSavingsOnPulseDeskUsd)}
              </span>
              <span className="impact-stat-note">vs 28% incumbent take-rate</span>
            </div>
            <div>
              <span className="impact-stat-label">Annualized SEA Expert Gain</span>
              <span className="impact-stat-value">+$900 / yr</span>
              <span className="impact-stat-note">12 hrs/mo × $25/hr · 0-day payout wait</span>
            </div>
          </div>
        </section>

        {/* FULL-WIDTH BOTTOM — VERIFIED PORTABLE INCOME CERTIFICATE */}
        {portableReceipt && (
          <section
            className="surface-card portable-cert-card"
            aria-labelledby="portable-cert-heading"
          >
            <div className="portable-cert-header">
              <div className="portable-cert-title-wrap">
                <div className="trust-icon-wrap" aria-hidden="true">
                  <FileCheck2 size={20} />
                </div>
                <div>
                  <h2 className="card-title" id="portable-cert-heading">
                    Portable Income Certificate — Signed &amp; Verifiable
                  </h2>
                  <p className="card-subtitle">
                    Experts keep tamper-proof earnings records for visas, leases, or loans — never
                    locked inside a marketplace.
                  </p>
                </div>
              </div>

              <span
                className={`status-badge ${
                  isTamperBlocked ? "is-danger" : "is-emerald"
                }`}
              >
                {isVerifiedAuthentic ? (
                  <>
                    <ShieldCheck size={14} aria-hidden="true" />
                    Authentic · {passedChecksCount}/{totalChecksCount} Passed
                  </>
                ) : isTamperBlocked ? (
                  <>
                    <ShieldAlert size={14} aria-hidden="true" />
                    Tamper Blocked
                  </>
                ) : (
                  <>
                    <ShieldCheck size={14} aria-hidden="true" />
                    Signed · Ready to Verify
                  </>
                )}
              </span>
            </div>

            <dl className="cert-facts-grid tabular">
              <div className="cert-fact-cell">
                <dt className="metric-cell-label">Certificate Holder</dt>
                <dd className="cert-fact-value">{portableReceipt.expertName}</dd>
              </div>
              <div className="cert-fact-cell">
                <dt className="metric-cell-label">Signed Net Earnings</dt>
                <dd className="cert-fact-value is-emerald">
                  {formatUsd(portableReceipt.totalUsd)} ({formatCkb(portableReceipt.totalCkb)})
                </dd>
              </div>
              <div className="cert-fact-cell">
                <dt className="metric-cell-label">Settlement Rail</dt>
                <dd className="cert-fact-value">
                  {formatRailModeLabel(portableReceipt.railMode)}
                </dd>
              </div>
              <div className="cert-fact-cell">
                <dt className="metric-cell-label">Issued At</dt>
                <dd className="cert-fact-value">{formatTimestamp(portableReceipt.settledAt)}</dd>
              </div>
            </dl>

            <div className="cert-actions-row">
              <button
                type="button"
                className="btn btn-emerald btn-compact"
                disabled={verifyingAction !== null}
                onClick={handleVerifyAuthentic}
              >
                <ShieldCheck size={15} aria-hidden="true" />
                {verifyingAction === "authentic" ? "Verifying..." : "Verify Authenticity"}
              </button>

              <button
                type="button"
                className="btn btn-danger-outline btn-compact"
                disabled={verifyingAction !== null}
                onClick={handleTestTamper}
              >
                <ShieldAlert size={15} aria-hidden="true" />
                {verifyingAction === "tamper"
                  ? "Testing Tamper..."
                  : "Test Tamper Detection (+$0.01)"}
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={handleDownloadJson}
              >
                {downloaded ? (
                  <Check size={15} aria-hidden="true" />
                ) : (
                  <Download size={15} aria-hidden="true" />
                )}
                {downloaded ? "Downloaded JSON" : "Download Certificate JSON"}
              </button>
            </div>

            {verifyError && (
              <div className="cert-verify-banner is-danger" role="alert">
                <ShieldAlert size={19} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <p className="cert-verify-title">Verification request failed</p>
                  <p className="cert-verify-desc">{verifyError}</p>
                </div>
              </div>
            )}

            {verification && (
              <div
                className={`cert-verify-banner ${
                  isVerifiedAuthentic ? "is-emerald" : "is-danger"
                }`}
                role={isVerifiedAuthentic ? "status" : "alert"}
                aria-live={isVerifiedAuthentic ? "polite" : "assertive"}
              >
                {isVerifiedAuthentic ? (
                  <ShieldCheck
                    size={20}
                    aria-hidden="true"
                    style={{ flexShrink: 0, marginTop: 2 }}
                  />
                ) : (
                  <ShieldAlert
                    size={20}
                    aria-hidden="true"
                    style={{ flexShrink: 0, marginTop: 2 }}
                  />
                )}

                <div className="cert-verify-body">
                  <p className="cert-verify-title">
                    {isVerifiedAuthentic
                      ? `Authentic · Tamper-Free · ${passedChecksCount}/${totalChecksCount} Cryptographic Checks Passed`
                      : "Tamper Detected! Signature Rejected — Modified Earnings Blocked"}
                  </p>
                  <p className="cert-verify-desc">
                    {isVerifiedAuthentic ? (
                      <>
                        Rail mode:{" "}
                        <strong>
                          {formatRailModeLabel(
                            verification.result.railMode ?? portableReceipt.railMode,
                          )}
                        </strong>{" "}
                        · Verified {formatTimestamp(verification.result.verifiedAt)} · Original
                        signed earnings ({formatUsd(portableReceipt.totalUsd)}) confirmed intact.
                      </>
                    ) : verification.kind === "tamper" ? (
                      <>
                        Simulated +$0.01 edit ({formatUsd(portableReceipt.totalUsd)} →{" "}
                        {formatUsd(verification.attemptedUsd)}) immediately invalidated the digital
                        signature ({passedChecksCount}/{totalChecksCount} checks passed). Modified
                        earnings cannot pass verification.
                      </>
                    ) : (
                      <>
                        Certificate failed cryptographic verification ({passedChecksCount}/
                        {totalChecksCount} checks passed). Do not accept altered records.
                      </>
                    )}
                  </p>

                  <ul className="cert-checks-list" aria-label="Verification check summary">
                    {verification.result.checks.map((check) => (
                      <li
                        key={check.id}
                        className={`cert-check-pill ${check.passed ? "is-pass" : "is-fail"}`}
                      >
                        {check.passed ? (
                          <CheckCircle2 size={13} aria-hidden="true" />
                        ) : (
                          <XCircle size={13} aria-hidden="true" />
                        )}
                        <span>{CONSUMER_CHECK_LABELS[check.id]}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            <details
              className="cert-proof-details"
              open={proofDetailsOpen}
              onToggle={(event) => setProofDetailsOpen(event.currentTarget.open)}
            >
              <summary className="cert-proof-summary">Inspect Signature &amp; Hash</summary>

              {proofDetailsOpen && (
                <div className="cert-proof-content">
                  <div className="kv-grid">
                    <div className="kv-row">
                      <span className="kv-label">
                        Schema &amp; Signature Algorithm ({portableReceipt.receiptVersion})
                      </span>
                      <div className="kv-mono-row">
                        <span className="kv-mono">
                          {portableReceipt.signatureAlgorithm} · {portableReceipt.settlementAsset} ·{" "}
                          {portableReceipt.railMode} · {portableReceipt.slicePaymentHashes.length}{" "}
                          settled slices
                        </span>
                      </div>
                    </div>

                    <div className="kv-row">
                      <span className="kv-label">SHA-256 Canonical Payload Hash</span>
                      <div className="kv-mono-row">
                        <span className="kv-mono">{portableReceipt.sha256PayloadHash}</span>
                        <button
                          type="button"
                          className="copy-icon-btn"
                          onClick={() =>
                            handleCopy(
                              "payloadHash",
                              "Payload hash",
                              portableReceipt.sha256PayloadHash,
                            )
                          }
                        >
                          {copiedKey === "payloadHash" ? <Check size={13} /> : <Copy size={13} />}
                          {copiedKey === "payloadHash" ? "Copied" : "Copy"}
                        </button>
                      </div>
                    </div>

                    <div className="kv-row">
                      <span className="kv-label">Issuer Public Key (Ed25519 · 32 bytes)</span>
                      <div className="kv-mono-row">
                        <span className="kv-mono">{portableReceipt.issuerPublicKeyHex}</span>
                        <button
                          type="button"
                          className="copy-icon-btn"
                          onClick={() =>
                            handleCopy(
                              "issuerPub",
                              "Issuer public key",
                              portableReceipt.issuerPublicKeyHex,
                            )
                          }
                        >
                          {copiedKey === "issuerPub" ? <Check size={13} /> : <Copy size={13} />}
                          {copiedKey === "issuerPub" ? "Copied" : "Copy"}
                        </button>
                      </div>
                    </div>

                    <div className="kv-row">
                      <span className="kv-label">Ed25519 Signature (64 bytes)</span>
                      <div className="kv-mono-row">
                        <span className="kv-mono">{portableReceipt.signatureHex}</span>
                        <button
                          type="button"
                          className="copy-icon-btn"
                          onClick={() =>
                            handleCopy("signature", "Ed25519 signature", portableReceipt.signatureHex)
                          }
                        >
                          {copiedKey === "signature" ? <Check size={13} /> : <Copy size={13} />}
                          {copiedKey === "signature" ? "Copied" : "Copy"}
                        </button>
                      </div>
                    </div>

                    <div className="kv-row">
                      <span className="kv-label">On-Chain Funding TX &amp; Opening Hold Proof</span>
                      <div className="kv-mono-row">
                        <span className="kv-mono">
                          tx: {truncateMiddle(portableReceipt.fundingTxHash, 14, 10)} · hash:{" "}
                          {truncateMiddle(portableReceipt.openingHoldPaymentHash, 12, 8)} · preimage:{" "}
                          {truncateMiddle(portableReceipt.openingHoldPreimage, 12, 8)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {verification && (
                    <div className="cert-raw-checks">
                      <p className="kv-label" style={{ margin: "12px 0 6px" }}>
                        Independent Verifier Diagnostic Output (POST /api/receipts/verify)
                      </p>
                      <ul className="cert-raw-check-list">
                        {verification.result.checks.map((check) => (
                          <li key={check.id} className="cert-raw-check-item">
                            <span
                              className={`cert-raw-status ${check.passed ? "is-pass" : "is-fail"}`}
                            >
                              {check.passed ? "PASS" : "FAIL"}
                            </span>
                            <span className="cert-raw-detail">
                              <strong>{check.label}:</strong> {check.detail}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </details>

            <span className="sr-only" role="status" aria-live="polite">
              {liveAnnouncement}
            </span>
          </section>
        )}
      </div>
    </div>
  );
}
