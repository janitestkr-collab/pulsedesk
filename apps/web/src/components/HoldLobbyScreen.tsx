import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Clock3, ShieldCheck } from "lucide-react";
import type { SessionRecord } from "@pulsedesk/shared";
import { clock, usd } from "../lib/format";
import { Avatar } from "./DiscoveryScreen";

interface Props {
  session: SessionRecord;
  deadline: number;
  busy: string | null;
  onBack: () => void;
  onHold: (maxSlices?: number) => void;
  onCancel: () => void;
  onStart: () => void;
}

const CAP_MINUTES = [1, 3, 5, 10] as const;

export function HoldLobbyScreen({ session, deadline, busy, onBack, onHold, onCancel, onStart }: Props) {
  const { expert, openingHoldUsd: fee, rateUsdPerSlice: rate } = session;
  const held = session.state === "HOLD_LOCKED";
  const [limit, setLimit] = useState(0);
  const amount = (steps: number) => usd(fee + steps * rate);
  const [now, setNow] = useState(() => performance.now());
  const left = Math.min(expert.holdWindowSeconds, Math.max(0, Math.ceil((deadline - now) / 1000)));
  const released = useRef(false);

  useEffect(() => {
    if (!held) return;
    setNow(performance.now());
    const timer = window.setInterval(() => setNow(performance.now()), 300);
    return () => window.clearInterval(timer);
  }, [held]);

  useEffect(() => {
    if (held && left === 0 && !released.current && !busy) {
      released.current = true;
      onCancel();
    }
  }, [held, left, busy, onCancel]);

  return <section className="narrow stage-enter" data-screen={held ? "waiting" : "review"}>
    {!held && <button className="plain back" onClick={onBack} disabled={!!busy}><ArrowLeft aria-hidden="true" /> Back to experts</button>}
    <div className="sheet">
      <div className="identity">
        <Avatar expert={expert} />
        <div className="identity-meta">
          <div className="profile-head">
            <strong>{expert.name}</strong>
            <span className="live-pill"><span className="live-dot" aria-hidden="true" />Live 1:1</span>
          </div>
          <p>{expert.role}</p>
        </div>
      </div>

      <h1>{held ? (left > 0 ? "Your spot is reserved" : "The reservation expired") : "Review your session"}</h1>

      {held ? <>
        <div className="countdown">
          <Clock3 aria-hidden="true" />
          <strong role="timer">{clock(left)}</strong>
          <span>left to join</span>
        </div>
        <p className="lead-copy">{usd(fee)} is on hold. Join to pay the opening fee, or cancel for a full refund (<strong className="emerald">$0 no-show fee</strong>).</p>
        <p className="muted">Keep this tab open. At zero we’ll request a refund. Wait for confirmation before leaving.</p>
      </> : <>
        <p className="lead-copy">We’ll hold {usd(fee)} for {expert.holdWindowSeconds / 60} minutes. Cancel before joining for a <strong className="emerald">$0 no-show fee</strong>.</p>
        <dl className="breakdown">
          <div><dt>Opening fee</dt><dd>{usd(fee)}</dd></div>
          <div><dt>Each full 30 seconds</dt><dd>{usd(rate)}</dd></div>
          <div className="total"><dt>{limit ? "Maximum total" : "Example for 1 minute"}</dt>
            <dd aria-live="polite">{amount(limit || 2)}</dd></div>
        </dl>
        <div className="cap-picker">
          <label className="limit">Stop billing after
            <select disabled={!!busy} value={limit} onChange={e => setLimit(Number(e.target.value))}>
              <option value="0">I’ll stop the timer myself</option>
              {CAP_MINUTES.map(minutes => <option key={minutes} value={minutes * 2}>
                {minutes} {minutes === 1 ? "minute" : "minutes"} / {amount(minutes * 2)} maximum
              </option>)}
            </select>
          </label>
          <div className="cap-pills" role="group" aria-label="Quick cap presets">
            {CAP_MINUTES.map(minutes => {
              const slices = minutes * 2;
              const selected = limit === slices;
              return <button
                key={minutes}
                type="button"
                className={selected ? "cap-pill selected" : "cap-pill"}
                disabled={!!busy}
                aria-pressed={selected}
                onClick={() => setLimit(selected ? 0 : slices)}
              >
                {selected ? `${minutes} min · ${amount(slices)}` : `${minutes} min`}
              </button>;
            })}
          </div>
        </div>
        <p className="assurance"><ShieldCheck aria-hidden="true" /><span>Your deposit covers the opening fee. You pay it once.</span></p>
      </>}

      {held ? <div className="hold-actions">
        <button className="primary wide" onClick={onStart} disabled={!!busy || !(left > 0)}>
          {busy === "start" ? "Joining…" : "Join demo for " + usd(fee)}
        </button>
        <p className="center muted">Then {usd(rate)} for each full 30 seconds.
          {session.maxSlices && " Billing stops at " + amount(session.maxSlices) + "."}</p>
        <button className="secondary wide" onClick={onCancel} disabled={!!busy}>
          {busy === "cancel" ? "Releasing deposit…" : "Cancel and refund " + usd(fee)}
        </button>
      </div> : <button className="primary wide" onClick={() => onHold(limit || undefined)} disabled={!!busy}>
        {busy === "hold" ? "Reserving…" : "Reserve with " + usd(fee)}
      </button>}
    </div>
  </section>;
}
