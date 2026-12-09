# PulseDesk — Zero-Custody, Pay-Per-30s Live Expert & Tutor Desk on Nervos Fiber Network

[![License: MIT](https://img.shields.io/badge/License-MIT-059669.svg)](LICENSE)

> **Hosted Product Interface (Interactive Sandbox + Verified Pudge Proof):** [https://pulsedesk.quiet-ledger-27a12e8884b5.workers.dev](https://pulsedesk.quiet-ledger-27a12e8884b5.workers.dev)  
> **Live Demo Video (1:48 Real 2-Node Pudge Testnet Capture):** [Watch on YouTube](https://youtu.be/_CvFdjhtriA) · [MP4 Mirror (`v1.0.0` Release)](https://github.com/janitestkr-collab/pulsedesk/releases/download/v1.0.0/demo-pulsedesk.mp4)  
> **Live Pudge Testnet Channel Funding TX:** [`0x26949681a78079...89cee0f` on Pudge Explorer](https://pudge.explorer.nervos.org/transaction/0x26949681a78079ce7add33174a3b04f378af8f54d4f76e7273d7d541489cee0f)  
> **Built for:** *Show Me the Use Case: Fiber Network Product Hackathon* (December 2026)

**PulseDesk** lets learners book 1:1 code mentors, language tutors, and advisors without prepaying full-hour blocks or losing 25–33% to marketplace middlemen. A **Fiber Hold Invoice** protects the opening 2-minute no-show deposit with instant 100% auto-refund (`cancel_invoice`), and once the live session starts, payment streams automatically every **30 seconds** straight to the expert in under 200ms with zero platform custody.

---

## The Real-World Problem & Why Only Fiber Solves It

Independent tutors and technical mentors across Southeast Asia, Korea, and global freelance markets hit three broken payment walls on legacy platforms:

1. **Extractive Platform Cuts & 14-Day Payout Delays:** Preply takes 100% on trial lessons and 18–33% ongoing commission plus 3–5% FX/withdrawal friction (`$50` minimum payout); Codementor takes ~20% plus Stripe fees.
2. **Card Floors Kill Pay-Per-Minute Billing:** Stripe's `$0.30 + 2.9%` per-charge floor makes a `$0.50` 30-second live session tick **62.9% fee-negative**, forcing learners into risky 60-minute prepayments.
3. **Escrow Custody & Chargeback Overhead:** Holding deposits on a platform balance sheet triggers money-transmitter risk, manual refund tickets, and friendly-fraud chargebacks.

### How PulseDesk Uses Nervos Fiber (`fnn v0.10.1`)

| User Experience (Zero Crypto Jargon) | Underlying Fiber Network Primitive | Live Measured Pudge Testnet Proof |
| :--- | :--- | :--- |
| **Protected 2-Min Deposit Held** | `new_invoice(payment_hash)` + `send_payment` → `Received` (preimage withheld until mutual join) | Locked in **`107.8 ms`** (`offered_tlc = 5 CKB`) |
| **No-Show / Bad-Fit Instant Auto-Refund** | `cancel_invoice(payment_hash)` → HTLC fails back to payer | **`76.6 ms`** · **`0 shannons lost`** (100% refunded) |
| **Session Start — Opening Block Confirmed** | `settle_invoice(payment_hash, preimage)` on mutual join | **`92.8 ms`** (`sha256(preimage) === payment_hash`) |
| **Pay-Per-30s Live Usage Meter** | Recurring `new_invoice` + `send_payment` per active slice + heartbeat Auto-Disconnect Guard | **`108.2 ms` / `120.6 ms`** per slice (`-7.00 / +7.00 CKB` exact delta) |
| **Dollar-Pegged Production Path** | Native `RUSD` UDT whitelisted in `fnn v0.10.1` (`udt_type_script`) | Zero UX change from testnet `Fibt` CKB |

---

## Honest Transparency: What Is Real vs What Is Sandbox

Per hackathon rules, we explicitly separate hosted convenience from live local Fiber execution:

- **Hosted Cloudflare URL (`pulsedesk.quiet-ledger-27a12e8884b5.workers.dev`) — `Interactive Sandbox · Verified Pudge Proof`:** Lets any judge click through the full 5-screen product immediately with zero local install. Sandbox balances replay our real captured Pudge Testnet channel (`tx 0x26949681...`) and clearly display the `Interactive Sandbox` badge everywhere.
- **Local Live Mode (`http://127.0.0.1:3001`) — `Live Fiber Bridge (fnn v0.10.1)`:** Connects the exact same frontend (1-click rail switch in the top bar) to two real `fnn v0.10.1` nodes funded on CKB Pudge Testnet (`https://testnet.ckbapp.dev/`). Full raw live capture log: [`docs/live-bridge-e2e-proof.json`](docs/live-bridge-e2e-proof.json).

---

## Unit Economics & Go-To-Market

| Metric | Incumbent (Preply / Codementor) | PulseDesk on Fiber |
| :--- | :--- | :--- |
| Billing Granularity | 30–60 min prepaid block | **30-second live streaming slices** |
| No-Show / Bad-Fit Refund | Manual support ticket, 5–10 days | **`cancel_invoice` in `<200ms`, `$0` fee** |
| Expert Payout Wait | 7–14 days (`$50` min) | **Instant (`<200ms`), `$0` min** |
| Total Fee on `$30` Session | `$7.50 – $10.50` (**25–35%**) | **`$0.00`** direct link (optional `3%` discovery) |

- **Monetization:** (1) **0% fee Bring-Your-Own-Client ("Link-in-Bio Desk")** for viral zero-chicken-and-egg adoption among tutors & dev mentors on X/Discord/LinkedIn, (2) **`$12/mo` Pro SaaS** (custom booking domain, calendar sync, managed `RUSD` LSP liquidity), (3) optional **`3%`** marketplace discovery fee (`8x–10x` cheaper than Preply).
- **SEA & Global Rollout:** Start with indie code mentors and English/IELTS tutors losing `$900+/yr` to platform cuts → enable invisible **JoyID Passkey + `RUSD` stablecoin channels** → partner with Indonesian/SEA bootcamps and licensed QRIS/e-wallet on/off-ramps.

---

## Workspace & Local Verification

```text
packages/shared/   # Domain types, unit-economics math, verified Pudge proof fixture
apps/bridge/       # Local Node 20+ Fiber Bridge (:3001) talking JSON-RPC 2.0 to fnn v0.10.1 (:8227 & :8237)
apps/worker/       # Cloudflare Worker (10.96 KB gzipped, 0 runtime deps) serving static UI + honest sandbox API
apps/web/          # Zero-jargon 5-screen consumer studio + collapsible Fiber Live Proof Inspector drawer
docs/              # Live 2-node Pudge E2E proof JSON & demo assets
```

### Run Unit Tests & Build
```bash
npm ci
npm run build
npm run test:unit
npm run check:worker-bundle
```

### Run Live Against Real `fnn v0.10.1` Pudge Testnet Nodes
```powershell
# 1. Start two local Pudge Testnet fnn v0.10.1 nodes + Bridge (:3001)
.\scripts\start-local-nodes.ps1 -WithBridge

# 2. Run automated 2-node Hold-Cancel + Hold-Settle + Streaming Slices E2E
npm run test:live-e2e

# 3. Stop cleanly
.\scripts\stop-local-nodes.ps1
```
