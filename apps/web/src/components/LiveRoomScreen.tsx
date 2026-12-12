import { useEffect, useRef, useState } from "react";
import { CircleStop, Pause, Play, SendHorizontal } from "lucide-react";
import { limitReached, type DemoSpeed, type SessionRecord } from "@pulsedesk/shared";
import { clock, usd } from "../lib/format";
import { Avatar } from "./DiscoveryScreen";

interface Props {
  session: SessionRecord;
  busy: string | null;
  blocked: boolean;
  onTick: () => Promise<boolean>;
  onPause: (pause: boolean) => Promise<boolean>;
  onSpeed: (speed: DemoSpeed) => Promise<boolean>;
  onEnd: () => void;
  onChat: (sender: "learner" | "expert", text: string) => Promise<boolean>;
  onSave: (value: string) => Promise<boolean>;
}

const replies: Record<string, string> = {
  "sora-rust-fullstack": "Start with the shared cache. Try a fresh instance in each test and run the pair again.",
  "dina-ielts-english": "Start with the outcome. Give me one number that shows what changed, then tell me what you did.",
  "minho-sea-fundraising": "Name one buyer on slide one. What did they spend on the problem last month?",
};

export function LiveRoomScreen({ session, busy, blocked, onTick, onPause, onSpeed, onEnd, onChat, onSave }: Props) {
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

  // No background catch-up. The server additionally checks the expected interval index.
  useEffect(() => {
    if (suspended) return;
    const due = performance.now() + period;
    setLeft(period);
    const timer = window.setInterval(async () => {
      if (document.hidden || inFlight.current) return;
      const remaining = Math.max(0, Math.ceil(due - performance.now()));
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

  return <section data-screen="room">
    <div className="identity room-title">
      <Avatar expert={expert} />
      <div><h1>Session with {expert.name}</h1><p>{expert.role}</p></div>
    </div>
    <div className="room-grid">
      <aside className="meter" aria-label="Session cost">
        <span>Total so far</span>
        <strong className="money" aria-live="polite">{usd(session.totalPaidUsd)}</strong>
        <p>{usd(session.openingHoldUsd)} opening fee + {slices.length} × {usd(rate)}</p>
        <div className="meter-progress">
          <div><strong>{capped ? "Limit reached" : exhausted ? "Low budget" : suspended ? "Paused" : "Next " + usd(rate)}</strong>
            <span role="timer">{suspended ? "No new charges" : clock(Math.ceil(left / 1000))}</span>
          </div>
          <progress max={period} value={stopped ? period : period - left} aria-label="Time toward the next charge" />
          <p>{clock(slices.length * 30)} billed{fast ? " at demo speed" : " so far"}
            {session.maxSlices && " / " + usd(session.openingHoldUsd + session.maxSlices * rate) + " maximum"}</p>
        </div>
        <div className={stopped ? "meter-actions stopped" : "meter-actions"}>
          {!stopped && <button className="pause" onClick={toggle} disabled={!!busy || blocked}>
            {suspended ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}{suspended ? "Resume" : "Pause"}
          </button>}
          <button className="end" onClick={onEnd} disabled={!!busy || dirty}>
            <CircleStop aria-hidden="true" />{busy === "end" ? "Ending…" : "End session"}
          </button>
        </div>
        {!stopped && <details className="demo-tools">
          <summary>Demo controls</summary>
          <label><input type="checkbox" checked={pendingSpeed ?? fast} disabled={!!busy || blocked}
            onChange={e => {
              setPendingSpeed(e.target.checked);
              void onSpeed(e.target.checked ? "fast_5s" : "real_30s").finally(() => setPendingSpeed(undefined));
            }} />Run 30 seconds in 5</label>
          <button className="skip" disabled={!!busy || suspended} onClick={() => void onTick()}>
            Add 30 sec for {usd(rate)}
          </button>
          <p>Adding time or changing speed restarts the timer.</p>
        </details>}
      </aside>
      <div className="desk">
        <div className="chat sheet">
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
        <div className="sheet notes">
          <label htmlFor="notes">Session notes</label>
          <textarea id="notes" value={notes} maxLength={20000} rows={4} onChange={e => setNotes(e.target.value)} />
          <div><span role="status">{saving ? "Saving…" : needsSave ? "Unsaved edits" : "For this session only"}</span>
            <button className="secondary" disabled={!needsSave || saving} onClick={save}>Save notes</button></div>
        </div>
      </div>
    </div>
  </section>;
}
