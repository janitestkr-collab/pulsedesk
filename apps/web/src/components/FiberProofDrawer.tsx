import { useEffect, useRef, useState } from "react";
import { ExternalLink, X } from "lucide-react";
import {
  HOSTED_TARGET, MAX_QUOTE_SLICES, PUDGE_RUN, quoteRusd, VERIFIED_PUDGE_PROOF,
  type ChannelSnapshot, type ExpertProfile, type FiberRpcAuditEvent,
  type RusdProtocolSpecResponse, type SessionRecord,
} from "@pulsedesk/shared";
import { LOCAL_BRIDGE_BASE_URL, pulseApi, type RailPreference } from "../lib/api";
import facts from "../lib/build-facts.json";

interface Props {
  rail: RailPreference;
  experts: ExpertProfile[];
  channel: ChannelSnapshot;
  selectedId: string | null;
  session: SessionRecord | null;
  disabled: boolean;
  message: string;
  onSwitch: (next: RailPreference) => void;
  onReset: () => void;
  onClose: () => void;
}

const states: Record<string, string> = {
  sandbox: "Sandbox only. No hosted request was sent.",
  not_configured: "No hosted service is configured. The native bridge still works.",
  invalid_config: "Check the endpoint, tenant token and peer key on the bridge.",
  unavailable: "The hosted service did not return a usable channel list.",
  no_matching_channel: "No enabled, private, two-way V2 RUSD channel matched this peer.",
  insufficient_capacity: "No matching channel can cover this quote on its own.",
  capacity_available: "One channel reports enough inbound balance. Routing and settlement remain untested.",
};

function Quote({ rail, experts, selectedId }: Pick<Props, "rail" | "experts" | "selectedId">) {
  const [id, setId] = useState(experts.find(e => e.id === selectedId)?.id || experts[0].id);
  const [count, setCount] = useState("2");
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  const quote = /^(0|[1-9]\d{0,2})$/.test(count) && Number(count) <= MAX_QUOTE_SLICES
    ? quoteRusd(id, Number(count)) : null;
  async function inspect() {
    if (!quote) return;
    setResult("");
    setBusy(true);
    try {
      const remote = await pulseApi.quote(rail, id, quote.slices);
      if (remote.settled !== false || remote.asset !== quote.asset || remote.totalUnits !== quote.totalUnits) {
        throw new Error("Quote mismatch");
      }
      const status = await pulseApi.inspect(rail, id, quote.slices);
      if (status.requiredUnits !== quote.totalUnits || status.targetVersion !== HOSTED_TARGET ||
          (status.state === "capacity_available" && !status.checked)) throw new Error("Status mismatch");
      setResult(states[status.state] || states.unavailable);
    } catch { setResult("Couldn’t confirm this quote. Check the service and try again."); }
    finally { setBusy(false); }
  }
  return <section>
    <h3>Hosted LSP / v{HOSTED_TARGET} target</h3>
    <p>RUSD testnet quote at an assumed $1 peg. This check can read capacity only. It never opens a channel or pays an invoice.</p>
    <div className="quote">
      <label>Expert<select value={id} disabled={busy} onChange={e => { setResult(""); setId(e.target.value); }}>
        {experts.map(e => <option value={e.id} key={e.id}>{e.name}</option>)}
      </select></label>
      <label>30-sec intervals<input inputMode="numeric" value={count} disabled={busy} aria-invalid={!quote}
        onChange={e => { setResult(""); setCount(e.target.value); }} /></label>
    </div>
    <div aria-live="polite">
      {quote ? <p className="quote-value"><b>{quote.total} RUSD</b> including the opening fee
        <code>{quote.totalUnits} units / {quote.totalHex}</code></p> :
        <p className="warning">Enter a whole number from 0 to {MAX_QUOTE_SLICES}.</p>}
    </div>
    <button className="secondary" disabled={busy || !quote} onClick={inspect}>
      {busy ? "Checking…" : rail === "sandbox" ? "Check sandbox quote" : "Read hosted capacity"}
    </button>
    <p role="status">{result}</p>
  </section>;
}

function Evidence() {
  const run = PUDGE_RUN;
  return <section>
    <h3>Pudge recording / 9 Dec 2026</h3>
    <p>Two local v{VERIFIED_PUDGE_PROOF.fnnVersion} nodes. Separate {run.openingCkb} CKB holds tested cancellation and joining.</p>
    <dl className="breakdown">
      <div><dt>Lock, then cancel</dt><dd>{run.refundLockMs} ms / {run.refundMs} ms</dd></div>
      <div><dt>Lock, then settle</dt><dd>{run.joinLockMs} ms / {run.settleMs.toFixed(1)} ms</dd></div>
      <div><dt>Two 1 CKB intervals</dt><dd>{run.slicesMs[0]} ms / {run.slicesMs[1]} ms</dd></div>
      <div><dt>Mean across all 3 payments</dt><dd>{run.meanMs} ms</dd></div>
    </dl>
    <p>Cancellation lost 0 shannons. The second run moved {run.totalCkb} CKB. The on-chain transaction funds the channel.</p>
    <a href={VERIFIED_PUDGE_PROOF.channel.pudgeExplorerUrl} target="_blank" rel="noreferrer">
      View funding transaction <ExternalLink aria-hidden="true" />
    </a>
    <code>{run.fundingTxHash}</code>
  </section>;
}

