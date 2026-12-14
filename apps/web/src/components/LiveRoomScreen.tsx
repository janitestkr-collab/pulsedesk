import { useEffect, useRef, useState } from "react";
import { Check, CheckCircle2, Pause, Play, SendHorizontal } from "lucide-react";
import { CARD_EXAMPLE, limitReached, type DemoSpeed, type SessionRecord } from "@pulsedesk/shared";
import { clock, usd } from "../lib/format";
import { Avatar } from "./DiscoveryScreen";

interface Props {
  session: SessionRecord;
  busy: string | null;
  blocked: boolean;
  onDirtyChange: (dirty: boolean) => void;
  onTick: () => Promise<boolean>;
  onPause: (pause: boolean) => Promise<boolean>;
  onSpeed: (speed: DemoSpeed) => Promise<boolean>;
  onChat: (sender: "learner" | "expert", text: string) => Promise<boolean>;
  onSave: (value: string) => Promise<boolean>;
}

const replies: Record<string, string> = {
  "sora-rust-fullstack": "Start with the shared cache. Try a fresh instance in each test and run the pair again.",
  "dina-ielts-english": "Start with the outcome. Give me one number that shows what changed, then tell me what you did.",
  "minho-sea-fundraising": "Name one buyer on slide one. What did they spend on the problem last month?",
};

const CAP_PRESETS = [1, 3, 5, 10] as const;

function padClock(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return String(mins).padStart(2, "0") + ":" + String(secs).padStart(2, "0");
}

interface MeterSegment {
  key: string;
  label: string;
  sublabel: string;
  state: "done" | "active" | "upcoming";
}

