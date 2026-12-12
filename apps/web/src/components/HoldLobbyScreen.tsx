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

  return <section className="narrow" data-screen={held ? "waiting" : "review"}>
    {!held && <button className="plain back" onClick={onBack} disabled={!!busy}><ArrowLeft aria-hidden="true" /> Back to experts</button>}
    <div className="sheet">
      <div className="identity"><Avatar expert={expert} /><div><strong>{expert.name}</strong><p>{expert.role}</p></div></div>
      <h1>{held ? (left > 0 ? "Your spot is reserved" : "The reservation expired") : "Review your session"}</h1>
      {held ? <>
        <div className="countdown"><Clock3 aria-hidden="true"/><strong role="timer">{clock(left)}</strong> left to join</div>
        <p>{usd(fee)} is on hold. Join to pay the opening fee, or cancel for a full refund.</p>
        <p className="muted">Keep this tab open. At zero we’ll request a refund. Wait for confirmation before leaving.</p>
      </> : <>
        <p>We’ll hold {usd(fee)} for {expert.holdWindowSeconds / 60} minutes. Cancel for free before you join.</p>
        <dl className="breakdown">
          <div><dt>Opening fee</dt><dd>{usd(fee)}</dd></div>
          <div><dt>Each full 30 seconds</dt><dd>{usd(rate)}</dd></div>
          <div className="total"><dt>{limit ? "Maximum total" : "Example for 1 minute"}</dt>
            <dd aria-live="polite">{amount(limit || 2)}</dd></div>
        </dl>
        <label className="limit">Stop billing after
          <select disabled={!!busy} value={limit} onChange={e => setLimit(Number(e.target.value))}>
            <option value="0">I’ll stop the timer myself</option>
            {[1, 3, 5, 10].map(minutes => <option key={minutes} value={minutes * 2}>
              {minutes} {minutes === 1 ? "minute" : "minutes"} / {amount(minutes * 2)} maximum
            </option>)}
          </select>
        </label>
        <p className="assurance"><ShieldCheck aria-hidden="true" />Your deposit covers the opening fee. You pay it once.</p>
      </>}
      {held ? <>
        <button className="primary wide" onClick={onStart} disabled={!!busy || !(left > 0)}>
          {busy === "start" ? "Joining…" : "Join demo for " + usd(fee)}
        </button>
        <p className="center muted">Then {usd(rate)} for each full 30 seconds.
          {session.maxSlices && " Billing stops at " + amount(session.maxSlices) + "."}</p>
        <button className="secondary wide" onClick={onCancel} disabled={!!busy}>
          {busy === "cancel" ? "Releasing deposit…" : "Cancel and refund " + usd(fee)}
        </button>
      </> : <button className="primary wide" onClick={() => onHold(limit || undefined)} disabled={!!busy}>
        {busy === "hold" ? "Reserving…" : "Reserve with " + usd(fee)}
      </button>}
    </div>
  </section>;
}
