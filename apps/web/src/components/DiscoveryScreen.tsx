import { useState } from "react";
import { ArrowRight, Check, Link2, MapPin, ShieldCheck, Star } from "lucide-react";
import type { ExpertWithAffordability } from "@pulsedesk/shared";
import { formatCkb, formatUsd, sanitizeConsumerCopy } from "../lib/format";

interface DiscoveryScreenProps {
  experts: ExpertWithAffordability[];
  loading: boolean;
  bookingExpertId: string | null;
  focusedExpertId: string | null;
  onClearFocusedExpert: () => void;
  onReserveExpert: (expert: ExpertWithAffordability) => void;
}

export function DiscoveryScreen({
  experts,
  loading,
  bookingExpertId,
  focusedExpertId,
  onClearFocusedExpert,
  onReserveExpert,
}: DiscoveryScreenProps) {
  const [copiedExpertId, setCopiedExpertId] = useState<string | null>(null);

  const matchedFocusedExpert = focusedExpertId
    ? experts.find((expert) => expert.id === focusedExpertId) ?? null
    : null;
  const visibleExperts = matchedFocusedExpert ? [matchedFocusedExpert] : experts;

  const handleCopyBookingLink = async (expert: ExpertWithAffordability) => {
    const directUrl = `${window.location.origin}/?expert=${encodeURIComponent(expert.id)}`;
    try {
      await navigator.clipboard.writeText(directUrl);
    } catch {
      const fallback = document.createElement("textarea");
      fallback.value = directUrl;
      fallback.setAttribute("readonly", "");
      fallback.style.position = "fixed";
      fallback.style.opacity = "0";
      document.body.appendChild(fallback);
      fallback.select();
      document.execCommand("copy");
      document.body.removeChild(fallback);
    }
    setCopiedExpertId(expert.id);
    window.setTimeout(() => {
      setCopiedExpertId((current) => (current === expert.id ? null : current));
    }, 2200);
  };

  return (
    <div>
      <section className="hero-section">
        <h1 className="hero-title" id="main-heading" tabIndex={-1}>
          Live 1:1 experts. Paid every 30 seconds.
        </h1>
        <p className="hero-subline">
          Book senior mentors and tutors without prepaying an hour or losing 28% to platform
          middlemen. Lock a protected 2-minute opening deposit with instant 100% auto-refund on
          no-show, then pay only for the exact 30-second slices you use.
        </p>
      </section>

      <section className="trust-bar" aria-label="Session protection guarantees">
        <div className="trust-guarantee">
          <div className="trust-icon-wrap" aria-hidden="true">
            <ShieldCheck size={20} strokeWidth={2} />
          </div>
          <div>
            <h2 className="trust-guarantee-title">
              First 2 Minutes Protected — 100% Instant Auto-Refund if No-Show or Bad Fit
            </h2>
            <p className="trust-guarantee-sub">
              Your opening deposit stays protected until both sides join live. Cancel in one click
              with zero support tickets and zero fee loss.
            </p>
          </div>
        </div>

        <div className="trust-stats tabular">
          <div className="trust-stat">
            <span className="trust-stat-value is-emerald">0%</span>
            <span className="trust-stat-label">Platform Custody</span>
          </div>
          <div className="trust-stat">
            <span className="trust-stat-value">&lt;200ms</span>
            <span className="trust-stat-label">Expert Payout</span>
          </div>
          <div className="trust-stat">
            <span className="trust-stat-value is-emerald">0% vs 28%</span>
            <span className="trust-stat-label">Direct Fee vs Preply</span>
          </div>
        </div>
      </section>

      <section aria-labelledby="experts-section-heading">
        <div className="desk-header-row">
          <h2 className="section-heading" id="experts-section-heading">
            Live Experts Online Now
          </h2>
          <span className="section-meta">
            USD-first live usage meter · Direct instant settlement
          </span>
        </div>

        {matchedFocusedExpert && (
          <div className="direct-link-banner" role="status">
            <span className="direct-link-banner-copy">
              <Link2 size={15} aria-hidden="true" />
              Direct Booking Link Active — {matchedFocusedExpert.name} (0% direct rail fee)
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              onClick={onClearFocusedExpert}
            >
              View all experts
            </button>
          </div>
        )}

        {loading && experts.length === 0 ? (
          <div className="loading-panel" role="status">
            Loading live experts and your session budget...
          </div>
        ) : (
          <div className="experts-grid">
            {visibleExperts.map((expert) => {
              const isBooking = bookingExpertId === expert.id;
              const isCopied = copiedExpertId === expert.id;
              return (
                <article key={expert.id} className="expert-card">
                  <div className="expert-top">
                    <div className="expert-avatar" aria-hidden="true">
                      <span>{expert.avatarInitials}</span>
                      {expert.online && <span className="expert-online-dot" />}
                    </div>

                    <div className="expert-identity">
                      <div className="expert-name-row">
                        <h3 className="expert-name">{expert.name}</h3>
                        <span className="expert-rating tabular">
                          <Star size={14} fill="#D97706" stroke="#B45309" aria-hidden="true" />
                          {expert.rating.toFixed(2)} ({expert.sessionsCompleted})
                        </span>
                      </div>
                      <p className="expert-role">{expert.role}</p>
                      <span className="expert-location">
                        <MapPin size={13} aria-hidden="true" />
                        {expert.location} · Replies in ~{expert.avgResponseSec}s
                      </span>
                    </div>
                  </div>

                  <p className="expert-headline">{sanitizeConsumerCopy(expert.headline)}</p>
                  <p className="expert-bio">{sanitizeConsumerCopy(expert.bio)}</p>

                  <ul className="chip-list" aria-label={`${expert.name} specialties`}>
                    {expert.tags.map((tag) => (
                      <li key={tag} className="chip">
                        {sanitizeConsumerCopy(tag)}
                      </li>
                    ))}
                  </ul>

                  <div className="expert-pricing-strip tabular">
                    <div className="expert-pricing-top">
                      <div>
                        <span className="price-rate">{formatUsd(expert.rateUsdPerSlice)}</span>{" "}
                        <span className="price-unit">/ {expert.sliceSeconds}s</span>
                      </div>
                      <span className="price-ckb">{formatCkb(expert.rateCkbPerSlice)} / slice</span>
                    </div>

                    <div className="expert-pricing-meta">
                      <span>
                        Protected hold: <strong>{formatUsd(expert.openingHoldUsd)}</strong> (
                        {formatCkb(expert.openingHoldCkb)})
                      </span>
                      <span>
                        {expert.affordable
                          ? `Up to ${expert.maxAffordableMinutes}m in budget`
                          : "Reset budget to reserve"}
                      </span>
                    </div>
                  </div>

                  <div className="expert-card-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-full"
                      disabled={isBooking || !expert.affordable}
                      onClick={() => onReserveExpert(expert)}
                      aria-label={`Reserve Live Desk with ${expert.name}`}
                    >
                      {isBooking ? (
                        "Reserving Live Desk..."
                      ) : (
                        <>
                          Reserve Live Desk
                          <ArrowRight size={16} aria-hidden="true" />
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      className={`btn-link-copy${isCopied ? " is-copied" : ""}`}
                      onClick={() => void handleCopyBookingLink(expert)}
                      aria-label={`Copy direct booking link for ${expert.name}`}
                    >
                      {isCopied ? (
                        <>
                          <Check size={14} aria-hidden="true" />
                          Direct booking link copied
                        </>
                      ) : (
                        <>
                          <Link2 size={14} aria-hidden="true" />
                          Copy direct booking link (0% fee)
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
