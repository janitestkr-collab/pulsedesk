import { useEffect, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Lock,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { SessionRecord } from "@pulsedesk/shared";
import { formatCkb, formatDurationClock, formatShortSeconds, formatUsd } from "../lib/format";

interface HoldLobbyScreenProps {
  session: SessionRecord;
  busyAction: string | null;
  onLockHold: () => void;
  onCancelHold: () => void;
  onJoinStart: () => void;
  onBackToDesk: () => void;
  onOpenInspector: () => void;
}

export function HoldLobbyScreen({
  session,
  busyAction,
  onLockHold,
  onCancelHold,
  onJoinStart,
  onBackToDesk,
  onOpenInspector,
}: HoldLobbyScreenProps) {
  const holdWindow = session.expert.holdWindowSeconds || 120;
  const [remainingSec, setRemainingSec] = useState<number>(holdWindow);

  useEffect(() => {
    if (session.state !== "HOLD_LOCKED" || !session.holdExpiresAt) {
      setRemainingSec(holdWindow);
      return;
    }

    const computeRemaining = () => {
      const diffMs = Date.parse(session.holdExpiresAt!) - Date.now();
      return Math.max(0, Math.ceil(diffMs / 1000));
    };

    setRemainingSec(computeRemaining());
    const interval = window.setInterval(() => {
      setRemainingSec(computeRemaining());
    }, 500);

    return () => window.clearInterval(interval);
  }, [session.state, session.holdExpiresAt, holdWindow]);

  const channel = session.channel;
  const totalCap = Math.max(
    1,
    channel.localBalanceCkb + channel.offeredTlcBalanceCkb + channel.remoteBalanceCkb,
  );
  const availPct = Math.max(4, (channel.localBalanceCkb / totalCap) * 100);
  const heldPct =
    channel.offeredTlcBalanceCkb > 0
      ? Math.max(5, (channel.offeredTlcBalanceCkb / totalCap) * 100)
      : 0;
  const earnedPct =
    channel.remoteBalanceCkb > 0 ? Math.max(4, (channel.remoteBalanceCkb / totalCap) * 100) : 0;

  return (
    <div className="lobby-shell">
      <div className="session-breadcrumb">
        <button type="button" className="back-link-btn" onClick={onBackToDesk}>
          <ArrowLeft size={16} aria-hidden="true" />
          Back to Experts
        </button>

        <ol className="step-track" aria-label="Session progress">
          <li className="step-pill is-done">1. Select Expert</li>
          <li
            className={`step-pill ${
              session.state === "CANCELLED_REFUNDED" ? "is-done" : "is-current"
            }`}
          >
            2. Protected Deposit
          </li>
          <li className="step-pill">3. Live Meter</li>
          <li className="step-pill">4. Instant Receipt</li>
        </ol>
      </div>

      {/* STATE C — CANCELLED & 100% INSTANT AUTO-REFUND */}
      {session.state === "CANCELLED_REFUNDED" && session.receipt ? (
        <section className="refund-card" aria-labelledby="refund-heading">
          <div className="refund-card-banner">
            <div className="refund-icon-badge" aria-hidden="true">
              <CheckCircle2 size={26} />
            </div>
            <div>
              <h1 className="refund-title" id="refund-heading" tabIndex={-1}>
                100% Refunded Instantly ({formatShortSeconds(session.receipt.holdActionLatencyMs)} ·
                $0 Fee)
              </h1>
              <p className="refund-subtitle">
                Your protected deposit for {session.expert.name} was automatically released back to
                your session budget. Zero support tickets, zero platform holdback.
              </p>
            </div>
          </div>

          <div className="refund-body">
            <div className="refund-stats-grid tabular">
              <div className="metric-cell">
                <span className="metric-cell-label">Returned to Budget</span>
                <span className="metric-cell-value is-emerald">
                  {formatUsd(session.receipt.refundedUsd)}
                </span>
              </div>
              <div className="metric-cell">
                <span className="metric-cell-label">Refund Speed</span>
                <span className="metric-cell-value">
                  {formatShortSeconds(session.receipt.holdActionLatencyMs)}
                </span>
              </div>
              <div className="metric-cell">
                <span className="metric-cell-label">Fee Deducted</span>
                <span className="metric-cell-value is-emerald">$0.00</span>
              </div>
              <div className="metric-cell">
                <span className="metric-cell-label">Your Restored Budget</span>
                <span className="metric-cell-value">{formatUsd(channel.localBalanceUsd)}</span>
              </div>
            </div>

            <dl className="terms-list">
              <div className="term-row">
                <dt className="term-label">Expert</dt>
                <dd className="term-value">
                  {session.expert.name} · {session.expert.role}
                </dd>
              </div>
              <div className="term-row">
                <dt className="term-label">Protected Deposit Released</dt>
                <dd className="term-value tabular">
                  {formatUsd(session.receipt.refundedUsd)} ({formatCkb(session.receipt.refundedCkb)}
                  )
                </dd>
              </div>
              <div className="term-row">
                <dt className="term-label">Support Ticket Needed</dt>
                <dd className="term-value is-emerald">None — automatic instant reversal</dd>
              </div>
            </dl>

            <div className="action-row">
              <button type="button" className="btn btn-primary" onClick={onBackToDesk}>
                Book Another Session
              </button>
              <button type="button" className="btn btn-secondary" onClick={onOpenInspector}>
                <Sparkles size={16} aria-hidden="true" />
                Inspect Refund Proof
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {/* STATE B — DEPOSIT PROTECTED & WAITING FOR EXPERT */}
      {session.state === "HOLD_LOCKED" ? (
        <div>
          <section className="hold-shield-panel" aria-labelledby="hold-shield-heading">
            <div className="hold-shield-top">
              <div className="hold-shield-heading-wrap">
                <div className="hold-shield-icon" aria-hidden="true">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <h1 className="hold-shield-title" id="hold-shield-heading" tabIndex={-1}>
                    Deposit Protected — Waiting for {session.expert.name} to Join
                  </h1>
                  <p className="hold-shield-desc">
                    <strong>{formatUsd(session.openingHoldUsd)}</strong> is safely held —{" "}
                    <strong>not charged yet</strong>. It only settles if both sides join live.
                    Cancel anytime in the protection window for an instant 100% auto-refund.
                  </p>
                </div>
              </div>

              <div className="hold-countdown-box tabular" aria-live="off">
                <span className="hold-countdown-label">2-Min Protection Window</span>
                <span className="hold-countdown-clock">{formatDurationClock(remainingSec)}</span>
              </div>
            </div>

            <progress
              className="hold-progress"
              max={holdWindow}
              value={remainingSec}
              aria-label="Remaining 2-minute protection window"
            />

            <div className="budget-viz">
              <div className="budget-viz-header">
                <span>Live Session Budget Allocation (Held, Not Spent)</span>
                <span className="tabular">
                  Platform Custody: <strong>$0.00</strong>
                </span>
              </div>

              <div className="stacked-bar" role="img" aria-label="Session budget allocation bar">
                <div className="stacked-seg-available" style={{ width: `${availPct}%` }} />
                {heldPct > 0 && (
                  <div className="stacked-seg-held" style={{ width: `${heldPct}%` }} />
                )}
                {earnedPct > 0 && (
                  <div className="stacked-seg-earned" style={{ width: `${earnedPct}%` }} />
                )}
              </div>

              <div className="budget-legend tabular">
                <div className="budget-legend-item">
                  <span className="legend-label">
                    <span className="legend-swatch" style={{ background: "#334155" }} />
                    Your Session Budget
                  </span>
                  <span className="legend-value">
                    {formatUsd(channel.localBalanceUsd)} ({formatCkb(channel.localBalanceCkb)})
                  </span>
                </div>
                <div className="budget-legend-item">
                  <span className="legend-label">
                    <span className="legend-swatch" style={{ background: "#D97706" }} />
                    Protected Deposit Held
                  </span>
                  <span className="legend-value">
                    {formatUsd(session.openingHoldUsd)} ({formatCkb(channel.offeredTlcBalanceCkb)})
                  </span>
                </div>
                <div className="budget-legend-item">
                  <span className="legend-label">
                    <span className="legend-swatch" style={{ background: "#047857" }} />
                    Expert Instant Earnings
                  </span>
                  <span className="legend-value">
                    {formatUsd(channel.remoteBalanceUsd)} ({formatCkb(channel.remoteBalanceCkb)})
                  </span>
                </div>
              </div>
            </div>
          </section>

          <div className="lobby-grid">
            <section className="surface-card" aria-labelledby="lobby-actions-heading">
              <div className="surface-card-header">
                <div>
                  <h2 className="card-title" id="lobby-actions-heading">
                    Live Session Actions
                  </h2>
                  <p className="card-subtitle">
                    Test either the live session start or the instant no-show auto-refund path.
                  </p>
                </div>
                <span className="status-badge is-amber">
                  <Clock size={14} aria-hidden="true" />
                  Protected Deposit Held
                </span>
              </div>

              <div className="lobby-actions-stack">
                <button
                  type="button"
                  className="btn btn-emerald btn-full"
                  disabled={busyAction !== null}
                  onClick={onJoinStart}
                >
                  <Play size={16} aria-hidden="true" />
                  {busyAction === "join"
                    ? "Confirming Expert Join..."
                    : "Join as Expert & Start Live Session"}
                </button>
                <p className="helper-note">
                  Solo testing control: simulates {session.expert.name} joining the live desk,
                  settles the {formatUsd(session.openingHoldUsd)} opening block in &lt;200ms, and
                  starts the live pay-per-30s meter.
                </p>

                <button
                  type="button"
                  className="btn btn-amber-outline btn-full"
                  disabled={busyAction !== null}
                  onClick={onCancelHold}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  {busyAction === "cancel"
                    ? "Releasing 100% Auto-Refund..."
                    : "Cancel — No-Show / Not a Fit (100% Instant Refund)"}
                </button>
                <p className="helper-note">
                  Instant 100% Auto-Refund · 0.1s: cancels the protected deposit with $0 fee and
                  immediately restores {formatUsd(session.openingHoldUsd)} to your budget.
                </p>
              </div>
            </section>

            <section className="surface-card" aria-labelledby="hold-terms-heading">
              <h2 className="card-title" id="hold-terms-heading">
                Reserved Desk Details
              </h2>
              <p className="card-subtitle">
                {session.expert.name} · {session.expert.location}
              </p>

              <dl className="terms-list" style={{ marginTop: 16 }}>
                <div className="term-row">
                  <dt className="term-label">Opening Protected Hold</dt>
                  <dd className="term-value tabular">
                    {formatUsd(session.openingHoldUsd)} ({formatCkb(session.openingHoldCkb)})
                  </dd>
                </div>
                <div className="term-row">
                  <dt className="term-label">Live Usage Meter</dt>
                  <dd className="term-value tabular">
                    {formatUsd(session.rateUsdPerSlice)} / 30s
                  </dd>
                </div>
                <div className="term-row">
                  <dt className="term-label">Platform Custody</dt>
                  <dd className="term-value is-emerald">$0.00 (Direct peer-to-peer)</dd>
                </div>
                <div className="term-row">
                  <dt className="term-label">No-Show Guarantee</dt>
                  <dd className="term-value is-emerald">100% instant auto-refund</dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      ) : null}

      {/* STATE A — IDLE (LOCK OPENING PROTECTED DEPOSIT) */}
      {session.state === "IDLE" ? (
        <div className="lobby-grid">
          <section className="surface-card" aria-labelledby="lock-deposit-heading">
            <div className="surface-card-header">
              <div>
                <h1 className="card-title" id="lock-deposit-heading" tabIndex={-1}>
                  Reserve Desk with {session.expert.name}
                </h1>
                <p className="card-subtitle">
                  {session.expert.role} · {session.expert.location}
                </p>
              </div>
              <span className="status-badge is-neutral">Step 2 of 4 · Ready</span>
            </div>

            <dl className="terms-list tabular">
              <div className="term-row">
                <dt className="term-label">Opening Protected Hold</dt>
                <dd className="term-value">
                  {formatUsd(session.openingHoldUsd)} ({formatCkb(session.openingHoldCkb)})
                </dd>
              </div>
              <div className="term-row">
                <dt className="term-label">Rate per 30 Seconds</dt>
                <dd className="term-value">
                  {formatUsd(session.rateUsdPerSlice)} / 30s ({formatCkb(session.rateCkbPerSlice)})
                </dd>
              </div>
              <div className="term-row">
                <dt className="term-label">No-Show Protection Window</dt>
                <dd className="term-value">2 minutes · Instant 100% auto-refund</dd>
              </div>
              <div className="term-row">
                <dt className="term-label">Platform Custody</dt>
                <dd className="term-value is-emerald">$0.00</dd>
              </div>
            </dl>

            <button
              type="button"
              className="btn btn-primary btn-full"
              disabled={busyAction !== null}
              onClick={onLockHold}
            >
              <Lock size={16} aria-hidden="true" />
              {busyAction === "lock"
                ? "Locking Protected Deposit..."
                : `Lock Protected Deposit (${formatUsd(session.openingHoldUsd)})`}
            </button>
          </section>

          <aside className="surface-card" aria-labelledby="how-hold-works-heading">
            <h2 className="card-title" id="how-hold-works-heading">
              How Protected Deposits Work
            </h2>
            <p className="card-subtitle" style={{ marginBottom: 16 }}>
              Built so neither learner nor expert ever risks wasted time or stuck funds.
            </p>
            <dl className="terms-list">
              <div className="term-row">
                <dt className="term-label">1. Held, Not Spent</dt>
                <dd className="term-value">Reserved until expert joins</dd>
              </div>
              <div className="term-row">
                <dt className="term-label">2. Instant Auto-Refund</dt>
                <dd className="term-value is-emerald">100% back in ~0.1s, $0 fee</dd>
              </div>
              <div className="term-row">
                <dt className="term-label">3. Exact-Second Billing</dt>
                <dd className="term-value">End anytime with zero overage</dd>
              </div>
            </dl>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
