# PulseDesk — Zero-Custody, Pay-Per-30s Live Expert & Tutor Desk on Nervos Fiber Network

[![License: MIT](https://img.shields.io/badge/License-MIT-059669.svg)](LICENSE)
[![Fiber Daemon: fnn v0.10.1](https://img.shields.io/badge/Nervos%20Fiber-fnn%20v0.10.1-0f172a.svg)](docs/live-bridge-e2e-proof.json)

> **Hosted Product Interface (Interactive Sandbox + Verified Pudge Proof):** [https://pulsedesk.quiet-ledger-27a12e8884b5.workers.dev](https://pulsedesk.quiet-ledger-27a12e8884b5.workers.dev)  
> **Executive Pitch Deck + Technical Appendix (8-Slide PDF):** [`docs/PulseDesk-Pitch-Deck.pdf`](docs/PulseDesk-Pitch-Deck.pdf) · [Direct PDF Mirror (`v1.0.0`)](https://github.com/janitestkr-collab/pulsedesk/releases/download/v1.0.0/PulseDesk-Pitch-Deck.pdf)  
> **Live Demo Video (1:48 Real 2-Node Pudge Testnet Capture):** [Watch on YouTube](https://youtu.be/_CvFdjhtriA) · [MP4 Mirror (`v1.0.0`)](https://github.com/janitestkr-collab/pulsedesk/releases/download/v1.0.0/demo-pulsedesk.mp4)  
> **Live Pudge Testnet Channel Funding TX:** [`0x26949681a78079...89cee0f` on Pudge Explorer](https://pudge.explorer.nervos.org/transaction/0x26949681a78079ce7add33174a3b04f378af8f54d4f76e7273d7d541489cee0f)  
> **Built for:** *Show Me the Use Case: Fiber Network Product Hackathon* (December 2026)

**PulseDesk** lets learners book 1:1 code mentors, language tutors, and technical advisors without prepaying full-hour blocks or surrendering 25–33% to marketplace middlemen. A **Fiber Hold Invoice** locks an opening 2-minute no-show deposit with instant 100% auto-refund (`cancel_invoice`), payment streams automatically every **30 seconds** straight to the expert in under 200ms with zero platform custody, and every finished session outputs a **Portable Ed25519 Income Certificate** tied directly to on-chain channel funding and HTLC preimage proofs.

---

## System Architecture

![PulseDesk Zero-Custody Dual-Primitive Architecture](docs/architecture.svg)

---

## Product Walkthrough (Zero Crypto Jargon on Consumer Screens)

| 1. Discovery & 0% Direct Booking Link (`?expert=<id>`) | 2. Protected 2-Min Deposit (Instant Auto-Refund) |
| :---: | :---: |
| ![Discovery Desk](docs/screens/01-discovery.png) | ![Hold Shield](docs/screens/02-hold-shield.png) |
| **3. Live 30s Usage Meter & Disconnect Guard** | **4. Portable Ed25519 Income Certificate & Tamper Test** |
| ![Live Meter](docs/screens/03-live-meter.png) | ![Receipt Ed25519 Verifier](docs/screens/04-receipt-ed25519.png) |

---

## The Real-World Problem & Why Only Nervos Fiber Solves It

Independent tutors and software mentors across Southeast Asia, Korea, and global remote markets hit four concrete payment barriers today:

1. **Extractive Marketplace Cuts & Payout Friction:** Preply takes 100% on trial lessons and 18–33% ongoing plus 3–5% FX drag (`$50` withdrawal floor, 7–14 day wait); Codementor takes ~20% plus card fees.
2. **Card Floors Break Pay-Per-Minute Billing:** Stripe's `$0.30 + 2.9%` per-charge floor makes a `$0.25` 30-second slice lose **`122.9%`** to fees (and `$0.50` lose `62.9%`), forcing 60-minute prepayments.
3. **Custodial Escrow & Refund Tickets:** Holding deposits on a platform balance sheet triggers money-transmitter obligations, 5–10 day refund tickets, and friendly-fraud chargebacks.
4. **No Bankable Proof of Cross-Border Freelance Earnings:** Tutors paid off-platform across chat apps lack verifiable income history when applying for local MSME credit or leases.

### Measured Live 2-Node Pudge Testnet Proof (`fnn v0.10.1`, commit `d9b6bbd`)

Full raw JSON evidence: [`docs/live-bridge-e2e-proof.json`](docs/live-bridge-e2e-proof.json)

| Consumer Experience | Underlying Fiber / Crypto Primitive | Live Measured Pudge Proof (`2026-12-09`) |
| :--- | :--- | :--- |
| **Protected 2-Min Deposit Held** | `new_invoice(payment_hash)` + `send_payment` → `Received` (preimage withheld) | Locked in **`121.6–161.2 ms`** (`offered_tlc = 5 CKB`) |
| **No-Show / Bad-Fit Auto-Refund** | `cancel_invoice(payment_hash)` → HTLC fails back to payer | **`89.8 ms`** · **`0 shannons lost`** (`100%` exact refund) |
| **Mutual Join — Opening Block Confirmed** | `settle_invoice(payment_hash, preimage)` | **`28.0 ms`** (`sha256(preimage) === payment_hash`) |
| **Pay-Per-30s Live Usage Meter** | Recurring `new_invoice` + `send_payment` + heartbeat `HTTP 409` Disconnect Guard | **`108.1 ms` / `107.6 ms`** (`81.2 ms` avg; `-7 / +7 CKB` exact delta; `409` guard verified) |
| **Portable Bankable Income Proof** | RFC 8410 **Ed25519** signed receipt binding Pudge TX + HTLC preimage + slice hashes (`0` client PII) | **`5/5`** live API & offline WebCrypto checks PASS; **`+$0.01` tamper caught 100%** |
| **Dollar-Pegged Production Path** | Native `RUSD` UDT whitelisted in `fnn v0.10.1` (`GET /api/protocol/rusd-spec`) | `liveNodeRusdWhitelisted: true` (`code_hash 0x1142755a...`, `8 decimals`) |

---

## Why Zero-Custody Hold + 30s Streaming Beats Alternatives

| Architecture | Platform Custody | No-Show Auto-Refund | 30s Live Streaming & Drop Guard | Portable Income Proof | Direct Take Rate |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Preply / Codementor** | Custodial escrow | Manual ticket (5–10d) | No (30–60m prepaid block) | Walled garden | 18–33% + FX |
| **Stripe Payment Links** | Card processor | Manual refund + chargebacks | Economically impossible (`122.9%` fee floor) | PDF invoice only | `$0.30 + 2.9%` |
| **Custodial Streaming Relays** | **Yes (hosted wallet custody)** | None (no Hold Invoice) | Streaming only | None | Varies |
| **Lump-Sum Milestone Escrow** | Non-custodial | Milestone release only | No per-30s metering / drop guard | Optional | Low |
| **PulseDesk (Nervos Fiber)** | **Zero custody (P2P HTLC)** | **`<90ms` (`cancel_invoice`, `0` loss)** | **Yes (30s slices + `HTTP 409` guard)** | **Yes (Ed25519 + HTLC chain)** | **`0%` BYOC** (`3%` opt-in dir.) |

---

## Engineering Decision Memo: Why Native `fnn v0.10.1` Bridge Over Browser WASM

During prototyping we benchmarked **`@nervosnetwork/fiber-js`** in-browser WASM nodes on CKB Pudge Testnet before committing to our production architecture:

- **Measured Browser WASM Overhead:** **`+645.6 MB` RAM** per node (`>1.3 GB` for a two-node demo), **`2m 06s`** on-chain channel cold-start wait, and **`0 CKB` inbound liquidity** on public testnet `wss://` relays (`thrall` / `onyxia`).
- **Architectural Choice:** Ship an instant-load Cloudflare Worker **Interactive Sandbox** (replaying verified Pudge proofs) paired with a local **Native `fnn v0.10.1` Bridge** today, and target **JoyID Passkey + Hosted LSP** for mainnet (matching Nervos core guidance for mobile consumer apps). Full benchmark notes are documented in [`docs/PulseDesk-Pitch-Deck.pdf`](docs/PulseDesk-Pitch-Deck.pdf) (Slide 7).

---

## Honest Transparency: Live Testnet vs Interactive Sandbox vs Roadmap

| Capability | Status Today | Verification Evidence |
| :--- | :--- | :--- |
| **2-Node `fnn v0.10.1` Hold Cancel (`0` loss) + Settle + 30s Streaming + `409` Guard** | **Live on CKB Pudge Testnet** | [`docs/live-bridge-e2e-proof.json`](docs/live-bridge-e2e-proof.json) · [1:48 Live Video](https://youtu.be/_CvFdjhtriA) |
| **Ed25519 Portable Income Certificate (`POST /api/receipts/verify` + `+$0.01` Tamper Test)** | **Live on BOTH Bridge & Hosted Worker** | `14/14` unit tests + live Pudge & browser E2E verified |
| **Native `RUSD` UDT Wire Spec (`GET /api/protocol/rusd-spec`)** | **Verified on live `fnn v0.10.1`** | `liveNodeRusdWhitelisted: true` (testnet channel funded in `Fibt` CKB) |
| **Hosted URL (`pulsedesk.quiet-ledger-27a12e8884b5.workers.dev`)** | **Interactive Sandbox (Clearly Badged)** | Zero-install judge walkthrough replaying verified Pudge funding TX `0x26949681...` |
| **External Paying Mainnet Users** | **`0` (Honest Hackathon Build)** | No fabricated traction; ready for M1 JoyID + WebRTC + Hosted `RUSD` LSP pilot |

---

## Unit Economics & Single-Player Go-To-Market

- **Phase 1 — 0% Bring-Your-Own-Client ("Link-in-Bio Desk"):** Every expert gets a direct booking link (`/?expert=<id>`) to drop into X, Discord, LinkedIn, or WhatsApp bios. Zero two-sided marketplace cold-start problem.
- **Monetization (Zero Token Subsidies):**
  1. **Free Tier (`0%` direct rail fee):** Unlimited direct links, Hold-Invoice deposit shield, 30s metering, and Portable Ed25519 Income Certificates.
  2. **Pro SaaS (`$12/month` per expert, `>90%` gross margin):** Custom booking domain, calendar sync, CSV tax exports, and managed **`RUSD` LSP inbound liquidity** (`~170` Pro experts breaks even a lean team).
  3. **Optional Discovery Directory (`3%` GMV):** `6x–10x` cheaper than Preply/Codementor, opted into only once experts want inbound learner traffic.
- **SEA / Indonesia Expansion:** Portable Ed25519 income proofs directly unlock MSME credit underwriting for cross-border tutors; licensed local fiat off-ramps (QRIS/IDR, KRW, PHP) are strictly partner-integrated (non-MTL posture).

---

## Workspace & Reproducible Local Verification

```text
packages/shared/   # Domain contracts, unit-economics math, RFC 8410 Ed25519 receipt verifier, RUSD UDT builders
apps/bridge/       # Local Node 20+ Fiber Bridge (:3001) talking JSON-RPC 2.0 to fnn v0.10.1 (:8227 & :8237) + SSE
apps/worker/       # Cloudflare Worker (14.58 KB gzipped, 0 runtime npm deps) serving UI + honest sandbox + verify APIs
apps/web/          # Zero-jargon 5-screen consumer studio, ?expert= deep-links, Ed25519 Certificate UI, RUSD Proof Drawer
docs/              # architecture.svg, PulseDesk-Pitch-Deck.pdf, live-bridge-e2e-proof.json, CKBoost Quest Pack, screens/
```

### 1. Build, Unit Tests (`14/14`) & Worker Bundle Check (`0` External Deps)
```bash
npm ci
npm run build
npm run test:unit
npm run check:worker-bundle
npm --prefix apps/web run build
```

### 2. Run Live Against Real `fnn v0.10.1` Pudge Testnet Nodes
```powershell
# Start two local Pudge Testnet fnn v0.10.1 nodes + Bridge (:3001)
.\scripts\start-local-nodes.ps1 -WithBridge

# Run automated 2-node Hold-Cancel + Hold-Settle + Streaming + Ed25519 Verify + RUSD Spec E2E
npm run test:live-e2e

# Stop nodes cleanly
.\scripts\stop-local-nodes.ps1
```