export function LiveRoomScreen({
  session,
  busy,
  blocked,
  onDirtyChange,
  onTick,
  onPause,
  onSpeed,
  onChat,
  onSave,
}: Props) {
  const { expert, slices, tickIntervalMs: period, rateUsdPerSlice: rate, presence } = session;
  const fast = session.demoSpeed === "fast_5s";
  const [pendingSpeed, setPendingSpeed] = useState<boolean>();
  const paused = presence.meteringPaused || !presence.connectionHealthy;
  const [interrupted, setInterrupted] = useState(false);
  const capped = limitReached(session);
  const exhausted = session.channel.localBalanceCkb < session.rateCkbPerSlice;
  const stopped = capped || exhausted;
  const suspended = paused || interrupted || blocked || stopped;
  const [left, setLeft] = useState(period);
  const leftRef = useRef(period);
  const [text, setText] = useState("");
  const [notes, setNotes] = useState(session.scratchpad);
  const [writing, setWriting] = useState(false);
  const [saving, setSaving] = useState(false);
  const chat = useRef<HTMLUListElement>(null);
  const freshTick = useRef(onTick);
  const inFlight = useRef(false);
  const needsSave = notes !== session.scratchpad;
  const dirty = writing || saving;

  useEffect(() => { freshTick.current = onTick; });
  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);

  // Reset the interval countdown only when a new slice settles or demo speed changes.
  useEffect(() => {
    leftRef.current = period;
    setLeft(period);
  }, [slices.length, period]);

  // No background catch-up. Pausing freezes the remaining interval without rewinding elapsed time.
  useEffect(() => {
    if (suspended) return;
    const startingLeft = Math.max(200, Math.min(period, leftRef.current));
    const due = performance.now() + startingLeft;
    setLeft(startingLeft);
    const timer = window.setInterval(async () => {
      if (document.hidden || inFlight.current) return;
      const remaining = Math.max(0, Math.ceil(due - performance.now()));
      leftRef.current = remaining;
      setLeft(remaining);
      if (remaining > 0) return;
      inFlight.current = true;
      try {
        if (!await freshTick.current()) setInterrupted(true);
      } finally {
        inFlight.current = false;
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, [slices.length, suspended, period]);

  useEffect(() => {
    const hide = () => { if (document.hidden) setInterrupted(true); };
    document.addEventListener("visibilitychange", hide);
    hide();
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  useEffect(() => {
    if (chat.current) chat.current.scrollTop = chat.current.scrollHeight;
  }, [session.chat.length]);

  async function send(sender: "learner" | "expert") {
    if (writing) return;
    const line = sender === "learner" ? text.trim() : replies[expert.id];
    if (!line) return;
    setWriting(true);
    try {
      if (await onChat(sender, line) && sender === "learner") setText("");
    } finally { setWriting(false); }
  }

  async function save() {
    if (saving || !needsSave) return;
    setSaving(true);
    try { await onSave(notes); } finally { setSaving(false); }
  }

  async function toggle() {
    if (await onPause(!suspended)) setInterrupted(false);
  }

  const maxSlices = session.maxSlices;
  const capTotal = maxSlices ? session.openingHoldUsd + maxSlices * rate : undefined;
  const progressValue = stopped ? period : Math.max(0, Math.min(period, period - left));
  const currentStepSec = stopped ? 0 : Math.min(29, Math.floor((progressValue / period) * 30));
  const elapsedDisplaySec = slices.length * 30 + currentStepSec;

  // Build crisp segmented metering steps matching the Apple-Pro North Star.
  const segments: MeterSegment[] = [
    { key: "start", label: "Start", sublabel: usd(session.openingHoldUsd), state: "done" },
  ];
  const visibleCount = maxSlices && maxSlices <= 4 ? maxSlices : 2;
  const baseSlice = maxSlices && maxSlices <= 4
    ? 0
    : Math.max(0, Math.min(slices.length - 1, (maxSlices ?? slices.length + 2) - visibleCount));

  for (let i = 0; i < visibleCount; i++) {
    const sliceNumber = baseSlice + i + 1;
    const isDone = sliceNumber <= slices.length;
    const isActive = !stopped && sliceNumber === slices.length + 1;
    segments.push({
      key: "slice-" + sliceNumber,
      label: clock(sliceNumber * 30),
      sublabel: usd(rate),
      state: isDone ? "done" : isActive ? "active" : "upcoming",
    });
  }

  const statusTone = capped ? "capped" : exhausted ? "low" : suspended ? "paused" : "live";
  const statusText = capped
    ? "Limit reached"
    : exhausted
      ? "Low budget"
      : suspended
        ? "Paused"
        : "Live 1:1";

  return <section className="room-shell stage-enter" data-screen="room">
    <div className="room-stage sheet">
      <div className="stage-head">
        <div className="stage-tutor">
          <Avatar expert={expert} />
          <div className="stage-tutor-info">
            <h1>Session with {expert.name}</h1>
            <p className="stage-role">{expert.role}</p>
            <span className={"live-pill " + statusTone}>
              <span className="live-dot" aria-hidden="true" />
              {statusText}
            </span>
          </div>
        </div>
        <div className="stage-clock-wrap" aria-label="Session cost">
          <div className="stage-clock-row">
            <span className="stage-clock" aria-label="Elapsed session time">{padClock(elapsedDisplaySec)}</span>
            <span className="stage-clock-cap">
              {maxSlices ? `/ ${padClock(maxSlices * 30)} cap` : "/ 30s steps"}
            </span>
          </div>
          <div className="stage-total-row">
            <strong className="money-inline" aria-live="polite">{usd(session.totalPaidUsd)}</strong>
            <span className="stage-next">
              {capped ? "Limit reached" : exhausted ? "Low budget" : suspended ? "Paused" : "Next " + usd(rate)}
              {" · "}
              <span role="timer">{suspended ? "No new charges" : clock(Math.ceil(left / 1000))}</span>
            </span>
          </div>
        </div>
      </div>

      <div className="meter-rail" aria-label="30-second interval meter">
        <div className="meter-tracks" data-segments={segments.length}>
          {segments.map(seg => (
            <div key={seg.key} className={"seg-slot " + seg.state}>
              {seg.state === "active" ? (
                <progress
                  className="seg-progress"
                  max={period}
                  value={progressValue}
                  aria-label="Time toward the next charge"
                />
              ) : (
                <span className={"seg-bar " + seg.state} aria-hidden="true" />
              )}
              <div className="seg-meta">
                <span className="seg-label">{seg.label}</span>
                <span className="seg-price">
                  {seg.sublabel}
                  {seg.state === "done" && <Check className="seg-check" aria-hidden="true" />}
                </span>
              </div>
            </div>
          ))}
          <div className="seg-cap-anchor">
            <span className="seg-bar upcoming" aria-hidden="true" />
            <div className="seg-meta seg-meta-right">
              <span className="seg-label">{capTotal ? usd(capTotal) : usd(session.totalPaidUsd)}</span>
              <span className="seg-price">{capTotal ? "Max Cap Enforced" : "Open timer"}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="stage-controls">
        <div className="stage-ledger">
          <span>{usd(session.openingHoldUsd)} opening fee + {slices.length} × {usd(rate)}</span>
          <span className="ledger-sep" aria-hidden="true">·</span>
          <span>
            {clock(slices.length * 30)} billed{fast ? " at demo speed" : " so far"}
            {capTotal && " / " + usd(capTotal) + " maximum"}
          </span>
        </div>
        {!stopped && <div className="stage-btns">
          <button className="secondary pause-btn" onClick={toggle} disabled={!!busy || blocked}>
            {suspended ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
            {suspended ? "Resume" : "Pause"}
          </button>
          <details className="demo-tools">
            <summary>Demo controls</summary>
            <div className="demo-panel">
              <label>
                <input
                  type="checkbox"
                  checked={pendingSpeed ?? fast}
                  disabled={!!busy || blocked}
                  onChange={e => {
                    setPendingSpeed(e.target.checked);
                    void onSpeed(e.target.checked ? "fast_5s" : "real_30s").finally(() => setPendingSpeed(undefined));
                  }}
                />
                Run 30 seconds in 5
              </label>
              <button className="secondary skip" disabled={!!busy || suspended} onClick={() => void onTick()}>
                Add 30 sec for {usd(rate)}
              </button>
              <p className="muted">Adding time or changing speed restarts the timer.</p>
            </div>
          </details>
        </div>}
      </div>

      <div className="room-workspace">
        <div className="chat">
          <div className="chat-label"><h2>Chat</h2><span>Sample replies</span></div>
          <ul className="messages" ref={chat} role="log" aria-label="Session chat" tabIndex={0}>
            {session.chat.filter(m => m.sender !== "system").map(m =>
              <li key={m.id} className={m.sender}>
                <strong>{m.sender === "expert" ? expert.name.split(" ")[0] : "You"}</strong>
                <p>{m.text}</p>
              </li>)}
          </ul>
          <form className="composer" onSubmit={e => { e.preventDefault(); void send("learner"); }}>
            <input aria-label="Message" placeholder="Ask a question" maxLength={2000} value={text}
              onChange={e => setText(e.target.value)} readOnly={writing} />
            <button className="primary" disabled={writing || !text.trim()} aria-label="Send message">
              <SendHorizontal aria-hidden="true" />
            </button>
          </form>
          <button className="plain sample" disabled={writing} onClick={() => void send("expert")}>Show a sample reply</button>
        </div>

        <div className="notes">
          <label htmlFor="notes">Session notes</label>
          <textarea id="notes" value={notes} maxLength={20000} rows={5} onChange={e => setNotes(e.target.value)} />
          <div className="notes-bar">
            <span role="status">{saving ? "Saving…" : needsSave ? "Unsaved edits" : "For this session only"}</span>
            <button className="secondary" disabled={!needsSave || saving} onClick={save}>Save notes</button>
          </div>
        </div>
      </div>
    </div>

    <div className="room-footer-row">
      <aside className="fee-pip" aria-label="Fee comparison">
        <p className="fee-pip-card">
          Card fee on {usd(CARD_EXAMPLE.amount)}: <strong className="crimson">{CARD_EXAMPLE.percent}% lost</strong>
        </p>
        <div className="fee-pip-divider" aria-hidden="true" />
        <p className="fee-pip-hold">
          PulseDesk Hold Cap:{" "}
          <strong className="emerald">
            {capTotal ? `${usd(capTotal)} max · ` : ""}$0 no-show fee
          </strong>
        </p>
        <p className="fee-pip-meta">
          <CheckCircle2 aria-hidden="true" />
          Signed receipt after session ends · Tamper-evident
        </p>
      </aside>

      <div className="cap-dock" aria-label="Session cap setting">
        {CAP_PRESETS.map(minutes => {
          const sliceTarget = minutes * 2;
          const isCurrent = maxSlices === sliceTarget;
          return <span key={minutes} className={isCurrent ? "cap-dock-item active" : "cap-dock-item"}>
            {isCurrent ? `${minutes} min · ${usd(session.openingHoldUsd + sliceTarget * rate)}` : `${minutes} min`}
          </span>;
        })}
        {!maxSlices && <span className="cap-dock-item active">Open timer</span>}
      </div>
    </div>
  </section>;
}
