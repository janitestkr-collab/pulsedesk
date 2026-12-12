import { Activity, SlidersHorizontal } from "lucide-react";
import { usd } from "../lib/format";

interface Props {
  local: boolean;
  available?: number;
  onInspect: () => void;
  ready: boolean;
}

export function TopBar({ local, available, ready, onInspect }: Props) {
  return <header className="bar">
    <div className="bar-inner">
      <span className="wordmark"><Activity aria-hidden="true" />PulseDesk</span>
      <span className="budget">{local ? "Local test" : "Demo budget"} <b>{available == null ? "…" : usd(available)}</b></span>
      <button className="plain settings" aria-label="Technical details" title="Technical details"
        onClick={onInspect} disabled={!ready} aria-haspopup="dialog">
        <SlidersHorizontal aria-hidden="true" /><span>Technical details</span>
      </button>
    </div>
  </header>;
}
