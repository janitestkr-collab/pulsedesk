# PulseDesk / CKBoost answers

[Campaign](https://ckboost.netlify.app/campaign/0x279c0e333974713deec12ddb210bb787ae07ae54b884cbc141d26fe9f03ca450) · [Project](https://github.com/janitestkr-collab/pulsedesk) · [Hosted sandbox](https://pulsedesk.quiet-ledger-27a12e8884b5.workers.dev/) · [Pitch deck](PulseDesk-Pitch-Deck.pdf) · [Recording](https://youtu.be/_CvFdjhtriA) · [Two-node evidence](live-bridge-e2e-proof.json)

The public sandbox simulates payments. The original video shows a local Fiber bridge on Pudge testnet. Only local fixtures have exercised the hosted LSP adapter.

## Quest 2 / Share your project details

### 1. Team update

Quiet Ledger remains a solo project. The same builder owns the product, interface, bridge and test setup.

### 2. Team name

Quiet Ledger

### 3. Project overview

PulseDesk lets an independent tutor send one booking link for a short session. A learner can reserve, cancel before joining, or pay an opening fee and continue in 30-second steps. The tutor can save a signed record of the session.

### 4. Problem or pain point

A student wants feedback on one interview answer. A full lesson costs too much for that question, but a tutor still needs a way to reserve time and collect payment if the conversation runs longer than expected.

### 5. Value proposition

The student sees the opening price and each increment before committing. The tutor can share the link directly, collect completed intervals and take a receipt away. Cancelling before the session starts releases the deposit. The tutor receives no cancellation fee.

### 6. Target audience

Start with English tutors who already find students in professional and language-learning communities. A second use case is a software mentor who can diagnose one failing test in a short exchange. Both have a reason to bring people back to a personal link.

### 7. Market research and size

The first useful measure is repeat sessions per tutor. For a small pilot with 10 tutors, five $2.10 sessions each week would represent $105 in weekly session volume. That is an example for planning a pilot. We have no paid usage from which to estimate the wider market.

### 8. Competition and differentiation

A tutor can send one payment link for a full session. That works well when the length is known. Charging each interval separately changes the economics. For a $0.50 US domestic card payment, [Stripe’s standard rate](https://stripe.com/en-us/pricing) gives $0.30 + 2.9% × $0.50 = **$0.3145 (62.9%)** before rounding. Dina’s $0.30 increments are below the [USD minimum](https://docs.stripe.com/currencies#minimum-and-maximum-charge-amounts). Fiber lets the two participants settle an interval without a separate card transaction.

### 9. Product-market fit

The key question is whether a clear maximum makes students more willing to start. Test the same tutor link with and without a preset limit. Compare completed sessions, repeat bookings and how often people dispute the amount. Ask tutors whether the opening fee covers their setup time.

### 10. Validation and traction

There are no verified external paying customers. The strongest evidence is a [9 Dec 2026 Pudge testnet run](live-bridge-e2e-proof.json) on two Fiber v0.10.1 nodes with a 400 CKB channel. The [funding transaction](https://pudge.explorer.nervos.org/transaction/0x26949681a78079ce7add33174a3b04f378af8f54d4f76e7273d7d541489cee0f) identifies the channel. The log records the individual payments.

| Attempt | Observed result |
| --- | --- |
| Reserve and cancel 5 CKB | Lock 161.2 ms, cancellation 89.8 ms. The learner’s 374.60 CKB balance was restored with 0 shannons lost. |
| Reserve and join | Lock 121.6 ms, opening settlement 28.0 ms. Two 1 CKB payments took 108.1 ms and 107.6 ms. |
| Reconcile | The three payments averaged 81.2 ms. The learner went from 374.60 to 367.60 CKB, the tutor from 25.40 to 32.40 CKB. A disconnected payment attempt returned HTTP 409. |

### 11. User experience, onboarding and go-to-market

A tutor posts a personal link next to an interview exercise. The student sees the rate and can try a cancellation before starting a fresh session. The first distribution test would pair tutors with their existing students and observe whether either side needs help reading the receipt.

### 12. Revenue model and sustainability

The prototype charges a 0% platform fee for direct bookings. One option to test is a paid plan for scheduling, exports and custom branding. We have no subscription sales. Funding costs, routing, liquidity and support would need to be measured before setting a real price.

### 13. Fiber use and system design

The [local bridge](../apps/bridge/src/bridge-engine.ts) creates a hash-only opening invoice. The payer sends to that invoice. The bridge can cancel while the funds are held, or reveal the preimage on the join action. Each additional interval has its own invoice. The public Worker simulates these steps. The [architecture diagram](architecture.svg) shows where the two paths diverge.

### 14. Technical implementation and roadmap

The TypeScript build passed **38/38** tests. Its Worker measures **48.76 KiB raw** (49,932 bytes) and **15.84 KiB gzip** (16,222 bytes at level 9) with **0 external runtime dependencies**. The React browser app bundles its own libraries. Local browser checks covered five screens at 1440, 390 and 360 px.

The [Hosted LSP v0.11.0-rc2 adapter](../apps/bridge/src/hosted-lsp.ts) checks one tenant’s inbound capacity against an exact RUSD quote. Dina’s two-interval example is **2.10 RUSD**, or **210000000** base units at 8 decimals. Loopback fixtures covered channel filtering and offline settlement checks. A funded RUSD session, external signer and independently authenticated participants are still needed.

### 15. Security, regulation and key risks

The expert and join action are simulated. The demo bridge controls the opening secret, and the Worker can lose its in-memory state. The client requests cancellation on expiry while the page is open. We need durable recovery and independent consent from both people before handling real value. A certificate proves integrity under its signing key. It cannot independently establish a tutor’s identity, income or final settlement. Any real-money launch would require a separate legal and security review.

## Quest 3 / Final Project Deliverables

### 1. Project pitch

PulseDesk lets independent tutors offer short practice sessions through a booking link. A student can rehearse one interview answer with a $2.10 limit and cancel for free before joining. The Fiber bridge holds the opening fee until the session starts, then settles each completed 30 seconds separately.

### 2. Demo video

[Watch the 1:48 walkthrough](https://youtu.be/_CvFdjhtriA) or [open the original MP4](https://github.com/janitestkr-collab/pulsedesk/releases/download/v1.0.0/demo-pulsedesk.mp4).

At 0:29 the learner reserves $1.50 with a Fiber hold invoice and cancels at 0:38. Joining a new session at 0:52 settles the opening payment. Two $0.30 payments bring the total to $2.10. Watch the meter pause at 1:08, the receipt at 1:15 and the channel activity at 1:26.

This earlier interface used two local Pudge testnet nodes. The tutor, chat and connection drop were scripted. The timer ran faster and dollar amounts represented testnet CKB. The old card example was below Stripe’s USD minimum. The savings estimate was hypothetical and the timings reflect one run. See the [updated comparison and measurements](https://github.com/janitestkr-collab/pulsedesk/blob/main/docs/PulseDesk-Pitch-Deck.pdf).

### 3. Hosted demo (or interface) and testing instructions

[Open Dina’s booking link](https://pulsedesk.quiet-ledger-27a12e8884b5.workers.dev/?expert=dina-ielts-english). The sandbox uses a demo balance and sample replies. No wallet or account is needed.

1. Choose **Review session**, then **Reserve with $1.50**. Select **Cancel and refund $1.50**. The receipt should show $0.00 paid.
2. Open Dina’s link again. Choose **Review session** and set **Stop billing after** to **1 minute / $2.10 maximum**. Reserve again, then choose **Join demo for $1.50**.
3. Open **Demo controls** and select **Run 30 seconds in 5**. After two $0.30 steps the meter stops at $2.10. Choose **End session**.
4. Choose **Verify certificate** to see 5/5 checks pass. **Test a 1¢ change** shows why a $2.11 copy fails the Ed25519 check. The original stays intact.

The sandbox simulates the payments. In the video, cancelling releases the held funds. Joining reveals the payment secret and each extra interval uses a new Fiber invoice. **Technical details** shows the separate [two-node benchmark](https://github.com/janitestkr-collab/pulsedesk/blob/main/docs/live-bridge-e2e-proof.json).

### 4. What works now and what comes next

Since Quest 2, students can set a spending limit, recover after a lost reply and check saved receipts in the browser. The sandbox offers a sample conversation and simulated balances. The separate Fiber v0.10.1 test recorded a full refund, a 7 CKB session and a blocked payment during a disconnect.

We tested the Hosted LSP v0.11.0-rc2 capacity check with local fixtures only. We checked RUSD quotes and synthetic settlement records. No hosted RUSD transfer or new external user study has taken place.

Next, test one private RUSD channel with a client-controlled signer. Then have a tutor and a learner join from separate devices, interrupt the connection and compare the amount each expects with the signed receipt.
