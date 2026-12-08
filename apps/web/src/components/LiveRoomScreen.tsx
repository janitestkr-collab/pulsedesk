import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  Send,
  Square,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react";
import type { DemoSpeed, SessionRecord } from "@pulsedesk/shared";
import {
  formatCkb,
  formatDurationClock,
  formatTimestamp,
  formatUsd,
  getQuickChatReplies,
  getSimulatedExpertReply,
  sanitizeConsumerCopy,
} from "../lib/format";

interface LiveRoomScreenProps {
  session: SessionRecord;
  busyAction: string | null;
  onTickSlice: () => void;
  onChangeSpeed: (speed: DemoSpeed) => void;
  onToggleDisconnect: (disconnect: boolean) => void;
  onSendChat: (sender: "learner" | "expert", text: string) => Promise<void>;
  onSaveScratchpad: (content: string) => Promise<void>;
  onEndSession: () => void;
}

export function LiveRoomScreen({
  session,
  busyAction,
  onTickSlice,
  onChangeSpeed,
  onToggleDisconnect,
  onSendChat,
  onSaveScratchpad,
  onEndSession,
}: LiveRoomScreenProps) {
  const [scratchpadDraft, setScratchpadDraft] = useState<string>(() =>
    sanitizeConsumerCopy(session.scratchpad),
  );
  const [syncLabel, setSyncLabel] = useState<string>("Synced");
  const [chatInput, setChatInput] = useState<string>("");
  const [sendingChat, setSendingChat] = useState<boolean>(false);
  const chatLogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = chatLogRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [session.chat.length]);

  // Smooth timer & slice countdown state
  const sliceIntervalSec = session.demoSpeed === "fast_5s" ? 5 : 30;
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [sliceProgressSec, setSliceProgressSec] = useState<number>(0);
  const tickingRef = useRef<boolean>(false);
  const onTickSliceRef = useRef(onTickSlice);
  onTickSliceRef.current = onTickSlice;

  // Sync scratchpad if session changes
  const sessionIdRef = useRef(session.id);
  useEffect(() => {
    if (sessionIdRef.current !== session.id) {
      sessionIdRef.current = session.id;
      setScratchpadDraft(sanitizeConsumerCopy(session.scratchpad));
    }
  }, [session.id, session.scratchpad]);

  // Debounced scratchpad save
  const saveTimerRef = useRef<number | null>(null);
  const handleScratchpadChange = (nextValue: string) => {
    setScratchpadDraft(nextValue);
    setSyncLabel("Saving...");
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      void onSaveScratchpad(nextValue).then(() => setSyncLabel("Synced"));
    }, 500);
  };

  const handleScratchpadBlur = () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
      void onSaveScratchpad(scratchpadDraft).then(() => setSyncLabel("Synced"));
    }
  };

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  // Reset slice countdown when demoSpeed changes or a new slice settles
  useEffect(() => {
    setSliceProgressSec(0);
    tickingRef.current = false;
  }, [session.demoSpeed, session.slices.length]);

  // Live 1-second session & auto-tick timer (freezes immediately when meteringPaused!)
  const isPaused = session.presence.meteringPaused || !session.presence.connectionHealthy;
  const canAffordNextSlice = session.channel.localBalanceCkb >= session.rateCkbPerSlice;

  useEffect(() => {
    if (session.state !== "ACTIVE" || isPaused) {
      return;
    }

    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
      setSliceProgressSec((prev) => {
        const next = prev + 1;
        if (next >= sliceIntervalSec) {
          if (!tickingRef.current && canAffordNextSlice) {
            tickingRef.current = true;
            onTickSliceRef.current();
          }
          return 0;
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [session.state, isPaused, sliceIntervalSec, canAffordNextSlice]);

  // SVG progress ring math
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const progressFraction = Math.min(1, sliceProgressSec / sliceIntervalSec);
  const strokeDashoffset = circumference * (1 - progressFraction);
  const secondsUntilNext = Math.max(1, sliceIntervalSec - sliceProgressSec);

  const displayedDurationSec = Math.max(
    elapsedSec,
    session.slices.length * session.expert.sliceSeconds,
  );
  const quickReplies = getQuickChatReplies(session.expertId);

  const handleSubmitChat = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || sendingChat) return;
    setSendingChat(true);
    setChatInput("");
    try {
      await onSendChat("learner", trimmed);
    } finally {
      setSendingChat(false);
    }
  };

  const handleQuickReply = async (text: string) => {
    if (sendingChat) return;
    setSendingChat(true);
    try {
      await onSendChat("learner", text);
    } finally {
      setSendingChat(false);
    }
  };

  const handleExpertDemoReply = async () => {
    if (sendingChat) return;
    setSendingChat(true);
    try {
      await onSendChat("expert", getSimulatedExpertReply(session.expertId));
    } finally {
      setSendingChat(false);
    }
  };

  const reversedSlices = [...session.slices].reverse();

  return (
    <div>
      <div className="session-breadcrumb">
        <span className="status-badge is-emerald">
          <span className="status-dot" aria-hidden="true" />
          Live Session Active · {session.expert.name}
        </span>

        <ol className="step-track" aria-label="Session progress">
          <li className="step-pill is-done">1. Select Expert</li>
          <li className="step-pill is-done">2. Deposit Confirmed</li>
          <li className="step-pill is-current">3. Live Meter</li>
          <li className="step-pill">4. Instant Receipt</li>
        </ol>
      </div>

      <div className="room-grid">
        {/* LEFT PANE (65%) — LIVE COLLABORATION STUDIO */}
        <section className="studio-pane" aria-labelledby="studio-heading">
          <div className="studio-header">
            <div className="studio-expert-info">
              <div className="expert-avatar" aria-hidden="true">
                <span>{session.expert.avatarInitials}</span>
                {session.presence.expertOnline && <span className="expert-online-dot" />}
              </div>
              <div>
                <h1 className="card-title" id="studio-heading" tabIndex={-1}>
                  {session.expert.name}
                </h1>
                <p className="card-subtitle">
                  {session.expert.role} · {session.expert.location}
                </p>
              </div>
            </div>

            <div className="presence-row" aria-live="polite">
              <span className={`presence-pill ${isPaused ? "is-paused" : ""}`}>
                {isPaused ? (
                  <WifiOff size={14} aria-hidden="true" />
                ) : (
                  <Wifi size={14} aria-hidden="true" />
                )}
                {session.presence.learnerOnline ? "Learner Online" : "Learner Reconnecting"}
              </span>
              <span
                className={`presence-pill ${!session.presence.expertOnline ? "is-paused" : ""}`}
              >
                <span className="status-dot" aria-hidden="true" />
                {session.presence.expertOnline ? "Expert Online" : "Expert Waiting"}
              </span>
            </div>
          </div>

          <div className="workspace-block">
            <div className="workspace-block-header">
              <label htmlFor="live-scratchpad" className="field-label">
                Shared Live Scratchpad
              </label>
              <span className="sync-meta">{syncLabel} · Live shared workspace</span>
            </div>
            <textarea
              id="live-scratchpad"
              className="scratchpad-textarea"
              value={scratchpadDraft}
              onChange={(e) => handleScratchpadChange(e.target.value)}
              onBlur={handleScratchpadBlur}
              spellCheck={false}
              aria-describedby="scratchpad-hint"
            />
            <span id="scratchpad-hint" className="sr-only">
              Changes sync automatically to your live session with the expert.
            </span>
          </div>

          <div>
            <div className="workspace-block-header">
              <span className="field-label" id="chat-section-label">
                <MessageSquare
                  size={15}
                  style={{ verticalAlign: "-2px", marginRight: 6 }}
                  aria-hidden="true"
                />
                Real-Time Session Chat
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={handleExpertDemoReply}
                disabled={sendingChat}
              >
                Simulate Expert Reply
              </button>
            </div>

            <div
              ref={chatLogRef}
              className="chat-messages"
              role="log"
              aria-labelledby="chat-section-label"
              aria-live="polite"
            >
              {session.chat.map((msg) => (
                <div
                  key={msg.id}
                  className={`chat-item ${
                    msg.sender === "system"
                      ? "is-system"
                      : msg.sender === "learner"
                        ? "is-learner"
                        : ""
                  }`}
                >
                  <div className="chat-item-meta">
                    <span className="chat-sender">{msg.senderName}</span>
                    <span className="tabular">{formatTimestamp(msg.timestamp)}</span>
                  </div>
                  <p className="chat-text">{sanitizeConsumerCopy(msg.text)}</p>
                </div>
              ))}
            </div>

            <div className="quick-replies-row" aria-label="Quick message suggestions">
              {quickReplies.map((reply) => (
                <button
                  key={reply}
                  type="button"
                  className="quick-chip-btn"
                  disabled={sendingChat}
                  onClick={() => handleQuickReply(reply)}
                >
                  {reply}
                </button>
              ))}
            </div>

            <form className="chat-form" onSubmit={handleSubmitChat}>
              <label htmlFor="session-chat-input" className="sr-only">
                Send a message to {session.expert.name}
              </label>
              <input
                id="session-chat-input"
                type="text"
                className="chat-input"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={`Message ${session.expert.name}...`}
                disabled={sendingChat}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={sendingChat || !chatInput.trim()}
              >
                <Send size={15} aria-hidden="true" />
                Send
              </button>
            </form>
          </div>
        </section>

        {/* RIGHT PANE (35%) — LIVE PAY-PER-SLICE METER */}
        <aside className="meter-pane" aria-labelledby="meter-heading">
          {isPaused && (
            <div className="disconnect-banner" role="alert">
              <p className="disconnect-banner-title">
                <PauseCircle size={17} aria-hidden="true" />
                Connection Paused — Billing Frozen ($0 Charged for Dead Air)
              </p>
              <p className="disconnect-banner-sub">
                Auto-Disconnect Protection immediately halted slice billing so you are never charged
                during a dropped connection.
              </p>
              <button
                type="button"
                className="btn btn-emerald btn-compact btn-full"
                disabled={busyAction !== null}
                onClick={() => onToggleDisconnect(false)}
              >
                <PlayCircle size={15} aria-hidden="true" />
                Resume Connection &amp; Billing
              </button>
            </div>
          )}

          <div className="meter-hero">
            <div className="ring-wrap" aria-label={`Live session timer ${formatDurationClock(displayedDurationSec)}`}>
              <svg className="ring-svg" viewBox="0 0 112 112" aria-hidden="true">
                <circle className="ring-track" cx="56" cy="56" r={radius} />
                <circle
                  className={`ring-progress ${isPaused ? "is-paused" : ""}`}
                  cx="56"
                  cy="56"
                  r={radius}
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                />
              </svg>
              <div className="ring-center tabular">
                <span className="ring-timer">{formatDurationClock(displayedDurationSec)}</span>
                <span className="ring-sub">{isPaused ? "Frozen" : `Next ${secondsUntilNext}s`}</span>
              </div>
            </div>

            <div className="meter-summary-col">
              <h2 className="meter-rate-heading tabular" id="meter-heading">
                Live Usage Meter
              </h2>
              <p className="meter-next-copy tabular" style={{ fontWeight: 600, color: "var(--emerald-ink)", marginBottom: 4 }}>
                {formatUsd(session.rateUsdPerSlice)} / 30s · Direct Settlement
              </p>
              <p className="meter-next-copy">
                {isPaused
                  ? "Metering frozen until connection resumes"
                  : session.demoSpeed === "fast_5s"
                    ? `Fast demo pace: next slice in ${secondsUntilNext}s`
                    : `Next 30s slice settles in ${secondsUntilNext}s`}
              </p>
              <span className="meter-paid-pill tabular">
                Total so far: <strong>{formatUsd(session.totalPaidUsd)}</strong> ·{" "}
                {session.slices.length} {session.slices.length === 1 ? "slice" : "slices"}
              </span>
            </div>
          </div>

          <div className="meter-controls-block">
            <div className="control-row-label">
              <span>Billing Pace</span>
              <span>{session.demoSpeed === "fast_5s" ? "Auto-settles every 5s" : "Standard 30s cadence"}</span>
            </div>
            <div className="pace-toggle" role="group" aria-label="Billing pace">
              <button
                type="button"
                className={`pace-btn ${session.demoSpeed === "real_30s" ? "is-active" : ""}`}
                aria-pressed={session.demoSpeed === "real_30s"}
                onClick={() => onChangeSpeed("real_30s")}
                disabled={busyAction === "speed"}
              >
                Real 30s
              </button>
              <button
                type="button"
                className={`pace-btn ${session.demoSpeed === "fast_5s" ? "is-active" : ""}`}
                aria-pressed={session.demoSpeed === "fast_5s"}
                onClick={() => onChangeSpeed("fast_5s")}
                disabled={busyAction === "speed"}
              >
                Fast 5s Demo
              </button>
            </div>

            <div className="meter-dual-actions">
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                disabled={isPaused || busyAction !== null || !canAffordNextSlice}
                onClick={onTickSlice}
              >
                <Zap size={15} aria-hidden="true" />
                {busyAction === "tick" ? "Settling..." : "Settle Next Slice Now"}
              </button>

              <button
                type="button"
                className={`btn btn-compact ${isPaused ? "btn-emerald" : "btn-amber-outline"}`}
                disabled={busyAction !== null}
                onClick={() => onToggleDisconnect(!isPaused)}
              >
                {isPaused ? (
                  <>
                    <Wifi size={15} aria-hidden="true" />
                    Resume Link
                  </>
                ) : (
                  <>
                    <WifiOff size={15} aria-hidden="true" />
                    Test Connection Drop
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="balances-strip tabular">
            <div className="balance-cell">
              <span className="balance-label">Your Remaining Budget</span>
              <span className="balance-usd">{formatUsd(session.channel.localBalanceUsd)}</span>
              <span className="balance-ckb">{formatCkb(session.channel.localBalanceCkb)}</span>
            </div>
            <div className="balance-cell">
              <span className="balance-label">Expert Instant Earnings</span>
              <span className="balance-usd is-emerald">{formatUsd(session.totalPaidUsd)}</span>
              <span className="balance-ckb">{formatCkb(session.totalPaidCkb)} this session</span>
            </div>
          </div>

          <div className="slices-header">
            <h3 className="slices-title">Settled Slices Feed</h3>
            <span className="sync-meta tabular">{session.slices.length + 1} settled</span>
          </div>

          <ul className="slices-feed tabular" aria-label="Settled billing slices">
            {reversedSlices.map((slice, idx) => (
              <li key={slice.index} className={`slice-row ${idx === 0 ? "is-latest" : ""}`}>
                <span className="slice-left">
                  <CheckCircle2 size={15} color="#047857" aria-hidden="true" />
                  <span className="slice-label">
                    Slice #{slice.index} · +{slice.sliceSeconds}s
                  </span>
                </span>
                <span className="slice-right">
                  <span className="slice-amount">{formatUsd(slice.amountUsd)}</span>
                  <span className="slice-latency">Paid {Math.round(slice.latencyMs)}ms</span>
                </span>
              </li>
            ))}

            <li className="slice-row">
              <span className="slice-left">
                <CheckCircle2 size={15} color="#047857" aria-hidden="true" />
                <span className="slice-label">Opening Deposit · Confirmed</span>
              </span>
              <span className="slice-right">
                <span className="slice-amount">{formatUsd(session.openingHoldUsd)}</span>
                <span className="slice-latency">
                  Paid {Math.round(session.hold?.settleLatencyMs ?? 57)}ms
                </span>
              </span>
            </li>
          </ul>

          <button
            type="button"
            className="btn btn-danger-outline btn-full"
            disabled={busyAction !== null}
            onClick={onEndSession}
          >
            <Square size={15} aria-hidden="true" />
            {busyAction === "end" ? "Finalizing Instant Receipt..." : "End Session Now"}
          </button>
        </aside>
      </div>
    </div>
  );
}
