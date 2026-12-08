import { Radio, Wallet } from "lucide-react";
import type { ChannelSnapshot, RuntimeMode } from "@pulsedesk/shared";
import type { RailPreference } from "../lib/api";
import { formatCkb, formatUsd } from "../lib/format";

interface TopBarProps {
  rail: RailPreference;
  activeMode: RuntimeMode;
  connectingBridge: boolean;
  channel: ChannelSnapshot | null;
  onSelectRail: (next: RailPreference) => void;
  onGoHome: () => void;
}

export function TopBar({
  rail,
  activeMode,
  connectingBridge,
  channel,
  onSelectRail,
  onGoHome,
}: TopBarProps) {
  const isLive = activeMode === "live_fiber";

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="topbar-brand-group">
          <button
            type="button"
            className="brand-btn"
            onClick={onGoHome}
            aria-label="PulseDesk Home — Expert Discovery Desk"
          >
            <span className="brand-mark" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M3 12h4.2l2.6-6.5L14 18.5l2.6-6.5H21"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="brand-wordmark">PulseDesk</span>
          </button>

          <span className={`rail-status-pill ${isLive ? "is-live" : ""}`}>
            <span className="status-dot" aria-hidden="true" />
            <span className="rail-pill-full">
              {isLive ? "Live Fiber Rail · Connected" : "Verified Instant Rail · Sandbox"}
            </span>
            <span className="rail-pill-compact">
              {isLive ? "Live Fiber · Connected" : "Verified Rail · Sandbox"}
            </span>
          </span>
        </div>

        <div className="topbar-controls">
          <div className="segmented-control" role="group" aria-label="Payment rail mode">
            <button
              type="button"
              className={`segmented-btn ${rail === "sandbox" ? "is-active" : ""}`}
              aria-pressed={rail === "sandbox"}
              onClick={() => onSelectRail("sandbox")}
              disabled={connectingBridge}
            >
              Interactive Sandbox
            </button>
            <button
              type="button"
              className={`segmented-btn ${rail === "live_bridge" ? "is-active" : ""}`}
              aria-pressed={rail === "live_bridge"}
              aria-label={connectingBridge ? "Connecting :3001..." : "Connect Local Fiber :3001"}
              onClick={() => onSelectRail("live_bridge")}
              disabled={connectingBridge}
            >
              <Radio size={14} aria-hidden="true" />
              {connectingBridge ? (
                "Connecting :3001..."
              ) : (
                <>
                  <span className="rail-btn-prefix">Connect </span>Local Fiber :3001
                </>
              )}
            </button>
          </div>

          {channel && (
            <div className="budget-chip tabular" aria-label="Your Session Budget">
              <Wallet size={15} aria-hidden="true" />
              <span>Your Budget</span>
              <span className="budget-chip-value">{formatUsd(channel.localBalanceUsd)}</span>
              <span className="budget-chip-sub">({formatCkb(channel.localBalanceCkb)})</span>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
