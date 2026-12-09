# PulseDesk — 4-Pillar Clean-Room Reference & Competitor Intelligence

> **Prepared by:** Worker 1 (Research · Winning Bar · Strategy Advisor)  
> **Snapshot Date:** 2026-12-09 (KST)  
> **Scope & IP Discipline:** Strictly clean-room analysis of public forum result threads, public competitor READMEs/architectures, public consumer UX benchmarks, and official Nervos Fiber `v0.10.1` protocol specs. **Zero code or copy reused.**

---

## Pillar 1 — Past Nervos Community Catalyst (NCC) Solo Winners

To calibrate the exact judging bar of CKB DevRel (`@chenyukang`, `@Hanssen`, `@RetricSu`, `@quake`, `@zhangsoledad`, `@xjd`) and `@neon.bit`, we extracted verified judge commentary from the two immediate predecessor NCC hackathons.

### 1.1 `Clasp` by Drey — Overall Winner (`$5,000`: `$3,000` Cat 1 + `$2,000` Overall Bonus)
*Source: [Gone in 60ms: Fiber Network Infrastructure Hackathon Results (`talk.nervos.org/t/10671`)](https://talk.nervos.org/t/10671) — 66 submissions, 16 shortlisted.*

- **What it built:** Pairing protocol, wallet policy engine, allow-listed Fiber gateway, and TypeScript SDK letting a wallet owner grant scoped, time-boxed, revocable payment access (4 high-level operations only) so browsers/apps never touch raw `fnn` JSON-RPC directly.
- **Exact traits judges praised:**
  1. **Closed-loop completeness:** *"Integration of wallet permissions, sessions, revocation, attack prevention, and SDK access into a single closed loop, calling the result complete, demonstrable, and verifiable."*
  2. **Concrete security/UX gap solved thoroughly:** Addressed a real, painful architectural flaw (unlimited Fiber RPC credential exposure) rather than building a toy wrapper.
  3. **RPC isolation:** Never exposed raw Fiber node JSON-RPC directly to the public browser.
- **Transferable lesson for PulseDesk:** PulseDesk's local bridge (`:3001`) + scoped session state machine (`IDLE → HOLD_LOCKED → ACTIVE → SETTLED/CANCELLED_REFUNDED`) + sealed preimage gatekeeping already mirrors Clasp's safety discipline. Adding **cryptographic receipt verification** closes the full loop from *booking → hold → stream → disconnect guard → portable verifiable proof*.

### 1.2 `PactAgent` by `@Ajay` — 1st Place (`$5,000`)
*Source: [Claw & Order: CKB AI Agent Hackathon Results (`talk.nervos.org/t/10173`)](https://talk.nervos.org/t/10173) — 22 submissions.*

- **What it built:** Milestone-based remote work escrow and payment system on CKB + Fiber with automated deadline monitoring, proof verification, expiry/refund handling, dispute recommendations, and real-time activity logs.
- **Exact traits judges praised:**
  1. **Consumer-grade abstraction:** *"An amazing attempt to simplify milestone-based work payment"* with a UI **"fully optimised for average users."**
  2. **Full-package polish:** *"Commended for its quality and completeness, with a live hosted product, public repository, screenshots, and video all delivered together."*
  3. **Automated edge-case & failure handling:** Highlighted ability to *"advance milestones, handle expiry, process refunds, and manage disputes without manual intervention"* as **"the strongest area of the project."**
  4. **Thoughtful safety posture:** Bounded authority + *"clear architecture with a credible operational model"* solving genuine remote-work payment trust gaps.
- **Transferable lesson for PulseDesk:** PactAgent proves a **solo builder** can take 1st Place (`$5k`–`$6.5k`) by pairing a consumer-first UI with bulletproof automated failure-path handling (PulseDesk's `cancel_invoice` no-show refund + HTTP `409` Heartbeat Auto-Disconnect Guard) and a complete submission bundle (live hosted URL + embedded README screenshots + live-proof demo video + reproducible local code).

### 1.3 Additional Winning Patterns from NCC Top-3 Finishers (`t/10671`, `t/10173`)
| Past Winner | Placement | Specific Judge Praise Relevant to PulseDesk |
| :--- | :--- | :--- |
| **`Fiber LSP Kit` (`@Naz6`)** | 2nd Cat 3 (`$2,000`) | Explicitly praised for *"hold invoices, linked-hash proofs... deliver-or-refund protocol"* and **"the clear separation between its mocked and live modes."** |
| **`FiberNuts` (`@Code3ks`)** | 1st Cat 3 (`$3,000`) | Praised for *"Fiber's UDT-native channel routing... reproducible runbooks, and a deliberate testing approach around pending/failed/unknown payment states."* |
| **`fiber-forge` (`@truthixify`)** | 1st Cat 2 (`$3,000`) | Praised because *"the team had refined a specific idea very well and fully achieved what they set out to build for their target audience."* |
| **`Lightr` (`Loveth`)** | 3rd Cat 2 (`$1,000`) | Praised for tight scope, clear pass/fail signals, and keeping direct node RPC away from the browser. |
| **Judge Warning (`t/10671` Reflections)** | Anti-Pattern | *"Submissions that leaned too heavily on AI, without that layer of human judgment behind them, lacked the uniqueness and character it takes to impress judges."* |

---

## Pillar 2 — Live Dec 2026 Fiber Network Product Hackathon Contenders

A comprehensive GitHub and live-endpoint audit on **2026-12-09** identified **10 active public contenders** targeting *Show Me the Use Case*. Crucially, our Dec 8–9 sweep uncovered **`cyberhooman/sesh`** — a **direct head-to-head vertical rival** ("pay your coach by the second over Nervos Fiber") pushed on **2026-12-09 00:29 UTC**!

### 2.1 Deep-Dive Teardown of Top 5 Benchmark Contenders

#### 1. `solutiono1/serio` — **Current Overall Frontrunner (Freelance Escrow + Income Proof)**
- **Repo / Live:** `github.com/solutiono1/serio` (pushed 2026-12-07) · `https://serio.iamsolution.dev` · Proprietary license (all rights reserved).
- **What it ships:**
  - Non-custodial milestone escrow via `fnn v0.10.1` Hold Invoices (`100/100` benchmarked: lock median `181–260 ms`, settle `126–128 ms`, cancel `5/5` median `284 ms`).
  - **Killer differentiator:** Canonical **Ed25519-signed portable income credential** anchored via SHA-256 digest in a CKB data cell (`0x1ee0a5ce...`), public verification page (totals + period without exposing individual payments), plus `@serio/lender-sdk` for credit underwriting.
  - WebAuthn Passkeys, two-leg atomic `CKB↔RUSD` hold-invoice swap (indicative operator FX), corridor quotes (PH/VN/ID), 3 live Railway `fnn` nodes (`client`, `relay`, `worker`) + Neon Postgres, Playwright UI E2E (`0` console errors), **8 real app screenshots** in README.
- **Measured Weaknesses & Blind Spots:**
  1. **Live backend degradation observed 2026-12-09:** `GET https://api-production-d4df842c.up.railway.app/health` returned `HTTP 200` with **`{"ok":false,"db":false,"nodes":{"client":{"ok":true},"worker":{"ok":true}},"sandboxPay":true}`** — Neon DB connection down/sleeping exposes fragility of always-on free/hobby DB hosting.
  2. **Lump-sum milestone escrow ONLY:** Cannot support continuous pay-per-30s live session streaming or heartbeat disconnect protection.
  3. **Coordinator-held preimage:** Admits *"Trust-minimised, not trustless. The coordinator holds the preimage."*
  4. **No demo video linked in README** and **no public VC/BRI-MDI business deck, bottom-up market sizing, or SaaS unit economics** in top-level README.
  5. **Proprietary license** limits ecosystem reuse vs MIT.

#### 2. `cyberhooman/sesh` — **CRITICAL NEW DEC 9 DISCOVERY (Direct Vertical Rival: Live Coaching by the Second)**
- **Repo / Live:** `github.com/cyberhooman/sesh` (created 2026-12-06, pushed **2026-12-09 00:29 UTC**) · `https://seshcall.vercel.app` · Demo video (3:15): `https://youtu.be/Eap_2o5U2I8` · Solo builder from Indonesia.
- **What it ships:**
  - Exact same consumer wedge ("pay your coach by the second" — Mobile Legends esports coaches in Tangerang, Indonesia ↔ players in Manila/Malaysia).
  - Real **WebRTC audio/video** + self-hosted **coturn** TURN relay (added Dec 9) for mobile networks behind strict NAT.
  - Hosted Jakarta Linux server running 2 live `fnn v0.10.1` nodes routing every **10-second `keysend: true` payment** multi-hop through Nervos' public Singapore node (`fiber-testnet-bootnode-sgp`, `330–376 ms` median, `0.001 CKB` routing fee, `19/19` and `30/30` verified).
  - 2-second browser heartbeat with `3.6–4.6 s` drop detection halting further payments.
  - **Public live ledger** (`seshcall.vercel.app/#ledger`) with real verified call receipts (`7bf22500`) and remarkably authentic, zero-AI-slop README storytelling.
- **Critical Blind Spots (Where PulseDesk Decisively Wins!):**
  1. **EXPLICITLY CUSTODIAL:** README admits *"The player's balance sits on our hosted payer node... This is custodial between the call and the payments."* **PulseDesk is 0% custody via native HTLC Hold Invoices.**
  2. **ZERO Hold Invoice / ZERO No-Show Protection / ZERO Refund Flow:** Uses fire-and-forget `keysend` only — cannot protect opening deposits, cannot demonstrate `cancel_invoice` (`0` shannons lost), and cannot protect against bad-fit sessions.
  3. **ZERO Portable Income Credential:** Coaches receive raw keysend hashes with no lender-verifiable Ed25519 income proof.
  4. **ZERO Business Model, Unit Economics, or Investor Case:** No monetization plan, no SaaS tier, no TAM/SAM/SOM, no fee comparison vs Preply/Codementor/Stripe, and no BRI/MDI Ventures regulatory/off-ramp roadmap.
  5. **Minimalist prototype scope:** Explicitly *"cut on day one: booking, accounts, marketplace, ratings, chat, mobile app, RUSD pricing"* — bare HTML UI without expert discovery, shared workspace, or RUSD protocol spec.

#### 3. `nghiadang391/ZeroBreak` — **Tier-1 Contender (Event Pass & Zero-Breakage Venue Tab)**
- **Repo / Live:** `github.com/nghiadang391/ZeroBreak` (pushed **2026-12-09 03:43 UTC**) · `https://homeserver.tail361061.ts.net:8443` (live 200 OK).
- **What it ships:**
  - 3 independent **`FNN v0.9.0-rc7`** nodes (`Venue Hub`, `Vendor 1`, `Vendor 2`) live 24/7 on CKB Pudge Testnet (`901 CKB` spendable channels).
  - Real on-chain Pudge Event Pass cell (`ZB-MX9VAW1X`, `0x2ca78186...`).
  - Native Hold Invoices (`Open → Received → Paid` & `Received → Cancelled` restoring attendee budget) for pickup pre-orders & cup deposits + 1-tap exit refund.
  - Clean Next.js **30-second Split-Screen Judge Tour UI** + strong Honesty Table.
- **Blind Spots:**
  1. Runs **legacy `FNN v0.9.0-rc7`** (not `v0.10.1` with native `RUSD` UDT whitelisting).
  2. **Admitted Hub-custodied attendee session** (temporary event-duration custody).
  3. **Residential Tailscale Funnel (`homeserver.tail361061.ts.net:8443`)** uptime risk if home PC sleeps during judging.
  4. **No demo video linked in README**, no `RUSD` protocol readiness, no portable credential, thin GTM/VC economics.

#### 4. `masboyalexandria/fiber-paylink` — **Tier-2 Contender (Indonesian Micro-Seller Payment Links)**
- **Repo / Live:** `github.com/masboyalexandria/fiber-paylink` (pushed **2026-12-09 01:20 UTC**) · No public hosted URL in README (local `npm run preview` required) · 2-min demo MP4 in repo.
- **What it ships:**
  - Browser-native `@nervosnetwork/fiber-js` WASM nodes for merchant and buyer; explicit **1% platform fee** settled as its own verifiable Fiber payment; pause/resume via `cancel_invoice`; 390px mobile layout; exhaustive `BUILD-LOG.md` & machine-readable `evidence/`; named independent security reviewer (`0XCON`).
  - **Key ecosystem proof:** Independently proved on Dec 8 (`evidence/2026-12-08-core-e2e-thrall-attempt.json`) that public WSS hub `thrall.fiber.channel` carries **`0 CKB` inbound liquidity**, forcing them to deploy a private `fnn` LSP (`2,000 CKB` auto-accept).
- **Blind Spots:**
  1. **No public hosted click-through demo URL in README** (violates effortless 5-second VC judge flow).
  2. **Heavy WASM onboarding friction:** Requires 1+ minute channel open + faucet funding in browser; `localStorage`/`IndexedDB`-only merchant state; manual invoice copy-paste for the 1% platform fee.
  3. **No Hold Invoices, no refunds, no streaming, no RUSD pricing.**

#### 5. `bayusd/nyebrang` — **Tier-2 Contender (Indonesian Cross-Border Links & QR)**
- **Repo / Live:** `github.com/bayusd/nyebrang` (pushed **2026-12-09 05:20 UTC**) · `https://bayusd.github.io/nyebrang/` (live) · 122s MP4 release · **66 KB `docs/BUSINESS.md`**.
- **What it ships:**
  - Strong Indonesia/BRI-MDI narrative: Indonesia's QRIS Cross-Border covers only 6 corridors (`MY/TH/SG/CN/JP/KR`), leaving Australia (Bali's #1 visitor market) and US/EU on ~7% PayPal.
  - Own `fnn v0.10.1` LSP + browser WASM payer wallet + confirm-first Hold Invoices + pay-to-unlock digital delivery + tip jars + `"Sari Surf Bali"` demo storefront.
- **Blind Spots:**
  1. **Fragile free SSH tunnel (`localhost.run`)** — 10 consecutive commits fighting tunnel churn (`tunnel-manager`, `lhr.life`, `grace-kill`), high risk of live settlement breaking mid-judge click.
  2. **Crowded vertical:** Directly overlaps `fiber-paylink`, `kirimkilat`, and `kirimfiber` (4 Indonesian merchant link/remittance entries splitting judge attention).

### 2.2 Secondary Dec 6–9 Contenders Landscape Matrix
| Repo | Vertical | Live Proof | Key Strengths | Major Vulnerability / Rule Risk |
| :--- | :--- | :--- | :--- | :--- |
| **`Mc3yohan/fotolista-fiber`** (Dec 8) | `$0.05` WhatsApp catalog photo studio (LATAM + ID UMKM) | 2-node `fnn v0.10.1` (`16–20ms`, Pudge TX `0xdc0953...`) + simulator | Real HTTP `402` (`L402`) + HMAC macaroons, trilingual **EN/ES/ID**, `BUSINESS_CASE_AND_GTM.md`, CI tests, screenshots | No public hosted URL in README yet; single-shot micro-export (no Hold Invoice escrow or streaming) |
| **`agusher21/kirimkilat`** (Dec 5) | Indonesian migrant remittance (`~0.5%` fee) | 3-node local `fnn v0.10.1` + Vercel UI (`kirimkilat.vercel.app`) | Multi-hop trampoline routing, CCC wallet connect, honest Day-2 WASM failure notes | Vercel `/api/status` returns `ok:false` (localhost nodes unreachable); no demo video; crowded corridor |
| **`xianshishiyitouzhu-blip/kirimfiber`** (Dec 6) | SEA remittance + 4-way split + Warung POS | GitHub Pages static UI | Multi-feature SEA pitch | 1-commit dump (`initial release`), high AI-slop risk, lacks verified live Pudge tx trail |
| **`xgbtxy/fiber-ai-meter`** (Dec 8) | Pay-as-you-go AI API gateway & MCP server | GitHub Pages + Pudge snapshot | HTTP 402 + MCP registry manifest | **HIGH RULE #3 DISQUALIFICATION RISK** (developer API/MCP infrastructure, not consumer product) |
| **`Obiajulu-gif/oru`** (Dec 7) | Per-task micro-worker payroll | Docs only (`docs/` spec, no code/README) | Good vertical | Non-functional / incomplete as of Dec 9 |

---

## Pillar 3 — Consumer Product UX & Fintech Fee-Transparency Benchmark

### 3.1 Visual & Interaction Craft Bar (`Cal.com` × `Wise`)
Anchored against verified local design-system specifications (`F:\AutonomousWork\references\awesome-design-md\design-md\cal\DESIGN.md` & `wise\DESIGN.md`):

- **From `Cal.com` (Booking & Scheduling Craft):**
  - Clean white/warm-stone editorial canvas (`#FFFFFF` / `#FAFAF9`) with crisp `#111111` / `#0F172A` display typography, generous breathing room, `12px` rounded cards with `1px` hairlines (`#E5E7EB`), and **zero crypto clutter** above the fold.
  - **Link-in-Bio Single-Player Utility:** Every expert immediately owns a direct, shareable booking link (`pulsedesk.../desk/<handle>` or `?expert=<id>`) — eliminating marketplace cold-start friction.
  - Product UI state lives **inside** crisp cards (live rate, 2-minute protection shield, instant countdown) rather than loud decorative gradients.
- **From `Wise` (Cross-Border Fee Transparency & Trust):**
  - **Tabular numerals (`font-variant-numeric: tabular-nums`)** on every currency figure, settlement millisecond readout, and comparison bar so numbers never jitter during live 30s ticks.
  - **Unmistakable side-by-side fee-leakage bars** showing exact dollar savings (`PulseDesk $0.00 direct` vs `Preply/Codementor 28%` vs `Stripe $0.30 + 2.9% = 124% loss`), paired with plain-English explanations (`0-day wait · $0 min payout · 0% custody`) rather than protocol jargon.

### 3.2 Verified Incumbent Fee & Payout Benchmarks (2026)
| Platform | Category | Commission / Fee Structure | Billing Granularity | Payout Wait & Min | Cross-Border / FX Drag |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Preply** | Language tutoring marketplace | **100%** on first trial lesson + **18%–33%** sliding ongoing commission; students also pay ~5–10% service fee | 50–60 min prepaid subscription blocks | 7–14 days (`$50` withdrawal friction) | +3–5% PayPal / Payoneer / bank wire FX markup |
| **Codementor** | Live developer mentorship | **~20%** platform fee + **~2.85%** payment processing (~23.5% combined) | 15-min minimum blocks | Multi-day payout cycle | Card / wire withdrawal & FX fees |
| **Cal.com + Stripe** | Direct booking SaaS + card rail | `$0` solo / `$12/user/mo` Teams (`0%` platform cut) + **Stripe `$0.30 + 2.9%`** (+1.5% intl card + 1% FX) | Full upfront charge only (**`$0.25` 30s slice = `$0.31` fee = `124.0%` loss; `$0.50` slice = `62.9%` loss**) | 2–7 business days; friendly-fraud chargeback risk | 2.5–4% intl card + FX conversion |
| **Wise Business** | Cross-border remittance benchmark | Mid-market FX rate + transparent **0.2%–0.5%** route fee (gold standard for fiat wires) | Batch invoice transfers only (cannot meter 30s live sessions or escrow deposits) | Hours to 1–2 days; no conditional HTLC hold | Minimal FX markup, but no programmable hold/stream |
| **PulseDesk (Fiber `v0.10.1`)** | Zero-custody metered live desk | **`0%`** BYOC direct link · **`$12/mo`** Pro SaaS · optional **`3%`** discovery | **30-second live streaming slices** + 2-min protected Hold Deposit | **`<200 ms` instant**, **`$0` min**, **`0%` custody** | **`~0.1%`** multi-hop routing; native `RUSD` USD-pegged channel path |

---

## Pillar 4 — Nervos Fiber Network Protocol Reference (`fnn v0.10.1`)

### 4.1 Verified Hold Invoice & Streaming RPC Contract
Verified directly against `nervosnetwork/fiber` `v0.10.1` (`commit d9b6bbd`, `crates/fiber-lib/src/rpc/invoice.rs` & `network.rs:4923–4955`, plus live Windows `fnn.exe` Pudge Testnet execution in `F:\AutonomousWork\pulsedesk\docs\live-bridge-e2e-proof.json`):

1. **Hex Numeric Rule:** All `u64`/`u128` JSON-RPC values (`amount`, `funding_amount`, `expiry`, balances) MUST be `0x`-prefixed hex strings (`1 CKB = 100,000,000 shannons = 0x5f5e100`). Testnet currency is `"Fibt"`; mainnet is `"Fibb"`.
2. **Hold Invoice Lock (`new_invoice` + `send_payment`):**
   - Pass **`payment_hash`** ONLY (omit `payment_preimage`) with `"hash_algorithm": "sha256"`. Because `payment_preimage` is absent, `fnn` stores `preimage_opt = None` (`rpc-invoice.rs:192–196`).
   - Payer calls `send_payment({ invoice })` → Receiver invoice transitions `Open → Received` while payer payment stays `Inflight` (`offered_tlc_balance` locked on-channel, **zero platform custody**).
3. **Instant 100% Auto-Refund (`cancel_invoice` in `Received` state):**
   - *Important protocol nuance:* Although the stale Rust doc comment (`rpc-invoice.rs:56`) mentions `Open`, `network.rs:4923–4955` explicitly supports cancelling **`Received`** Hold Invoices and immediately dispatches `SettleHoldTlcSet` to fail held TLCs back to the payer.
   - **PulseDesk live Pudge measurement:** **`76.6 ms`** (automated E2E) / **`95.4 ms`** (video capture), **`0` shannons lost** (`39,000,000,000 → 39,000,000,000`, `exact100PctRefund: true`).
4. **Mutual-Join Settlement (`settle_invoice`):**
   - Revealing `payment_preimage` (`SHA-256(preimage) === payment_hash`) settles `Received → Paid` / `Inflight → Success`.
   - **PulseDesk live Pudge measurement:** **`56.8 ms`** (spike) / **`92.8 ms`** (E2E) / **`90 ms`** (video capture).
5. **Streaming 30s Slices + Channel Reserve:**
   - Each side reserves **`99 CKB`** (`98 CKB` `CommitmentLock` occupied capacity + `1 CKB` shutdown tx fee). Opening `500 CKB` (learner) + `100 CKB` auto-accept (expert) yields **`400 CKB`** spendable outbound capacity.
   - Recurring `new_invoice` + `send_payment` ticks measured at **`108.2 ms` / `120.6 ms`** (`107.2 ms` avg), guarded by server-side heartbeat validation (`HTTP 409` on stale/dropped peer).

### 4.2 Official `RUSD` UDT Whitelisting Spec (`fnn v0.10.1` Testnet)
Extracted verbatim from `nervosnetwork/fiber` `v0.10.1` `config/testnet/config.yml` (`F:\AutonomousWork\fiber-spike\config\testnet-config-official.yml` & `public-nodes.md`):

```yaml
udt_whitelist:
  - name: RUSD
    script:
      code_hash: "0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a"
      hash_type: "type"
      args: "0x878fcc6f1f08d48e87bb1c3b3d5083f23f8a39c5d5c764f253b55b998526439b"
    cell_deps:
      - type_id:
          code_hash: "0x00000000000000000000000000000000000000000000000000545950455f4944"
          hash_type: "type"
          args: "0x97d30b723c0b2c66e9cb8d4d0df4ab5d7222cbb00d4a9a2055ce2e5d7f0d8b0f"
    auto_accept_amount: 1000000000   # 10 RUSD (public testnet node1 uses 20 RUSD = 0x77359400)
```

- **Protocol drop-in behavior:** Passing `funding_udt_type_script` to `open_channel` and `udt_type_script` to `new_invoice` (`rpc-invoice.rs:257–259`) switches the exact same Hold Invoice + 30s streaming flow from `Fibt` CKB to dollar-pegged **`RUSD`** (8 decimals, `1 RUSD = 10^8 = 0x5f5e100`).
- **Public Testnet Routing & Faucets:** Public testnet `node1` (`02b6d4e3ab86a2ca2fad6fae0ecb2e1e559e0b911939872a90abdda6d20302be71`) and `node2` (`0291a6576bd5a94bd74b27080a48340875338fff9f6d6361fe6b8db8d0d1912fcc`) natively advertise `RUSD` UDT support (`udt_cfg_infos`). Testnet RUSD faucet: `https://testnet0815.stablepp.xyz/faucet` (requires JoyID claim then transfer; mainnet public nodes do not yet hold USDI).

### 4.3 Empirical `@nervosnetwork/fiber-js` Browser WASM Architecture Tradeoff
Why PulseDesk deliberately architected a **Native `fnn v0.10.1` Local Bridge (`:3001`) + Hosted Cloudflare Interactive Sandbox (`10.96 KB` gzipped)** instead of embedding `@nervosnetwork/fiber-js` WASM directly inside consumer browser tabs:

| Dimension | Browser WASM (`@nervosnetwork/fiber-js`) | PulseDesk Native `fnn v0.10.1` Bridge + Hosted Sandbox (Production: JoyID + Hosted LSP) |
| :--- | :--- | :--- |
| **Browser RAM Overhead** | **`+645.6 MB` RAM** per WASM node instance (heavy Rust + embedded store linear `WebAssembly.Memory` growth — crashes mid-range SEA Android mobile browsers) | **`<15 MB`** lightweight consumer web UI (`10.96 KB` gzipped Worker) |
| **First-Payment Cold Start** | **`2m 06s` channel cold-start** (WASM compile + TLS WSS dial + on-chain funding confirmation + gossip sync before paying slice #1) | **Instant click-through** on hosted Sandbox; **`<125 ms`** live Hold lock on local `fnn v0.10.1` bridge |
| **Public WSS Relay Liquidity** | **`0 CKB` inbound liquidity** on public WSS relay `thrall.fiber.channel` (independently corroborated by `fiber-paylink` Dec 8 E2E failure log; browsers also cannot dial raw-TCP `fnn` hubs per `kirimkilat` Day 2 test) | Direct peer/LSP `fnn v0.10.1` TCP channels (`400 CKB` spendable verified on Pudge TX `0x26949681...`) |
| **Security & Multi-Device State** | Requires strict COOP/COEP (`SharedArrayBuffer`) headers; keys trapped in volatile single-browser `IndexedDB` | Clean browser/RPC isolation (Clasp-grade); mainnet roadmap pairs **JoyID Passkey** signing with **Hosted LSP** (`@jjy` Registration Week Talk #3 pattern!) |

> **Strategic Insight for Judges:** Explicitly documenting this measured engineering decision (`+645.6 MB` RAM / `2m 06s` cold-start / `0 CKB` public WSS relay liquidity) in our Pitch PDF and README turns PulseDesk's dual-mode architecture from a "hackathon compromise" into a **deliberate, empirically justified mobile-first SEA engineering choice** that directly aligns with `@jjy`'s official *Introduction to Fiber Network and Hosted LSP* workshop!