export function FiberProofDrawer({ rail, experts, channel, selectedId, session, disabled, message,
  onSwitch, onReset, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [events, setEvents] = useState<FiberRpcAuditEvent[]>([]);
  const [spec, setSpec] = useState<RusdProtocolSpecResponse>();
  const [failed, setFailed] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const sandbox = rail === "sandbox";
  useEffect(() => {
    const el = dialog.current!;
    const before = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    let alive = true;
    void pulseApi.getAuditLog(rail).then(data => {
      if (alive) setEvents(prev => [...new Map([...data.events, ...prev].map(e => [e.id, e])).values()].slice(-80));
    }).catch(() => { if (alive) setFailed(true); });
    void pulseApi.getRusdProtocolSpec(rail).then(data => { if (alive) setSpec(data); })
      .catch(() => { if (alive) setFailed(true); });
    const source = sandbox ? null : new EventSource(LOCAL_BRIDGE_BASE_URL + "/api/events");
    source?.addEventListener("audit", e => {
      try {
        const event = JSON.parse(e.data) as FiberRpcAuditEvent;
        if (alive && event.id) setEvents(prev => [...prev.filter(x => x.id !== event.id).slice(-79), event]);
      } catch { if (alive) setFailed(true); }
    });
    return () => { alive = false; source?.close(); };
  }, [rail, sandbox]);

  const certificate = session?.portableReceipt;
  return <dialog ref={dialog} aria-labelledby="tech-title" onCancel={onClose}
    onClick={e => { if (e.target === dialog.current && e.clientX < dialog.current.getBoundingClientRect().left) onClose(); }}>
    <div className="drawer-head">
      <h2 id="tech-title">Technical details</h2>
      <button className="plain" aria-label="Close details" onClick={onClose}><X aria-hidden="true" /></button>
    </div>
    <div className="drawer-body">
      <section>
        <h3>{sandbox ? "Sandbox simulation" : "Local Fiber bridge"}</h3>
        <p>{sandbox ? "This sandbox simulates balances and payments. Its log starts with two archived Pudge events."
          : "Local CKB testnet mode. Demo chat and expert presence are scripted."}</p>
        <p>Available {channel.localBalanceCkb} CKB / Peer {channel.remoteBalanceCkb} CKB</p>
        {message && <p className="warning" role="alert">{message}</p>}
        {session?.state === "ACTIVE" && <p>Billing is paused while you inspect this session.</p>}
        <div className="pair">
          <button className="secondary" disabled={disabled} onClick={() => onSwitch(sandbox ? "live_bridge" : "sandbox")}>
            {sandbox ? "Use local bridge" : "Use sandbox"}
          </button>
          {sandbox && <button className="secondary" disabled={disabled} onClick={() => confirm ? onReset() : setConfirm(true)}>
            {confirm ? "Clear demo sessions" : "Reset sandbox"}
          </button>}
        </div>
        {confirm && <p>This clears sessions and notes for this browser. Close to keep them.</p>}
      </section>
      <Quote rail={rail} experts={experts} selectedId={selectedId} />
      <Evidence />
      <section>
        <h3>Implementation</h3>
        <p>Worker {(facts.raw / 1024).toFixed(2)} KiB raw / {(facts.gzip / 1024).toFixed(2)} KiB gzip (level 9). 0 external runtime dependencies. {facts.tests}/{facts.tests} local tests.</p>
        <p>Ed25519 certificates use a temporary issuer key. A matching key verifies the signed data within that session.</p>
        {certificate && <details><summary>Current certificate</summary>
          <p>Issuer key</p><code>{certificate.issuerPublicKeyHex}</code>
          <p>Signed payload digest</p><code>{certificate.sha256PayloadHash}</code>
          <p>Opening payment hash</p><code>{certificate.openingHoldPaymentHash}</code>
        </details>}
        {failed && <p role="status">Some details couldn’t load. Reopen to retry.</p>}
        <details><summary>{sandbox ? "Sandbox" : "Bridge"} event log ({events.length})</summary>
          <ol className="events">{events.slice().reverse().map(e => <li key={e.id}>
            <code>{e.method} / {e.status}</code>
            {e.simulated ? "Simulated" : sandbox ? "Pudge recording / " + e.latencyMs.toFixed(1) + " ms" : e.latencyMs + " ms"}
            {e.paymentHash && <code>{e.paymentHash}</code>}
          </li>)}</ol>
        </details>
        {spec && <details><summary>Standalone v0.10.1 RUSD examples</summary>
          <p>Reference payloads only. Hosted tenants need external funding and fresh client-generated payment hashes.</p>
          {Object.entries(spec.examples).map(([name, example]) => <details key={name}>
            <summary>{name}</summary><pre>{JSON.stringify(example, null, 2)}</pre>
          </details>)}
        </details>}
      </section>
    </div>
  </dialog>;
}
