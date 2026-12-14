import { SlidersHorizontal, CircleStop } from "lucide-react";
import { usd } from "../lib/format";

export type StudioStep = "discover" | "review" | "room" | "receipt";

interface Props {
  local: boolean;
  available?: number;
  step: StudioStep;
  active?: boolean;
  endDisabled?: boolean;
  endTitle?: string;
  ending?: boolean;
  onEnd?: () => void;
  onInspect: () => void;
  ready: boolean;
}

const STEPS: readonly { id: StudioStep; label: string }[] = [
  { id: "discover", label: "Choose Tutor" },
  { id: "review", label: "Review Cap" },
  { id: "room", label: "Live Session" },
  { id: "receipt", label: "Receipt" },
];

export function TopBar({
  local,
  available,
  step,
  active,
  endDisabled,
  endTitle,
  ending,
  onEnd,
  onInspect,
  ready,
}: Props) {
  const activeIdx = STEPS.findIndex(s => s.id === step);

  return <header className="bar">
    <div className="bar-inner">
      <span className="wordmark">
        <svg className="brand-mark" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="9" width="3.5" height="6" rx="1.75" fill="currentColor" />
          <rect x="10.25" y="4" width="3.5" height="16" rx="1.75" fill="currentColor" />
          <rect x="17.5" y="7.5" width="3.5" height="9" rx="1.75" fill="currentColor" />
        </svg>
        PulseDesk
      </span>

      <nav className="stepper" aria-label="Session progress">
        <ol>
          {STEPS.map((item, idx) => {
            const state = idx === activeIdx ? "current" : idx < activeIdx ? "done" : "upcoming";
            return <li key={item.id} className={"step-item " + state} aria-current={state === "current" ? "step" : undefined}>
              {idx > 0 && <span className="step-sep" aria-hidden="true">·</span>}
              <span className="step-label">{item.label}</span>
            </li>;
          })}
        </ol>
      </nav>

      <div className="bar-right">
        <span className="budget">
          {local ? "Local test" : "Demo budget"} <b>{available == null ? "…" : usd(available)}</b>
        </span>
        <button className="plain settings" aria-label="Technical details" title="Technical details"
          onClick={onInspect} disabled={!ready} aria-haspopup="dialog">
          <SlidersHorizontal aria-hidden="true" /><span>Technical details</span>
        </button>
        {active && onEnd && <button className="primary bar-cta" onClick={onEnd} disabled={endDisabled} title={endTitle}>
          <CircleStop aria-hidden="true" />{ending ? "Ending…" : "End session"}
        </button>}
      </div>
    </div>
  </header>;
}
