# Show Me the Use Case: Fiber Network Product Hackathon — Official Rules & Disqualifier Matrix

> **Prepared by:** Worker 1 (Research · Winning Bar · Strategy Advisor)  
> **Primary Sources Verified (2026-12-09 KST):**  
> 1. Official Announcement & Updates: [`talk.nervos.org/t/11371`](https://talk.nervos.org/t/11371) (Posts #1–#10, `@neon.bit`, Nov 26 – Dec 5, 2026)  
> 2. Live On-Chain CKBoost Campaign Cell (CKB Pudge Testnet Block `#23,320,174`, TX `0x9b43a5ac6c31a48234b9c24cc224284e4771e64c9140b985faa8fd16743e79aa:0`)  
> 3. CKBoost Campaign Portal: [`ckboost.netlify.app/campaign/0x279c0e333974713deec12ddb210bb787ae07ae54b884cbc141d26fe9f03ca450`](https://ckboost.netlify.app/campaign/0x279c0e333974713deec12ddb210bb787ae07ae54b884cbc141d26fe9f03ca450)  
> 4. Predecessor NCC Precedents: [`talk.nervos.org/t/10561`](https://talk.nervos.org/t/10561), [`t/10671`](https://talk.nervos.org/t/10671), [`t/10173`](https://talk.nervos.org/t/10173)

---

## 1. Key Dates, On-Chain Campaign Cell & Prize Structure

| Field | Verified Fact |
| :--- | :--- |
| **Event Title** | *Show Me the Use Case: Fiber Network Product Hackathon* |
| **Organizer & Partners** | Nervos Community Catalyst (NCC), supported by Common Knowledge Base Association (CKB DevRel, CKB, Fiber core) + **BlockDev** (business advisory partner: BRI Ventures & MDI Ventures) |
| **On-Chain CKBoost Cell** | Pudge Testnet Block `#23,320,174` · TX `0x9b43a5ac6c31a48234b9c24cc224284e4771e64c9140b985faa8fd16743e79aa:0` · Type Code Hash `0x0bf18a83f13ec240d84b322ee8b1827b811137024749c7d5fbf4d6bdeed81778` · Campaign ID `0x279c0e333974713deec12ddb210bb787ae07ae54b884cbc141d26fe9f03ca450` (`5,923 CKB` capacity) |
| **Timeline (All Official Dates UTC)** | Registration opened: **27 Nov 2026** · Prep & VC Advice Week: **30 Nov – 4 Dec 2026** · Build Sprint: **4–18 Dec 2026** (2 weeks) |
| **Hard Submission Close** | **Friday, 18 December 2026, 23:59 UTC** (**Saturday, 19 December 2026, 08:59 KST**) — **NO extensions** |
| **Scale & Category Structure** | 100+ confirmed participants (84+ on-chain Quest 1 completions by Dec 7). Inspiration areas (cross-border, merchant checkout, gaming, social, metered pay-as-you-go) are **NOT formal categories** — **all submissions are judged together**. |
| **Total Prize Pool** | **`$20,000`** — **paid in CKB equivalent; no KYC required** (confirmed by organizer Dec 7, 2026, documented in live builder logs) |
| **AI Tooling Allowance** | Up to **`$20`** claimable per successful submission |

### Official Prize Breakdown (`$20,000`)
| Placement | Prize | Eligibility Notes |
| :--- | :--- | :--- |
| **1st Place** | **`$6,500`** | Individuals & teams equally eligible (team size alone does not affect judging) |
| **2nd Place** | **`$4,000`** | Individuals & teams equally eligible |
| **3rd Place** | **`$3,000`** | Individuals & teams equally eligible |
| **4th Place** | **`$2,000`** | Individuals & teams equally eligible |
| **5th Place** | **`$1,000`** | Individuals & teams equally eligible |
| **Commendation (×5)** | **`$500` each (`$2,500`)** | 5 additional strong entries |
| **Best Team** | **`$1,000`** | Multi-person team required (post-hackathon VC/grant support also favors teams) |

---

## 2. CKBoost Quest 1 / Quest 2 / Quest 3 Architecture (On-Chain Verified)

Direct inspection of the live CKBoost campaign cell on CKB Pudge Block `#23,320,174` confirms the exact 3-quest progression:

1. **Quest 1 — `Registration` (LIVE since Nov 27, 2026):**
   - *"Register for the hackathon"* (requires Pudge Testnet CKB from `faucet.nervos.org` to sign CKBoost on-chain transactions; mandatory prerequisite for submission and official emails).
2. **Quest 2 — `Share your project details` (LIVE since Dec 5, 2026 — 15 Subtasks):**
   - Exact on-chain prompt: *"Provide a description of what your hackathon project does and why it matters. Read the subtask instructions carefully. **Do not submit unedited AI generated content.**"*
   - Covers 15 fields: (1) Team update, (2) Team name, (3) Project overview, (4) Problem/pain point, (5) Value proposition, (6) Target audience, (7) Market research & size, (8) Competition & differentiation, (9) Product-market fit, (10) Validation & traction, (11) UX, onboarding & GTM, (12) Revenue model & sustainability, (13) Fiber use & system design, (14) Technical implementation & roadmap, (15) Security, regulation & key risks.
   - *PulseDesk status:* All 15 subtasks drafted in `docs/CKBOOST_QUEST_PACK.md` (needs refresh after W2/W3 upgrades & human-voice polish check).
3. **Quest 3 — `Final Project Deliverables` (NOT YET OPEN on-chain as of Dec 9 Block `#23,320,174` — opens final week Dec 11–14 UTC):**
   - Per Post #1 & Post #10, must deliver **all 8 official items** before **Dec 18, 23:59 UTC**:
     1. Project summary
     2. Target audience, market research, product-market fit & user acquisition strategy
     3. Team name and members
     4. **Hosted product interface** (publicly accessible clickable URL)
     5. **Video demonstration** (MUST show Fiber-connected live functionality even when the hosted interface runs in sandbox/demo mode)
     6. **Technical breakdown**, including exact explanation of how the project uses Fiber
     7. **Future roadmap and go-to-market strategy**
     8. AI tooling allowance claim (if applicable) + repository access for judges (public or private)

---

## 3. Official Judging Panel & Dual-Lens Evaluation Framework

Every submission is evaluated through **two distinct lenses** (CKB DevRel/Core + BlockDev VC Advisors):

### 3.1 Exact 9 Official Judging Criteria (`talk.nervos.org/t/11371` Post #1)
1. **Functional completeness** — Does the full end-to-end product loop work reliably (not a broken prototype or proposal-only)?
2. **User flow and experience** — Is the journey cohesive, intuitive, responsive, and free of friction/dead ends?
3. **Relevance to Fiber Network and CKB** — Does Fiber *uniquely* enable the product (e.g., micro-settlement, Hold Invoices, `RUSD` UDTs) rather than bolting crypto onto a Web2 app?
4. **Technical soundness** — Correct `fnn v0.10.1` primitives, cryptographic integrity, clean architecture, real tests, reproducible local setup.
5. **User friendliness** — Zero unnecessary crypto jargon on consumer screens; immediately legible to non-crypto users.
6. **Market viability** — Clear pain, disciplined bottom-up TAM/SAM/SOM, non-extractive monetization, credible GTM without token subsidies.
7. **Documentation quality** — Crisp, accurate, human-verified README, architecture diagram, honest live-vs-mock table, and tested runbook.
8. **Practical usefulness** — Solves a real, frequent, costly problem people actually face today.
9. **Potential for further development** — Credible post-hackathon path (`RUSD` UDT channels, JoyID Passkey, Hosted LSP, compliant fiat off-ramp partners, defensible moat).

### 3.2 BlockDev VC Advisor Rubrics (Post #10 Official Presentations)
- **Markus Liman Rahardja (CEO, BRI Ventures — Bank Rakyat Indonesia CVC):**
  - Start with a **painful, frequent, or costly problem**; treat blockchain strictly as the invisible tool.
  - Emphasize **plain-English user outcomes** over protocol buzzwords.
  - **PMF litmus test:** Returning users spending their own time/money > incentive/airdrop vanity metrics.
  - Disciplined **TAM → SAM → SOM** sizing + realistic plan for UX, security, regulation, and build-measure-learn iteration.
  - *Strategic resonance:* Indonesia/SEA MSME & freelancer financial inclusion, verifiable income records for micro-credit, and compliant bank/QRIS integration.
- **Alvin Evander (VP of Strategy, Corporate Comms & Sustainability, MDI Ventures — Telkom Indonesia CVC):**
  - Six core investor screening pillars: **Team, Market, Solution, Monetisation, Traction, Defensibility**.
  - Scrutinizes **recurring revenue, gross margins, and LTV:CAC** alongside moat mechanics (**distribution channels, network effects, proprietary/portable data, switching costs**).
  - **Explicit VC Red Flags to avoid:** (a) solution hunting for a problem, (b) token-first models without real users, (c) unclear IP/ownership, (d) ignoring regulatory compliance (especially unlicensed fiat/MTL custody).

---

## 4. Hard Rules & Disqualifier Matrix (Zero-Tolerance Checklist)

| Rule / Mandate | Exact Official Requirement | Disqualification / Penalty Risk | PulseDesk Compliance Status |
| :--- | :--- | :--- | :--- |
| **Rule #1: Eligibility** | Individuals and teams may enter. | N/A | **PASS** (Solo builder — *Quiet Ledger*) |
| **Rule #2: New Projects Only** | *"Only new projects are eligible for prizes. Pre-existing or repurposed projects are not eligible."* | **DISQUALIFICATION** | **PASS** (Fresh repo created Dec 8, 2026 specifically for this hackathon) |
| **Rule #3: User-Facing Product Only (No Infra)** | *"Projects must be viable user-facing products. Infrastructure-focused projects are not eligible for this hackathon."* | **DISQUALIFICATION** | **PASS (10/10)** — Consumer 1:1 tutor/mentor booking & live session studio (not a dev SDK or API proxy) |
| **Rule #4: Code Inspection Access** | *"Code does not have to be open source, but must be made privately available to the judges."* | **DISQUALIFICATION** | **PASS** (Public MIT GitHub repo `janitestkr-collab/pulsedesk`) |
| **Rule #5: Anti-Plagiarism** | *"Plagiarism will result in disqualification and loss of prize eligibility."* | **DISQUALIFICATION** | **PASS** (100% clean-room original code, copy, and visuals) |
| **Rule #6: CKBoost-Only Submission** | *"All submissions must be made through CKBoost."* | **DISQUALIFICATION** | **ACTION REQUIRED BY DEC 18** (Complete Quest 1 + Quest 2 + Quest 3 on CKBoost!) |
| **Rule #7: Hard Deadline** | **Fri 18 Dec 2026 23:59 UTC** (`19 Dec 08:59 KST`). Zero extensions. | **INELIGIBLE** | **ON TRACK** (Target final freeze & submit by **Dec 16–17** with 24–48h buffer) |
| **Functional Demo Mandate** | *"Functional demos are required; written proposals alone will not qualify."* Hosted product interface + demo video showing Fiber-connected functionality is explicitly accepted (no shared public LSP provided). | **DISQUALIFICATION** | **PASS** (Hosted Cloudflare UI + 2-node live `fnn v0.10.1` local bridge + live Pudge video capture) |
| **Honest Live-vs-Mock Disclosure** | *"Submissions should explain what is fully working and identify any parts that are mocked or simulated."* | **Severe Score Penalty** | **PASS** (Explicit `Interactive Sandbox · Verified Pudge Proof` badges + Honesty Table; zero fabricated users) |
| **Anti-AI-Slop Mandate (`@chenyukang` & On-Chain Quest 2)** | *"If you submit unedited AI content for your quest submissions, it is easy to spot, and your submission won't score highly."* Must verify all README commands from a fresh checkout, avoid bloated unused features/screens, and avoid unverified claims. | **Heavy Score Penalty** | **ENFORCED BY W3 & W4** (Tight consumer scope, fresh-checkout command audit, crisp direct prose) |
| **Post-Deadline Repo Freeze** (`t/10561` Precedent) | *"Projects should not be edited during the judging process, as this may result in a points reduction or ineligibility for prizes."* | **Penalty / Disqualification** | **MANDATORY** — Zero commits to `janitestkr-collab/pulsedesk` after Dec 18 23:59 UTC until winners are announced! |
