# PulseDesk — Winning-Bar Rubric, Competitive Gap Analysis & Squad Action Plan (W2 / W3 / W4)

> **Prepared by:** Worker 1 (Research · Winning Bar · Strategy Advisor)  
> **Target Outcome:** Upgrade `PulseDesk` from **Top 5–10 (`$500–$1,000`)** to **1st–3rd Place (`$3,000–$6,500`)** before `2026-12-18 23:59 UTC` (`2026-12-19 08:59 KST`).  
> **Strategic Reality Check (Dec 9, 2026):** Two formidable rivals define the exact podium bar we MUST clear:  
> 1. **`solutiono1/serio`** (overall technical/financial-inclusion bar: Ed25519 portable income proof + CKB anchor + 100/100 Hold Invoice escrows + 8 screenshots — *but lump-sum only, no streaming, no demo video, live DB currently down `/health db:false`, proprietary*).  
> 2. **`cyberhooman/sesh`** (**NEW Dec 9 direct vertical rival** in live coaching-by-the-second: real WebRTC + Singapore multi-hop keysend + public live ledger + authentic Indonesian story — *but explicitly CUSTODIAL, ZERO Hold Invoices, ZERO no-show auto-refund, ZERO income proof, ZERO RUSD spec, ZERO business/monetization model*).

---

## 1. Honest 9-Criteria Judging Scorecard (Current Baseline vs Rivals vs v2.0 Target)

