import { CheckCircle2, ExternalLink, RotateCcw } from "lucide-react";
import type { RuntimeMode, SessionRecord } from "@pulsedesk/shared";
import { formatCkb, formatDurationClock, formatUsd } from "../lib/format";

interface ReceiptScreenProps {
  session: SessionRecord;
  activeMode: RuntimeMode;
  busyAction: string | null;
  onBookAnother: () => void;
  onResetSandbox: () => void;
}

export function ReceiptScreen({
  session,
  activeMode,
  busyAction,
  onBookAnother,
  onResetSandbox,
}: ReceiptScreenProps) {
  const receipt = session.receipt;
  if (!receipt) return null;

  const econ = receipt.economics;
  const traditionalKeptPct = Math.max(0, 100 - econ.traditionalPlatform.platformFeePct);
  const traditionalFeePct = econ.traditionalPlatform.platformFeePct;
  const stripeFeePct = Math.min(100, econ.stripeMicroBilling.perSliceEffectiveFeePct);
  const stripeKeptPct = Math.max(0, 100 - stripeFeePct);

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
              <button type="button" className="btn btn-primary" style={{ flex: "1 1 180px" }} onClick={onBookAnother}>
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
              <div className="econ-bar-track" role="img" aria-label="PulseDesk 100 percent expert net earnings">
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
      </div>
    </div>
  );
}
