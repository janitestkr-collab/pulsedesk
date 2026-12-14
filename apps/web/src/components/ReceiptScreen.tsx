import { useState } from "react";
import { CheckCircle2, Download, FileCheck2, RotateCcw } from "lucide-react";
import {
  CARD_EXAMPLE, verifyPortableReceipt,
  type PortableIncomeReceipt, type SessionRecord,
} from "@pulsedesk/shared";
import { usd } from "../lib/format";
import { pulseApi, type RailPreference } from "../lib/api";

type Verdict = { message: string; success: boolean };
type Check = "original" | "changed" | "file";

function Certificate({ receipt, rail }: { receipt: PortableIncomeReceipt; rail: RailPreference }) {
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [busy, setBusy] = useState<Check | null>(null);
  async function verify(kind: Check, file?: File) {
    setBusy(kind);
    setVerdict(null);
    try {
      if (file && file.size > 262144) throw new RangeError();
      const candidate = file ? JSON.parse(await file.text()) as unknown
        : kind === "changed" ? { ...receipt, totalUsd: Number((receipt.totalUsd + 0.01).toFixed(2)) } : receipt;
      const pin = receipt.issuerPublicKeyHex;
      // A selected file never leaves the browser. Pin the original session's issuer.
      const local = await verifyPortableReceipt(candidate, { expectedIssuerPublicKeyHex: pin });
      const source = file ? local : await pulseApi.verifyReceipt(rail, candidate as PortableIncomeReceipt, pin);
      const matches = local.valid && source.valid && local.checks.length === 5 &&
        local.recomputedSha256PayloadHash === receipt.sha256PayloadHash;
      if (kind === "changed") {
        const detected = !local.payloadHashValid && !local.ed25519Valid && !source.valid;
        setVerdict({ success: detected, message: detected
          ? "A 1¢ change broke the signature. Your original is unchanged."
          : "The change test was inconclusive. Check the original again." });
      } else {
        setVerdict({ success: matches, message: matches
          ? "5/5 checks passed. The signature and amount match this session."
          : "This certificate doesn’t match the signed session. Keep your original." });
      }
    } catch {
      setVerdict({ success: false, message: file
        ? "Choose the saved certificate for this session, up to 256 KB."
        : "Unable to check the certificate. Try again in a current browser with a secure connection." });
    } finally { setBusy(null); }
  }

  function download() {
    const href = URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = href;
    link.download = "PulseDesk-" + receipt.sessionId + ".json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  return <section className="certificate sheet">
    <div className="seal-badge"><FileCheck2 className="seal" aria-hidden="true" /></div>
    <h2>Portable income certificate</h2>
    <p>Save the signed demo record for {receipt.expertName}. Its signature covers the amount and session details.</p>
    <p className="muted">The check confirms the record is intact. It can’t establish identity or real income.</p>
    <button className="primary wide" onClick={() => verify("original")} disabled={!!busy}>Verify certificate</button>
    <div className="pair">
      <button className="secondary" onClick={download}><Download aria-hidden="true" /> Save certificate</button>
      <button className="secondary" disabled={!!busy} onClick={() => verify("changed")}>Test a 1¢ change</button>
    </div>
    <div role="status" className="result">
      {busy ? <p className="checking">Checking…</p> : verdict && <p className={verdict.success ? "positive seal-reveal" : "warning seal-reveal"}>{verdict.message}</p>}
    </div>
    <details className="import">
      <summary>Check a saved copy</summary>
      <label>Choose this session’s file. It stays on this device.
        <input type="file" accept=".json,application/json" disabled={!!busy} onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void verify("file", file);
        }} />
      </label>
    </details>
  </section>;
}

export function ReceiptScreen({ session, rail, onHome }: {
  session: SessionRecord; rail: RailPreference; onHome: () => void;
}) {
  const receipt = session.receipt!;
  const cert = session.portableReceipt || receipt.portableReceipt;
  const refunded = receipt.outcome === "CANCELLED_REFUNDED";
  const mismatch = refunded && receipt.shannonsLost > 0;
  return <section className={(refunded ? "narrow " : "") + "stage-enter"} data-screen="receipt">
    <div className={refunded ? "" : "receipt-grid"}>
      <div className="sheet receipt">
        <div className="seal-badge seal-reveal"><CheckCircle2 className="seal" aria-hidden="true" /></div>
        <h1>{mismatch ? "Check the refund" : refunded ? "Deposit returned" : "Session receipt"}</h1>
        <p className="receipt-sub">{session.expert.name} · {session.expert.role}</p>
        <dl className="breakdown">
          {refunded ? <>
            <div><dt>{mismatch ? "Original deposit" : "Returned to your budget"}</dt><dd className="emerald">{usd(receipt.refundedUsd)}</dd></div>
            <div><dt>No-show fee</dt><dd className="emerald">$0.00</dd></div>
          </> : <>
            <div><dt>Opening fee</dt><dd>{usd(receipt.openingHoldUsd)}</dd></div>
            <div><dt>{receipt.streamingSlicesCount} × 30 sec at {usd(session.rateUsdPerSlice)}</dt><dd>{usd(receipt.streamingUsd)}</dd></div>
            <div><dt>Platform fee (0%)</dt><dd className="emerald">{usd(receipt.economics.pulsedesk.platformFeeUsd)}</dd></div>
          </>}
          <div className="total"><dt>Total paid</dt><dd>{usd(receipt.totalPaidUsd)}</dd></div>
        </dl>
        <p className="outcome-line">{mismatch ? "The reservation was cancelled, but the balance is lower than expected. Check technical details before booking again."
          : refunded ? "You cancelled before joining. No opening fee was charged ($0 no-show fee)."
          : session.expert.name + " earned " + usd(receipt.expertInstantNetUsd) + " in the demo."}</p>
        {!refunded && <details className="comparison">
          <summary>Why bill in 30-second steps?</summary>
          <p>On a separate {usd(CARD_EXAMPLE.amount)} US domestic card payment, Stripe’s 2.9% + $0.30 comes to{" "}
            <strong className="crimson">${CARD_EXAMPLE.fee.toFixed(4)} ({CARD_EXAMPLE.percent}%)</strong> before rounding. This example excludes batching.
            No card was charged here.</p>
        </details>}
      </div>
      {!refunded && (cert ? <Certificate receipt={cert} rail={rail} /> :
        <p role="alert">No signed certificate was returned for this session.</p>)}
    </div>
    <div className="finish">
      <button className="secondary" onClick={onHome}><RotateCcw aria-hidden="true" /> Back to experts</button>
    </div>
  </section>;
}