Each official criterion from [`talk.nervos.org/t/11371`](https://talk.nervos.org/t/11371) is scored **0–10** honestly (Total = **90 pts**) through the combined **CKB DevRel + BRI/MDI Ventures** lens.

| # | Official Judging Criterion | `PulseDesk v1.0` (Current) | `serio` (Frontrunner) | `sesh` (Direct Rival!) | `ZeroBreak` (Tier-1) | `fiber-paylink` (Tier-2) | `nyebrang` (Tier-2) | **`PulseDesk v2.0` (Target)** | How v2.0 Wins This Criterion |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| 1 | **Functional completeness** | 7.5 | **8.5** *(DB err)* | 8.0 | 8.5 | 7.0 | 7.5 | **9.3** | Full closed loop: Booking/Link-in-Bio → Hold Lock → Cancel Refund (`0` loss) / Settle → 30s Stream → 409 Drop Guard → **Ed25519 Signed Receipt + Live Verifier** |
| 2 | **User flow and experience** | 8.2 | 8.5 | 7.5 | 8.3 | 6.5 | 7.5 | **9.4** | Cal.com × Wise 5-screen polish + **1-click shareable Link-in-Bio URL** + live receipt verifier + mobile 390px perfection + 0ms sandbox click-through |
| 3 | **Relevance to Fiber & CKB** | 8.5 | **9.2** | 8.2 | 8.5 | 8.0 | 8.0 | **9.6** | **ONLY entry proving BOTH Hold Invoices (`cancel`/`settle`) AND 30s Streaming + `RUSD` UDT protocol readiness (`fnn v0.10.1`) + HTLC-bound Ed25519 proof** |
| 4 | **Technical soundness** | 8.0 | **9.0** | 8.5 | 8.2 | 8.2 | 7.2 | **9.4** | Real `fnn v0.10.1` (beats ZeroBreak's `v0.9.0-rc7`), zero-custody (beats Sesh & ZeroBreak), **10-slice + Ed25519 + tamper-reject live E2E benchmark**, zero DB downtime risk |
| 5 | **User friendliness** | 8.8 | 8.0 | 8.2 | 8.0 | 6.2 | 7.6 | **9.5** | 0% crypto jargon on main consumer UI, USD-first pricing, collapsible DevRel Proof Inspector, instant hosted sandbox (beats WASM 2m06s cold-start) |
| 6 | **Market viability** | 8.0 | 7.8 | 6.5 | 7.2 | 7.5 | 8.5 | **9.5** | **BRI/MDI Investor Pitch PDF** + bottom-up TAM/SAM/SOM + `0%` BYOC wedge → `$12/mo` Pro SaaS (>90% margin) + `3%` discovery + portable micro-credit income proof |
| 7 | **Documentation quality** | 7.3 | 8.8 | 8.5 | 8.0 | 8.4 | 8.5 | **9.5** | **Publication-grade SVG architecture diagram**, embedded live desktop+mobile screenshots in README, WASM tradeoff memo, Honesty Table, Quest 2+3 Pack |
| 8 | **Practical usefulness** | 8.3 | 8.5 | 8.5 | 7.8 | 7.5 | 8.0 | **9.4** | Solves BOTH learner fear (2-min protected auto-refund + 30s meter + drop guard) AND tutor pain (+`$900/yr` fee savings + portable bankable income proof) |
| 9 | **Potential for further dev** | 7.8 | 8.6 | 7.0 | 7.4 | 7.2 | 7.5 | **9.3** | Clear non-MTL regulatory posture, `RUSD` UDT drop-in spec, JoyID + Hosted LSP (`@jjy` architecture), BRI/MDI Indonesian bootcamp & QRIS off-ramp synergy |
| | **TOTAL (/ 90)** | **72.4** | **76.9** | **70.9** | **71.9** | **66.5** | **70.3** | **84.9** | **`+12.5` pt lift — Clears `serio` by `+8.0` pts and `sesh` by `+14.0` pts!** |

### Diagnostic Verdict: Why `PulseDesk v1.0` Currently Sits at `#4–#7` (72.4/90)
1. **Against `serio` (76.9/90):** `serio` beats `v1.0` on **cryptographic product depth** (Ed25519 portable income credential + verifier) and **README visual credibility** (8 real screenshots + architecture doc + 100-run evidence table).
2. **Against `sesh` (70.9/90):** Because `sesh` is in our **exact vertical** (*live coaching paid by the second*), a judge comparing the two side-by-side will ask: *"Sesh has real WebRTC + Singapore routing — why does PulseDesk beat Sesh?"* Our README and Pitch Deck MUST make the kill-shot contrast unmistakable: **Sesh is explicitly custodial with zero Hold Invoice protection, zero auto-refund, zero income credential, zero RUSD readiness, and zero business model — PulseDesk delivers zero-custody Hold Invoices + 30s streaming + disconnect guard + portable Ed25519 income proof + complete BRI/MDI SaaS unit economics.**
3. **Against `nyebrang` (70.3/90) & `ZeroBreak` (71.9/90):** `nyebrang` shipped a 66 KB business document targeting BRI/MDI judges, and `ZeroBreak` has an explicit Honesty Table + split-screen Judge Tour. `PulseDesk v1.0` currently lacks a standalone **BRI/MDI Executive Pitch PDF**, lacks **embedded screenshots + SVG architecture diagram in `README.md`**, and has not yet staged **Quest 3 final deliverables**.

---

## 2. The Exact Top 3 High-ROI Upgrades to Lock 1st–3rd Place (`$3,000–$6,500`)

### Upgrade #1 — Cryptographic Portable Income Receipt (`Ed25519` + HTLC Hash Chain) + Protocol-Ready `RUSD` UDT Spec (`+5.8 pts`)
- **Why this is the #1 Podium Multiplier:**
  - Directly neutralizes `serio`'s single strongest differentiator while tying it natively to **BRI Ventures' core micro-SME credit inclusion thesis** (Jakarta IELTS tutors & SEA code mentors earn cross-border income off-platform and get rejected for bank/KUR micro-loans because they lack bankable income proof!).
  - Every settled PulseDesk session binds the **real Pudge funding TX + Hold Invoice `payment_hash` + revealed `preimage` (`SHA-256` verified) + every streaming slice `payment_hash`** into a canonical JSON receipt signed with **Ed25519** (zero client PII leaked; independently verifiable offline or via `POST /api/receipts/verify`, rejecting any 1-byte tamper!).
  - Pairing this with **`GET /api/protocol/rusd-spec`** (exposing the exact `fnn v0.10.1` whitelisted `RUSD` `udt_type_script`, `type_id` `cell_deps`, `open_channel` & `new_invoice` JSON-RPC templates, and USD-pegged 30s slice pricing) proves real protocol mastery beyond CKB-only demos (`ZeroBreak v0.9.0-rc7`, `sesh`, `fiber-paylink`).
- **Bonus Benchmark Multiplier:** Expand `docs/live-bridge-e2e-proof.json` with a **multi-slice live stress proof (e.g., 5–10 consecutive live slices + Hold Cancel 0-loss + Hold Settle + HTTP 409 Disconnect Guard + Ed25519 Signature Verify + Tamper Rejection)** so our empirical evidence table rivals `serio` and `sesh`!

### Upgrade #2 — BRI/MDI Ventures Executive Pitch PDF + Publication-Grade SVG Architecture Diagram + README Visual Overhaul (`+4.7 pts`)
- **Why this wins the BlockDev VC Panel (Markus Liman Rahardja & Alvin Evander):**
  - Neither `serio`, `sesh`, nor `ZeroBreak` ships an investor-grade PDF pitch deck tailored directly to **BRI Ventures** (Indonesia MSME/tutor credit inclusion, portable Ed25519 income proof, OJK/QRIS compliant off-ramp synergy) and **MDI Ventures** (6-pillar screening: Team, Market, Solution, Monetisation `>90%` SaaS gross margin, Traction honesty, Defensibility via BYOC Link-in-Bio + portable reputation).
  - **2-Part Structure (`docs/PulseDesk-Pitch-Deck.pdf`):**
    - *Front Pitch (Executive Slides 1–6):* 5-second Consumer Hook → Quantified Market Pain (`Preply 28%` / `Stripe 124%` floor) → Why Only Fiber (`Hold Invoice + 30s Stream` + Zero-Custody vs Sesh/Serio/Preply matrix) → Live Pudge Testnet Proof & Portable Ed25519 Income Receipt → Bottom-Up TAM/SAM/SOM & `$12/mo` Pro SaaS + `3%` Discovery Unit Economics (`LTV/CAC > 7x`, `~170` Pro experts break-even) → BRI Ventures & MDI Ventures Indonesia/SEA Rollout Synergy.
    - *Back Appendix (Technical & Risk Proof Slides 7–8):* Publication-grade **SVG Architecture Diagram**, **`@nervosnetwork/fiber-js` Browser WASM Engineering Decision Memo (`+645.6 MB` RAM / `2m 06s` cold-start / `0 CKB` `thrall.fiber.channel` inbound liquidity → justifying Native `fnn v0.10.1` + JoyID/Hosted LSP per `@jjy` workshop)**, Honest Live-vs-Sandbox Table, and Non-MTL Regulatory Risk Matrix.
  - **README Visual Upgrade:** Embed `docs/architecture-pulsedesk.svg` + 4 crisp live screenshots (Discovery, Hold Shield, Live Meter + Receipt Ed25519 Verifier, Mobile 390px) directly in `README.md` (matching `serio`/`fotolista`/`sesh`), plus a concise **Zero-Custody vs Alternatives** table and **Honesty Table**.

### Upgrade #3 — Consumer Product "Wow" Loop + Shareable Link-in-Bio Flow + Video v2 & Quest 3 Readiness (`+2.0 pts` + Disqualifier Immunity)
- **Why this locks 1st–3rd place on UX & Completeness:**
  - **1-Click "Copy Link-in-Bio Booking URL" (`?expert=dina-ielts-english`)** on Discovery cards (directly demonstrates our Phase 1 single-player BYOC wedge — clicking the URL deep-links straight into that expert's booking desk, zero marketplace cold-start!).
  - **Interactive Ed25519 Income Credential Card + Live "Verify / Test Tamper" UX** on `ReceiptScreen` (judges click *Verify Signature* → instant cryptographic green checkmark confirming `Ed25519` + `SHA-256(preimage) === payment_hash`, and can download the portable JSON credential!).
  - **`RUSD` UDT Production Spec Panel** inside the collapsible `FiberProofDrawer` (zero jargon on main screen, deep `fnn v0.10.1` protocol proof for CKB DevRel judges inside the drawer!).
  - **Demo Video v2 (2:00–2:10, 3-layer broadcast audio)** showcasing the full upgraded closed loop live on Pudge Testnet (Discovery + Link-in-Bio → Hold Auto-Refund `0` shannons lost → Live 30s Streaming + 409 Drop Guard → **Ed25519 Portable Income Receipt Verification** → `FiberProofDrawer` + `RUSD` Spec), plus **Quest 3 Final Deliverables** pre-staged in `docs/CKBOOST_QUEST_PACK.md`!

---

## 3. Exact Non-Overlapping Action List for Workers 2, 3, and 4

### Worker 2 — Core Engine, Cryptography & Live Testnet Proof (`packages/shared/`, `apps/bridge/`, `apps/worker/`)
1. **Ed25519 Signed Portable Income Receipt & Independent Verifier (In Progress — Verify & Harden):**
   - Canonical JSON payload binding `sessionId`, `expertHandle`, `totalPaidUsd`, `totalPaidCkb`, `slicesCount`, `fundingTxHash`, `holdPaymentHash`, `holdPreimageSha256Verified`, `slicePaymentHashes[]`, `mode` (`live_fiber` vs `sandbox_verified_proof` honestly tagged!), `issuedAt`, `issuerPubkey`, and `signatureEd25519`. **Zero learner PII in portable credential!**
   - Expose `POST /api/receipts/verify` on BOTH `apps/bridge` and `apps/worker` verifying Ed25519 signature + `SHA-256(preimage) === payment_hash` + schema integrity, returning explicit structured failure reasons when tampered (verified in unit tests!).
2. **`RUSD` UDT Protocol Readiness (`GET /api/protocol/rusd-spec` + `FiberRpcClient`):**
   - Support optional `udt_type_script` on `FiberRpcClient.newInvoice` and `open_channel` helpers using the exact verified `fnn v0.10.1` testnet `RUSD` script (`code_hash: 0x1142755a...`, `args: 0x878fcc6f...`, `type_id cell_dep args: 0x97d30b72...`).
   - Return copyable `open_channel` & `new_invoice` JSON-RPC 2.0 payloads for USD-pegged 30s slices (`0.25 RUSD = 0x17d7840`), clearly stating `status: "protocol_ready_testnet_channel_uses_fibt"`.
3. **Live 2-Node Pudge E2E Proof v2 (`npm run test:live-e2e` → `docs/live-bridge-e2e-proof.json`):**
   - Run against real funded Pudge `fnn v0.10.1` nodes proving: Hold Lock → Cancel Refund (`0` shannons lost) → Hold Settle → **5+ consecutive live streaming slices** → Disconnect `HTTP 409` Guard → **Ed25519 Portable Receipt Verify PASS + 1-byte Tamper FAIL** → `GET /api/protocol/rusd-spec` PASS.
   - Keep Cloudflare Worker bundle lightweight (`<25 KB` gzipped, `0` runtime npm deps using Web Crypto `Ed25519` / clean zero-dep verify).

### Worker 3 — Deliverables, Pitch PDF, SVG Diagram, UI/UX Polish & Video (`apps/web/`, `docs/`, `README.md`)
1. **Consumer UI Upgrades (`apps/web/`, keeping 0% crypto jargon on main screens):**
   - **Deep-linkable Link-in-Bio Booking URL (`?expert=<id>`)** + *"Copy Direct Booking Link"* button on expert cards (`DiscoveryScreen`).
   - **Portable Verified Income Receipt Card** on `ReceiptScreen`: displays human-friendly *"Bankable Income Proof (Zero Client PII)"*, **1-click "Verify Cryptographic Proof"** button calling `POST /api/receipts/verify`, **"Test Tamper Detection"** toggle/action, and **"Download JSON Credential"** button.
   - **`RUSD` Stablecoin Readiness Card** inside collapsible `FiberProofDrawer` showing verified `fnn v0.10.1` whitelisted script + copyable JSON-RPC templates + brief WASM vs Native Bridge rationale link.
2. **Publication-Grade Visuals & BRI/MDI Investor Pitch PDF (`docs/`):**
   - Author clean, crisp **`docs/architecture-pulsedesk.svg`** (dual-primitive Hold + 30s Stream + Heartbeat 409 Guard + Ed25519 Credential + `RUSD` UDT flow; zero overlapping labels, readable at 100% scale).
   - Build **`docs/PulseDesk-Pitch-Deck.pdf`** (Front 6-slide Executive BRI/MDI Pitch + Back 2-slide Technical/WASM-Tradeoff/Risk Appendix; visually inspect every page!).
   - Capture 4 crisp high-DPI live screenshots (`docs/screens/discovery.png`, `hold-shield.png`, `live-meter.png`, `receipt-verify.png`, plus `mobile-390.png`) and embed them + `architecture-pulsedesk.svg` cleanly in `README.md`.
3. **Human-Edited README & Quest 2 + Quest 3 Submission Pack (`README.md`, `docs/CKBOOST_QUEST_PACK.md`):**
   - Tighten copy to pass `@chenyukang`'s strict anti-AI-slop bar (concrete, concise, zero filler, zero fabricated traction).
   - Include an explicit **Live vs Interactive Sandbox Honesty Table**, **Why Native `fnn v0.10.1` Bridge Beats Browser WASM (`+645.6 MB` / `2m 06s` / `0 CKB thrall`)**, and a clean **Zero-Custody vs Custodial Streaming & Milestone Alternatives** comparison.
   - Add **Quest 3 — Final Deliverables (All 8 Required Fields)** section to `docs/CKBOOST_QUEST_PACK.md` ready for instant paste once Quest 3 opens on CKBoost.
4. **Demo Video v2 (`docs/demo-pulsedesk.mp4` + YouTube update if approved):**
   - Re-record clean 2:00–2:15 live Pudge testnet walkthrough showcasing Hold Cancel → Live Streaming → 409 Disconnect Freeze → **Ed25519 Portable Income Receipt Live Verification** → `FiberProofDrawer` (`fnn v0.10.1` + `RUSD`), 3-layer broadcast audio (Neural TTS + ducked BGM + SFX), 10/10 frame-by-frame visual QA.

### Worker 4 — Independent Read-Only Red-Team, 3-Tier E2E & G3 Compliance Audit
1. **Cold 9-Criteria Rubric Audit:** Re-score `PulseDesk v2.0` vs `serio` (76.9) and `sesh` (70.9) — require **`>= 82/90`** with zero criterion below `8.5/10`.
2. **Mandatory 3-Tier E2E Verification (`e2e-3tier-qa-standard.md`):**
   - **Big (End-to-End Integration):** Fresh checkout → `npm ci && npm run build && npm run test:unit && npm run check:worker-bundle` → live deployed Cloudflare URL full 5-screen click-through (including `?expert=` deep-link, Hold Cancel, Live Stream, Drop Guard, Ed25519 Verify + Tamper Reject, `FiberProofDrawer` RUSD panel) + local 2-node live `fnn v0.10.1` Pudge E2E (`npm run test:live-e2e`).
   - **Medium (API & Security Contracts):** `POST /api/receipts/verify` rejects mutated amounts/hashes/signatures with explicit error; `GET /api/protocol/rusd-spec` matches `fnn v0.10.1` `testnet/config.yml`; HTTP `409` blocks slice billing when disconnected; strict CSP & zero console errors.
   - **Fine (Visual, Mobile, Accessibility & Media QA):** 1440px desktop + 390px mobile zero horizontal overflow; WCAG AA contrast; zero crypto jargon on main consumer UI; inspect every page of `docs/PulseDesk-Pitch-Deck.pdf`, `docs/architecture-pulsedesk.svg`, README screenshots, and 10–15 extracted frames + `ffprobe` loudness of `demo-pulsedesk.mp4`.
3. **G3 Compliance, PII & Freeze Gate:**
   - Verify **₩0** spend, **0** leaked keys/PII/internal paths (`F:\AutonomousWork` never leaked in user-facing UI/PDF/README), **100%** honest sandbox labeling, **0** fabricated users, and remind coordinator to **FREEZE `janitestkr-collab/pulsedesk` commits after Dec 18 23:59 UTC** during judging!
