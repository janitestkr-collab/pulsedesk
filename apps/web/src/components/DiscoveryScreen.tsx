import { useState } from "react";
import { ArrowLeft, Check, Link2, ShieldCheck } from "lucide-react";
import { CARD_EXAMPLE, type ExpertProfile, type ExpertWithAffordability } from "@pulsedesk/shared";
import { expertLink, usd } from "../lib/format";

interface Props {
  experts: ExpertWithAffordability[];
  expertId: string | null;
  onAll: () => void;
  onReview: (expert: ExpertProfile) => void;
  busy: boolean;
}

export function Avatar({ expert }: { expert: ExpertProfile }) {
  return <span aria-hidden="true" className="avatar" data-person={expert.id}>
    <span className="avatar-initials">{expert.avatarInitials}</span>
    <span className="avatar-dot" />
  </span>;
}

function Share({ expert }: { expert: ExpertProfile }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const link = expertLink(expert.id);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setState("copied");
    } catch {
      setState("manual");
    }
  };
  return <>
    <button className="plain share" onClick={copy} aria-label={"Copy link for " + expert.name}>
      {state === "copied" ? <Check aria-hidden="true" /> : <Link2 aria-hidden="true" />}
      <span role="status">{state === "copied" ? "Copied" : "Copy link"}</span>
    </button>
    {state === "manual" && <label className="manual">Select and copy this link
      <input readOnly value={link} onFocus={e => e.currentTarget.select()} />
    </label>}
  </>;
}

export function DiscoveryScreen({ experts, expertId, onAll, onReview, busy }: Props) {
  const direct = experts.find(e => e.id === expertId);
  return <section className="directory stage-enter" data-screen="discover">
    {expertId !== null && <button className="plain back" onClick={onAll}><ArrowLeft aria-hidden="true" /> All experts</button>}
    {expertId !== null && !direct && <p className="notice" role="status">That expert link is unavailable. Choose a sample session below.</p>}
    <div className="intro">
      <h1>{direct ? direct.role : "What do you need help with?"}</h1>
      <p>{direct ? direct.bio : "Pick a sample expert. Pay the opening fee when you join, then every 30 seconds."}</p>
    </div>
    <ul className="people">
      {(direct ? [direct] : experts).map(expert => <li className="person" key={expert.id}>
        <Avatar expert={expert} />
        <div className="profile">
          <div className="profile-head">
            <h2>{expert.name}</h2>
            <span className="live-pill"><span className="live-dot" aria-hidden="true" />Live 1:1</span>
          </div>
          <p className="profile-role">{direct ? expert.languages.join(" · ") : expert.role}</p>
          <p className="prompt">{expert.headline}</p>
        </div>
        <div className="price">
          <strong>{usd(expert.rateUsdPerSlice)}</strong> <span className="price-unit">/ 30 sec</span>
          <span className="price-start">{usd(expert.openingHoldUsd)} to start</span>
        </div>
        <div className="actions">
          <button className="primary" disabled={busy || !expert.affordable} onClick={() => onReview(expert)}
            aria-label={(expert.affordable ? "Review" : "Insufficient budget for") + " session with " + expert.name}>
            {expert.affordable ? "Review session" : "Over budget"}
          </button>
          <Share expert={expert} />
        </div>
      </li>)}
    </ul>
    <div className="discover-footer">
      <p className="assurance"><ShieldCheck aria-hidden="true" /><span>Cancel before joining for a <strong className="emerald">$0 no-show fee</strong> and get your full deposit back.</span></p>
      <p className="fee-callout">Card fee on {usd(CARD_EXAMPLE.amount)}: <strong className="crimson">{CARD_EXAMPLE.percent}% lost</strong></p>
    </div>
  </section>;
}
