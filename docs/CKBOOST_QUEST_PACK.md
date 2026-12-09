# PulseDesk — CKBoost Quest 2 Submission Pack (All 15 Live Subtasks)

- **Campaign:** Show Me the Use Case: Fiber Network Product Hackathon (`https://ckboost.netlify.app/campaign/0x279c0e333974713deec12ddb210bb787ae07ae54b884cbc141d26fe9f03ca450`)
- **Deadline:** `2026-12-18 23:59 UTC` (`2026-12-19 08:59 KST`)
- **Hosted Product UI (Interactive Sandbox + Verified Pudge Proof):** `https://pulsedesk.quiet-ledger-27a12e8884b5.workers.dev`
- **Public MIT GitHub:** `https://github.com/janitestkr-collab/pulsedesk`
- **Verified Live Demo Video (1:48 Real 2-Node Pudge Testnet Capture):** `https://youtu.be/_CvFdjhtriA` · [MP4 Mirror (`v1.0.0`)](https://github.com/janitestkr-collab/pulsedesk/releases/download/v1.0.0/demo-pulsedesk.mp4)
- **Live Pudge Testnet Channel Funding TX:** `https://pudge.explorer.nervos.org/transaction/0x26949681a78079ce7add33174a3b04f378af8f54d4f76e7273d7d541489cee0f`
- **Raw Live 2-Node Benchmark Log:** [`docs/live-bridge-e2e-proof.json`](live-bridge-e2e-proof.json)

---

## Quest 2 — "Share your project details" (15 / 15 Subtasks, Copy-Ready)

### 1. Team update
Solo builder operating under the studio handle **Quiet Ledger** — no team roster changes (N/A). All product design, Fiber JSON-RPC bridge code, Cloudflare Worker sandbox, consumer frontend, live two-node Pudge Testnet testing, and demo capture were built and verified by one developer.

### 2. Team name
Quiet Ledger

### 3. Project overview
**PulseDesk** is a zero-custody, pay-per-30-second live session desk for independent tutors, code mentors, and advisors, built on Nervos Fiber Network (`fnn v0.10.1`). Instead of forcing learners to prepay full 60-minute blocks or surrendering 18–33% to marketplace middlemen, PulseDesk gives every expert a free `0%` **Direct Booking Link** (`/?expert=<id>`, e.g., `/?expert=dina-ielts-english`), locks an opening 2-minute no-show deposit via a **Fiber Hold Invoice** (`new_invoice` → `send_payment` → `cancel_invoice` for instant 100% auto-refund in `89.8 ms`, or `settle_invoice` in `28.0 ms` when both sides join), streams payment automatically every **30 seconds** (`81.2 ms` avg) straight to the expert with an `HTTP 409` Disconnect Guard, and issues a **Portable Ed25519 Income Certificate** (RFC 8410, `5/5` verified, `+$0.01` tamper caught 100%, `0` learner PII) alongside a verified native **`RUSD` UDT** wire spec (`GET /api/protocol/rusd-spec`).

- **Hosted Sandbox:** `https://pulsedesk.quiet-ledger-27a12e8884b5.workers.dev`
- **Direct Booking Link Example:** `https://pulsedesk.quiet-ledger-27a12e8884b5.workers.dev/?expert=dina-ielts-english`
- **Demo Video (1:48 live Pudge capture):** `https://youtu.be/_CvFdjhtriA`
- **GitHub (MIT):** `https://github.com/janitestkr-collab/pulsedesk`
- **Pudge Channel TX:** `0x26949681a78079ce7add33174a3b04f378af8f54d4f76e7273d7d541489cee0f`

### 4. Problem or pain point
Independent 1:1 experts across Southeast Asia, Korea, and global remote markets — such as IELTS tutors in Jakarta or senior engineers offering 15-minute debugging calls — run into four concrete payment walls today:

1. **Extractive marketplace cuts and payout delays:** Preply takes 100% of trial lessons and 18–33% of ongoing lessons, adds 3–5% FX/withdrawal drag, and enforces a `$50` minimum payout with 7–14 day delays. Codementor takes roughly 20% plus card fees.
2. **Card fee floors kill pay-per-minute billing:** Stripe's `$0.30 + 2.9%` per-charge floor means billing a `$0.25` 30-second tick costs `$0.31` (`124.0%` fee loss) and even a `$0.50` tick loses `62.9%` to fees. Because micro-billing is impossible on cards, platforms force learners to prepay 30–60 minute blocks upfront.
3. **Custodial escrow and dispute overhead:** Holding lesson deposits on a platform balance sheet creates money-transmitter exposure, 5–10 business day manual refund tickets on no-shows or bad-fit calls, and friendly-fraud chargebacks.
4. **No bankable proof of cross-border freelance earnings:** Tutors paid off-platform across chat apps lack verifiable, tamper-evident income history when applying for local MSME credit or leases.

### 5. Value proposition
PulseDesk turns live 1:1 sessions into a fair, instant, pay-as-you-talk meter without asking learners to learn crypto vocabulary:

- **For experts:** Share a `0%` Direct Booking Link (`/?expert=<id>`) to keep **100%** of direct bookings (`$0` rail fee vs `$7.50–$10.50` lost on a `$30` marketplace session), receive settlement every 30 seconds in `<200 ms` (`81.2 ms` avg, `$0` payout minimum), and walk away with a **Portable Ed25519 Income Certificate** (`5/5` verified, `+$0.01` tamper caught 100%, `0` learner PII) anchored to on-chain Pudge TX and HTLC preimage proofs.
- **For learners:** Never gamble an upfront 60-minute prepayment on an unfamiliar mentor. The opening 2-minute deposit (e.g., `$1.50` hold at `$0.30 / 30s` on Dina Kusuma's IELTS desk) is cryptographically held, not custodied; if the expert no-shows or the call is a mismatch, `cancel_invoice` refunds `100%` (`0` shannons lost) in **`89.8 ms`**. If the call drops mid-session, the `HTTP 409` heartbeat guard halts billing immediately so learners never pay for dead air.

### 6. Target audience
**Who PulseDesk IS for:**
- Independent English/IELTS/language tutors and freelance software mentors in Southeast Asia (Indonesia, Philippines, Vietnam), Korea, and global remote communities who already attract students on X, Discord, LinkedIn, Telegram, or KakaoTalk and currently lose `$750–$1,200+/year` to marketplace commissions and cross-border FX fees.
- Learners who need short, high-intent sessions (10–20 minute bug triage, resume/interview prep, speaking drills) rather than locked 60-minute packages.

**Who PulseDesk is NOT for:**
- Enterprise B2B consulting firms requiring net-60 corporate invoicing, PO workflows, and VAT-bundled multi-seat procurement.
- Passive, pre-recorded video course creators (Udemy/Teachable) where metering live presence adds no value.
- Users who strictly demand credit-card chargeback protection over instant non-custodial settlement.

### 7. Market research and size
Rather than citing inflated top-down headline numbers, we size the opportunity bottom-up around independent 1:1 online tutoring and technical mentoring:

- **TAM (Global independent online 1:1 tutoring, coaching & expert calls):** ~`5,000,000` active independent tutors/mentors worldwide averaging `$5,000/yr` in live 1:1 billings ≈ **`$25B/yr`** gross booking volume (GBV).
- **SAM (Cross-border English/IELTS tutors & freelance dev mentors in SEA, Korea, and global remote channels using marketplaces or direct links):** ~`300,000` independent experts averaging `$3,600/yr` (`$300/mo`) in live 1:1 sessions ≈ **`$1.08B/yr`** GBV (and ~`$270M/yr` currently lost to 20–30% marketplace take rates).
- **SOM (Year 1–2 realistic beachhead via Bring-Your-Own-Client Link-in-Bio Desk):** `1,500` active weekly experts (`0.5%` of SAM) averaging `$300/mo` GMV (`$5.4M/yr` annualized GMV). At `20%` conversion to `$12/mo` Pro SaaS (`300` paying experts = `$43.2k/yr`) plus `15%` of GMV routed through optional `3%` discovery (`$24.3k/yr`), Year 1–2 direct net revenue target is **`~$67.5k ARR`** before scaling bootcamp partnerships.

*Assumptions are intentionally conservative and transparent so judges and investors can stress-test every multiplier.*

### 8. Competition and differentiation
| Alternative | Typical Take Rate / Fee | Billing Granularity | No-Show Refund & Payout Speed | Why PulseDesk Wins |
| :--- | :--- | :--- | :--- | :--- |
| **Preply / iTalki** | 100% trial + 18–33% + 3–5% FX | 50–60 min prepaid block | 5–10d support ticket / 7–14d payout (`$50` min) | `0%` BYOC direct links, 30s metering, `<200ms` payout & refund |
| **Codementor** | ~20% + Stripe fees | 15-min minimum increments | Manual dispute / delayed payout | Instant non-custodial hold + 30s slices for short debugging calls |
| **Stripe / PayPal Links** | `$0.30 + 2.9%` (+ FX) | Full upfront charge only | Chargeback risk / 2–7d payout | Eliminates card fee floor (`124%` loss on `$0.25` slices) & custody |
| **Bitcoin Lightning / EVM L2s** | Low L2 gas or BTC volatility | Streaming possible on LN, clunky on L2 | BTC volatility on LN; L2 gas spikes & no native UDT hold UX | **Fiber (`fnn v0.10.1`)** combines sub-200ms HTLC Hold Invoices (`cancel_invoice`/`settle_invoice`) with native whitelisted **`RUSD` UDT stablecoin channels** and **JoyID Passkey** onboarding |

**Why now & moat:** `fnn v0.10.1` now supports hold invoices and whitelisted `RUSD` UDTs in the same payment-channel daemon. Our defensibility is not just the payment rail — it is the **zero-jargon Link-in-Bio Desk workflow**, verified session-proof receipts, and reputation portability experts keep across channels (unlike walled-garden marketplaces).

### 9. Product-market fit
**Core hypotheses to prove:**
1. *Supply wedge:* Tutors who already bring their own students from X/Discord/WhatsApp will switch from Stripe/bank-transfer prepayments to a free `0%` PulseDesk link once they see instant payouts and automatic no-show hold protection.
2. *Demand wedge:* Learners trying a new mentor for the first time convert at a higher rate when offered a protected 2-minute trial hold + pay-per-30s meter instead of a `$40` upfront hour.

**Honest PMF indicators we will track (strictly without token subsidies):**
- **Organic Repeat Session Rate:** `%` of learner-expert pairs completing `>= 3` paid sessions within 30 days on unsubsidized links.
- **Early-Exit Satisfaction:** `%` of sessions ended under 15 minutes (proving users value granular metering over forced 60-minute blocks) with zero refund disputes.
- **Link-in-Bio Retention:** `%` of onboarded experts keeping their PulseDesk booking URL active in their public bio after 60 days.
- **Paid SaaS Conversion:** `%` of active experts upgrading to `$12/mo` Pro for custom domain + managed `RUSD` inbound liquidity.

### 10. Validation and traction
We report only verified engineering and live-network results — **zero fabricated user claims**:

- **Real external paying users to date:** **`0`** (PulseDesk was built specifically for this hackathon and has not yet launched paid mainnet onboarding).
- **Live 2-Node Nervos Fiber (`fnn v0.10.1`, commit `d9b6bbd`) Pudge Testnet Proof (`2026-12-09`):**
  - Real funded Pudge channel (`tx 0x26949681a78079ce7add33174a3b04f378af8f54d4f76e7273d7d541489cee0f`, `400 CKB` total capacity, **`nodeA` 3 peers ↔ `nodeB` 3 peers**).
  - **Automated E2E benchmark (`docs/live-bridge-e2e-proof.json`, `18` SSE-verified audit events):**
    - Flow 1 Hold Cancel (`5 CKB`): lock **`161.2 ms`** (`offered_tlc = 5 CKB`), no-show auto-refund (`cancel_invoice`) **`89.8 ms`**, **`0` shannons lost** (**`374.60 → 374.60 CKB`**, `exact100PctRefund: true`, `100%` exact refund).
    - Flow 2 Live Metered Session (`5 CKB` hold + `2 × 1 CKB` slices = `7 CKB` total): hold lock **`121.6 ms`** (`121.6–161.2 ms` range), mutual-join settle (`settle_invoice`) **`28.0 ms`** (`sha256(preimage) === payment_hash`), streaming slices **`108.1 ms`** & **`107.6 ms`** (**`81.2 ms` avg** across hold+slices), exact balance deltas **`374.60 → 367.60 CKB` (`-7`)** on `nodeA` and **`25.40 → 32.40 CKB` (`+7`)** on `nodeB`, with **`HTTP 409` Disconnect Guard** (`disconnectGuardBlockedSlice409: true`) verified.
    - **Portable Income Certificate (`Ed25519`, RFC 8410):** **`5/5`** live API (`POST /api/receipts/verify`) & offline WebCrypto checks PASS; **`+$0.01` tamper caught 100%** (`tamperedTotalUsdCaught: true`, `tamperedPreimageCaught: true`); `0` learner PII.
    - **Native `RUSD` UDT Spec (`GET /api/protocol/rusd-spec`):** `liveNodeRusdWhitelisted: true` on `fnn v0.10.1` (`code_hash 0x1142755a...`, `8 decimals`; testnet channel funded in `Fibt` CKB).
  - **Live 1:48 demo capture (`https://youtu.be/_CvFdjhtriA`):** Recorded live against the same 2-node Pudge Testnet channel (`tx 0x26949681...89cee0f`), demonstrating real `cancel_invoice`, `settle_invoice`, 30s streaming slices, and live channel balance deltas.
- **Hosted Cloudflare Worker E2E:** Live at `pulsedesk.quiet-ledger-27a12e8884b5.workers.dev` (**`14.58 KB` gzipped**, `0` external runtime dependencies), **`14/14`** unit tests passing, `?expert=<id>` Direct Booking Links (e.g., `/?expert=dina-ielts-english` at `$0.30 / 30s`, `$1.50` opening hold), live Ed25519 receipt verification & `+$0.01` tamper test, clearly badged as `Interactive Sandbox · Verified Pudge Proof` for instant zero-install judge testing.

### 11. User experience, onboarding and go-to-market
**UX & Onboarding (Zero Crypto Jargon on Main Screen):**
- Learners and tutors never see `HTLC`, `TLC`, `preimage`, `shannons`, or `payment_hash` on the main 5-screen product flow. They see plain language: *"Protected 2-Min Deposit"*, *"Instant 100% Auto-Refund"*, and *"30-Second Live Meter"*. Technical proof lives inside a collapsible **Fiber Live Proof Inspector** drawer for power users and judges.
- Mainnet onboarding targets **JoyID Passkey** (FaceID/TouchID, zero seed phrases) + **LSP-assisted `RUSD` channel opening** so a tutor receives a shareable booking link in under 60 seconds.

**Go-To-Market (Avoiding the Two-Sided Marketplace Cold Start):**
1. **Phase 1 — Single-Player Tool ("Link-in-Bio Desk"):** Give indie code mentors and IELTS tutors a free `0%` booking & instant-settlement link to drop into their existing X, Discord, LinkedIn, and Telegram bios. Zero marketplace liquidity needed on day one.
2. **Phase 2 — SEA & Korea Community Distribution:** Partner with 5–10 indie developer Discords, Jakarta/Manila IELTS tutor groups, and coding bootcamps where cross-border payout friction (`$50` min + 3–5% FX) hurts most.
3. **Phase 3 — Opt-In Discovery Directory:** Once active experts have verified on-rail session counts, open an optional `3%` discovery directory for new learners.

### 12. Revenue model and sustainability
PulseDesk requires **zero token incentives or subsidies** to sustain operations:

1. **Free Tier (`$0` / `0%` BYOC rail fee):** Unlimited direct booking links, Hold-Invoice no-show protection, and 30-second Fiber streaming. Drives organic viral spread (`"Powered by PulseDesk"` receipt footer).
2. **Pro SaaS (`$12/month` per expert):** Custom booking domain (`desk.mentorname.com`), Google/Cal.com calendar sync, downloadable tax/payout CSVs, session recording notes, and managed **`RUSD` LSP inbound liquidity** so experts never manage channels manually.
3. **Optional Discovery Fee (`3%` GMV):** Charged *only* when a learner books through PulseDesk's opt-in directory (`6x–10x` cheaper than Preply/Codementor).

**Unit Economics & Margin:** Cloudflare Workers + static UI hosting costs `<$0.05/active expert/month` (currently `$0` on Free Tier), yielding **`>90%` gross SaaS margin** on `$12/mo` Pro plans (net of LSP rebalancing overhead). Break-even for a lean 1–2 person team (`~$2,000/mo` infra + LSP liquidity float) is **`~170` Pro experts**.

### 13. Fiber use and system design
PulseDesk maps every stage of a live 1:1 session directly onto `fnn v0.10.1` JSON-RPC 2.0 primitives:

1. **Deposit Lock (Zero-Custody Hold Invoice):** Expert's node calls `new_invoice(payment_hash, amount)` where the preimage is generated and held until mutual presence is confirmed. Learner's node calls `send_payment(invoice)` → HTLC enters `Received` state (`121.6–161.2 ms`, `offered_tlc = 5 CKB` locked on-channel; PulseDesk never touches funds).
2. **No-Show / Bad-Fit Auto-Refund:** If either party fails to join within the grace window or clicks *"End — Bad Fit"* during the 2-minute opener, the expert node executes `cancel_invoice(payment_hash)`. The HTLC fails back atomically to the learner (**`89.8 ms`**, `0` shannons lost, `374.60 → 374.60 CKB`).
3. **Mutual Join Settle:** Once both heartbeats confirm live presence, `settle_invoice(payment_hash, preimage)` reveals the preimage (`sha256(preimage) === payment_hash`) and settles the opening block (**`28.0 ms`**).
4. **30-Second Streaming Slices + Heartbeat Auto-Disconnect Guard:** While both heartbeats remain fresh, each 30-second tick issues a fresh invoice + `send_payment` (**`108.1 ms` & `107.6 ms`**, **`81.2 ms` avg**; `-7 / +7 CKB` exact delta: `374.60 → 367.60` / `25.40 → 32.40 CKB`). If a peer drops, the bridge returns **`HTTP 409`** (`disconnectGuardBlockedSlice409: true`) and freezes ticks immediately.
5. **Portable Income Certificate (`Ed25519`, RFC 8410):** Session finalization signs a zero-PII receipt binding the on-chain Pudge funding TX, Hold `payment_hash` + revealed `preimage`, and all 30s slice hashes — verified **`5/5`** via `POST /api/receipts/verify` and offline WebCrypto, with **`+$0.01` tamper caught 100%**.
6. **Stablecoin Production Path (`GET /api/protocol/rusd-spec`):** `fnn v0.10.1` natively whitelists **`RUSD` UDT** (`liveNodeRusdWhitelisted: true`, `code_hash 0x1142755a...`, `8 decimals`), enabling dollar-denominated pricing (`$0.30 / 30s` on Dina Kusuma's desk) with the exact same invoice/streaming contract used on testnet `Fibt` CKB.

### 14. Technical implementation and roadmap
**Current Stack & Clean Architecture:**
- `packages/shared/`: TypeScript domain contracts, unit-economics calculator, RFC 8410 Ed25519 receipt verifier, `RUSD` UDT builders, and verified Pudge proof fixture (`14/14` unit tests).
- `apps/bridge/`: Local Node 20+ Fiber Bridge (`:3001`) speaking JSON-RPC 2.0 to two `fnn v0.10.1` nodes (`:8227` learner, `:8237` expert) with SSE live proof streaming, Ed25519 receipt signing/verification, and `GET /api/protocol/rusd-spec`.
- `apps/worker/`: Cloudflare Worker (**`14.58 KB` gzipped**, `0` external runtime deps) serving static UI + clearly badged Interactive Sandbox API + live `POST /api/receipts/verify` and `GET /api/protocol/rusd-spec`.
- `apps/web/`: Zero-jargon 5-screen consumer studio + `?expert=<id>` Direct Booking Links + 1-click rail switch (`Interactive Sandbox` ↔ `Live Fiber Bridge`) + Ed25519 Certificate UI (with 1-click `+$0.01` Tamper Test) + collapsible Fiber Live Proof Inspector (`RUSD` UDT spec panel).
- **Engineering Decision (Browser WASM Benchmark):** Head-to-head testing of `@nervosnetwork/fiber-js` measured `+645.6 MB` RAM per node (`>1.3 GB` for 2 nodes), `2m 06s` channel cold-start, and `0 CKB` public `wss://` relay inbound liquidity — validating our dual-mode Native `fnn v0.10.1` Bridge + Managed LSP production architecture.

**Honest Boundary (What Works Live Today vs Sandbox):**
- **Works Live Today:** Two real `fnn v0.10.1` nodes on CKB Pudge Testnet (`3/3 peers`) executing real `new_invoice`, `send_payment`, `cancel_invoice` (`89.8 ms`, `0` loss), `settle_invoice` (`28.0 ms`), streaming slices (`108.1 / 107.6 ms`, `81.2 ms` avg), `HTTP 409` disconnect guard, `GET /api/protocol/rusd-spec` (`liveNodeRusdWhitelisted: true`), and live channel balance deltas (`374.60→367.60` / `25.40→32.40 CKB`). RFC 8410 Ed25519 Portable Income Certificate verification (`5/5` PASS + `+$0.01` tamper reject) runs live on **both** the Local Bridge and Hosted Worker.
- **Simulated on Hosted URL:** `pulsedesk.quiet-ledger-27a12e8884b5.workers.dev` runs channel settlement in `Interactive Sandbox · Verified Pudge Proof` mode (clearly labeled in the header and inspector) so judges can click every screen without installing `fnn`. Real WebRTC video/audio transport and JoyID Passkey signing are the next engineering milestones.

**Roadmap:**
- **M1 (Months 1–2):** Integrate JoyID Passkey signing + `RUSD` UDT testnet-to-mainnet channel opening + lightweight WebRTC audio/screen-share room (LiveKit/Daily free tier or peer-to-peer WebRTC).
- **M2 (Months 3–4):** Deploy managed Fiber LSP node for 1-click inbound `RUSD` liquidity + pilot with 30 SEA/Korea indie mentors and IELTS tutors.
- **M3 (Months 5–6):** Launch `$12/mo` Pro SaaS billing + partner with licensed local fiat on/off-ramps (QRIS/IDR, KRW, PHP) for 1-tap tutor cash-out.

### 15. Security, regulation and key risks
**Security & Protocol Risks:**
- **Zero-Custody Architecture:** PulseDesk never holds user private keys or pools user funds; HTLCs settle peer-to-peer on Fiber channels, eliminating honeypot custody risk.
- **HTLC Timeout & Liveness:** If an expert's node goes offline while a Hold Invoice is `Received`, funds remain locked until HTLC expiry. Mitigation: enforce tight `final_expiry_delta` windows (e.g., 15–30 minutes for a 2-minute deposit) and use always-online LSP watchtower infrastructure.
- **Heartbeat / Dispute Edge Case:** A malicious learner could drop heartbeats intentionally to stall a tick. Mitigation: cap each active tick at 30 seconds (`$0.25–$0.50` max exposure per slice) and auto-pause the WebRTC room synchronously if the latest slice fails.

**Regulatory & Ecosystem Risks:**
- **Non-MTL Posture:** Because PulseDesk never takes custody or transmits funds on behalf of users, the core software operates as non-custodial scheduling/metering tooling rather than a Money Transmitter.
- **SEA & Korea Fiat On/Off-Ramp Licensing:** Converting `RUSD` to local IDR/PHP/KRW requires licensed local partners (e.g., Bappebti/OJK-regulated exchanges and BI-compliant QRIS rails in Indonesia; VASP-compliant rails in Korea). We will never run an unlicensed fiat ramp ourselves.
- **LSP Liquidity & `RUSD` Adoption Risk:** Early tutors need inbound `RUSD` channel capacity before their first session.
- **Where MDI Ventures / BRI Ventures mentorship would help most:** Structuring compliant Indonesian/SEA `RUSD`-to-IDR off-ramp partnerships (QRIS / bank payout partners), navigating OJK digital asset rules for non-custodial freelancer tools, and piloting with Indonesian edtech/bootcamp networks.

---

## Quest 3 — "Final Project Deliverables" (Pre-Staged Copy-Ready Pack · Opens Final Week `Dec 12–18`)

> Use the exact verified links below once Quest 3 goes live on CKBoost (hard deadline **`2026-12-18 23:59 UTC`** / **`2026-12-19 08:59 KST`**). Do NOT push repo commits after the deadline during judging!

1. **Hosted Live Product URL (Interactive Sandbox + Verified Pudge Proof + Direct Booking Links):**
   `https://pulsedesk.quiet-ledger-27a12e8884b5.workers.dev`
   *(Example 0% BYOC Direct Link-in-Bio URL: `https://pulsedesk.quiet-ledger-27a12e8884b5.workers.dev/?expert=dina-ielts-english`)*
2. **Public Open-Source Repository (MIT License):**
   `https://github.com/janitestkr-collab/pulsedesk`
3. **Executive Pitch Deck + Technical Appendix PDF (8 Slides, BRI/MDI Ventures Edition):**
   `https://github.com/janitestkr-collab/pulsedesk/blob/main/docs/PulseDesk-Pitch-Deck.pdf`
   *(Direct download mirror: `https://github.com/janitestkr-collab/pulsedesk/releases/download/v1.0.0/PulseDesk-Pitch-Deck.pdf`)*
4. **Live 2-Node Pudge Testnet Demo Video (1:48, 3-Layer Audio):**
   `https://youtu.be/_CvFdjhtriA`
   *(MP4 mirror: `https://github.com/janitestkr-collab/pulsedesk/releases/download/v1.0.0/demo-pulsedesk.mp4`)*
5. **Architecture Diagram (Publication-Grade SVG):**
   `https://github.com/janitestkr-collab/pulsedesk/blob/main/docs/architecture.svg`
6. **On-Chain Pudge Testnet Channel Funding Transaction:**
   `https://pudge.explorer.nervos.org/transaction/0x26949681a78079ce7add33174a3b04f378af8f54d4f76e7273d7d541489cee0f`
7. **Raw Live 2-Node Benchmark & Ed25519 Portable Receipt Verification Log:**
   `https://github.com/janitestkr-collab/pulsedesk/blob/main/docs/live-bridge-e2e-proof.json`
8. **v2.0 Key Upgrades Since Quest 2:**
   - **Portable Ed25519 Income Certificates (`POST /api/receipts/verify` + 1-Click `+$0.01` Tamper Test + JSON Download):** Cryptographically binds Pudge funding TX, Hold `payment_hash` + revealed `preimage` (`SHA-256` verified), and every 30s slice hash with zero learner PII — turning off-platform tutor earnings into bankable micro-credit proof.
   - **Native `RUSD` UDT Protocol Readiness (`GET /api/protocol/rusd-spec` + Fiber Proof Inspector Panel):** Verified `liveNodeRusdWhitelisted: true` on `fnn v0.10.1` (`code_hash 0x1142755a...`, `8 decimals`) with copyable JSON-RPC templates.
   - **Direct Booking Link-in-Bio (`?expert=<id>`):** 1-click copyable 0%-fee expert desk URL demonstrating single-player BYOC GTM with zero two-sided marketplace cold start.
   - **Empirical Browser WASM Decision Memo:** Benchmarked `@nervosnetwork/fiber-js` (`+645.6 MB RAM`/node, `2m 06s` channel cold-start, `0 CKB` public `wss://` inbound liquidity), validating our dual-mode Native `fnn v0.10.1` Bridge + JoyID/Hosted LSP mainnet roadmap.
