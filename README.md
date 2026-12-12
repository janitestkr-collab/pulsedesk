# PulseDesk

**A one-minute interview rehearsal with Dina costs $2.10.** Choose the one-minute limit before reserving. Dina earns $1.50 when you join and $0.30 for each full 30 seconds. After two intervals, billing stops. Cancel before joining and you get the full deposit back.

[Try Dina’s sandbox](https://pulsedesk.quiet-ledger-27a12e8884b5.workers.dev/?expert=dina-ielts-english) · [Read the eight-slide pitch](docs/PulseDesk-Pitch-Deck.pdf) · [Watch the 1:48 recording](https://youtu.be/_CvFdjhtriA) · [Inspect the two-node log](docs/live-bridge-e2e-proof.json) · [Read the CKBoost answers](docs/CKBOOST_QUEST_PACK.md)

The [hosted sandbox](https://pulsedesk.quiet-ledger-27a12e8884b5.workers.dev/) simulates money, sessions and expert replies. The browser can check real Ed25519 signatures on demo receipts. The earlier video shows a local Fiber bridge on Pudge testnet. The separate two-node log below records native CKB payments. The hosted LSP adapter has only been tested with local fixtures.

![Dina’s demo session reaches its $2.10 limit after two intervals. No more time can be added.](docs/screens/03-live-meter.png)

## Try the demo

Use the hosted link above, or run the same interface locally.

Use Node.js 24 and npm. The web app has its own lockfile. The other three packages share the root lockfile.

```sh
npm ci
npm --prefix apps/web ci
npm run build
npm --prefix apps/web run build
npm run preview:local
```

1. Open [Dina’s direct link](http://127.0.0.1:8787/?expert=dina-ielts-english). Choose **Review session**, set **Stop billing after** to **1 minute** and reserve $1.50.
2. Choose **Cancel and refund $1.50**. The initial demo budget of $97.50 is restored. The two-minute reservation window is free. Keep the tab open for the expiry request and confirmation.
3. Reserve again with the same limit. **Join demo for $1.50** applies the deposit once. Ask a question or edit the session notes. The expert and replies are samples.
4. Under **Demo controls**, run 30 seconds in 5 or add two 30-second intervals manually. The total reaches $1.50 + 2 × $0.30 = **$2.10**. The server rejects a third interval, even after a reconnect. Without a limit, use **Pause** or **End session**. Hidden tabs stop requesting charges.
5. **End session**, then **Verify certificate**. The original should pass **5/5** checks. Try **Test a 1¢ change**, save the original and check a saved copy in the browser. A selected file stays on the device.

[Directory](docs/screens/01-discovery.png) · [Price review](docs/screens/02-review.png) · [Reservation](docs/screens/02-hold-shield.png) · [Refund](docs/screens/05-refund.png) · [Receipt](docs/screens/04-receipt-ed25519.png)

## What Fiber changes

Tutors can send a student a direct link such as `?expert=dina-ielts-english`. A hold reserves the opening fee until the session starts. Fiber settles each completed interval separately. If the session ends at 45 seconds, Dina keeps the $1.50 opening fee and the first $0.30 payment. The student owes nothing for the last 15 seconds.

For comparison, a **separate $0.50 US domestic card charge** at [Stripe’s standard rate](https://stripe.com/en-us/pricing) gives $0.30 + 2.9% × $0.50 = **$0.3145 (62.9%)** before cent rounding. A single batched charge has different economics. The [USD minimum](https://docs.stripe.com/currencies#minimum-and-maximum-charge-amounts) also rules out standalone $0.30 payments at Dina’s rate. PulseDesk models a 0% platform fee on direct sessions. Funding, routing, liquidity and conversion costs are outside this comparison.

## What actually ran

| Path | Evidence | Boundary |
| --- | --- | --- |
| Browser and Worker | Chromium exercised the UI and bundled Worker. The Worker signs Ed25519 demo certificates. | The balance is simulated. No real tutor, call, identity check or cash payout. |
| Local bridge / Fiber v0.10.1 | The [9 Dec 2026 capture](docs/live-bridge-e2e-proof.json) records two Pudge nodes, a 400 CKB channel and native CKB payments. | The $0.25 per CKB display rate is illustrative. The original test used custom amounts. |
| Hosted LSP / Fiber v0.11.0-rc2 | Loopback HTTP tests exercise a tenant-scoped channel check. Synthetic RUSD records exercise reconciliation. | No authorized hosted node, funded RUSD channel or RUSD transfer was used for these tests. |

![Browser, Worker, native testnet bridge, hosted capacity check and recorded payment paths](docs/architecture.svg)

### Recorded Pudge run

[Funding transaction `0x26949681a78079ce7add33174a3b04f378af8f54d4f76e7273d7d541489cee0f`](https://pudge.explorer.nervos.org/transaction/0x26949681a78079ce7add33174a3b04f378af8f54d4f76e7273d7d541489cee0f) identifies the channel’s on-chain funding. Use the log for individual off-chain payments.

| Separate attempts | Lock | Outcome |
| --- | ---: | --- |
| Cancel before joining, 5 CKB | 161.2 ms | Cancelled in **89.8 ms**. The learner had 374.60 CKB before and after, with 0 shannons lost. |
| Join and pay, 5 CKB | 121.6 ms | Settled in **28.0 ms**. Two additional 1 CKB payments took **108.1 ms** and **107.6 ms**. |

The **81.2 ms** mean covers the three successful payments, excluding locks and cancellation. The learner moved from 374.60 to 367.60 CKB and the expert from 25.40 to 32.40 CKB. The log also records a denied interval during disconnection (HTTP 409), an SSE snapshot and 18 audit events. This single run gives no latency guarantee.

The sandbox starts from an earlier 390 / 10 CKB example for compatibility. **Technical details** keeps the December 9 benchmark separate from the current session.

**Reading the original video.** The recorded 8.4 CKB example and the 7 CKB benchmark used different amounts. The video predates the spending limit and uses older button labels. At [1:15](https://youtu.be/_CvFdjhtriA?t=75), the old UI models a card payment below the USD minimum. Its platform comparison and annual savings are illustrative assumptions. Use the $0.50 example above. The closing speed claim is specific to the clip. A separate lock took 161.2 ms in the archived run. Charging covers the opening and completed 30-second intervals.

## Inspect the protocols

### Standalone bridge

The [bridge](apps/bridge/src) defaults to loopback port 3001, with existing Pudge nodes at ports 8227 and 8237. Bring two peered `fnn v0.10.1` nodes with a funded, ready CKB channel. Start the bridge using `npm run start:bridge` and select **Technical details**, then **Use local bridge** from the [local UI](http://127.0.0.1:8787/). If either node is offline the sandbox remains available.

The optional Windows helpers expect `FIBER_NODES_ROOT` with `bin/fnn.exe`, `nodes/nodeA/config.yml` and `nodes/nodeB/config.yml`. Supply `FIBER_SECRET_KEY_PASSWORD` privately for those nodes. `npm run demo:nodes:start` and `npm run demo:nodes:stop` manage their own processes. `npm run test:live-e2e` is a separate, state-changing testnet run for an already provisioned channel. It writes a private local log and is excluded from local regression checks.

### Hosted LSP and RUSD

The [rc2 release](https://github.com/nervosnetwork/fiber/releases/tag/v0.11.0-rc2), [tenant guide](https://github.com/nervosnetwork/fiber/blob/v0.11.0-rc2/docs/lsp.md), [RPC schema](https://github.com/nervosnetwork/fiber/blob/v0.11.0-rc2/crates/fiber-lib/src/rpc/README.md) and [testnet configuration](https://github.com/nervosnetwork/fiber/blob/v0.11.0-rc2/config/testnet/config.yml) define this adapter’s target. Keep tenant credentials on the bridge. Leave all three settings unset to disable hosted access.

| Bridge environment | Value |
| --- | --- |
| `FIBER_LSP_RPC` | Authorized HTTPS JSON-RPC endpoint. Plain HTTP is restricted to loopback for local tests. |
| `FIBER_LSP_TENANT_TOKEN` | Tenant Biscuit token passed as a Bearer credential. The browser never receives it. |
| `FIBER_LSP_PUBLIC_KEY` | The LSP peer’s compressed public key, 66 hex characters without a prefix. |

With `npm run start:bridge` running, open the [quote](http://127.0.0.1:3001/api/protocol/rusd-quote?expert=dina-ielts-english&slices=2) or [capacity check](http://127.0.0.1:3001/api/protocol/hosted-lsp?expert=dina-ielts-english&slices=2). Both work independently of the two local nodes. The check contacts the configured tenant endpoint only when explicitly requested. With no configuration it returns `not_configured`. The Worker always answers `sandbox`.

- The [quote](packages/shared/src/rusd.ts) uses 8 decimals and integer arithmetic. A $1 peg assumption gives **2.10 RUSD** = **210000000** units (`0xc845880`) for Dina’s opening and two intervals. Zero to 120 whole intervals are accepted.
- The [adapter](apps/bridge/src/hosted-lsp.ts) calls only `list_channels`. It requires a ready, enabled, private, two-way V2 channel for that peer and the exact Pudge RUSD type script. It compares the largest single remote balance with the quote. `capacity_available` reports balance only. Fees, routing, the node version and settlement remain unverified.
- `buildHostedInvoice` prepares a hash-only `new_invoice` payload. Use a fresh client-generated payment hash for each step. Standalone `/api/protocol/rusd-spec` examples are reference data. Hosted funding requires a client signer and `open_channel_with_external_funding`. This build does not provision tenants, sign that funding or move RUSD.
- For offline checks, pipe a private JSON object into `node scripts/verify-rusd.mjs` after the build. Supply `expertId`, `slices` and an `entries` array, opening first. Each entry contains the locally retained `paymentHash`, `invoice` from the receiver’s `get_invoice.result` and `payment` from the payer’s `get_payment.result`. See the [synthetic fixtures](packages/shared/test/rusd.test.mjs). The checker requires Paid/Success, exact amounts, packed UDT script, unique hashes and matching SHA-256 preimages. It checks internal consistency only. Keep the input private and authenticate both sources separately.

### Receipts and limits

The [certificate](packages/shared/src/receipt-proof.ts) binds the session, expert, totals, mode, asset, funding reference, opening proof and interval hashes. It excludes the learner’s name, chat and notes. Five checks cover schema, payload digest, signature, opening proof and mode. The UI pins the current session’s issuer key and compares the signed digest when checking a saved copy. The issuer key is temporary. Signature validity alone cannot establish a person’s identity, earnings or network finality.

The Worker keeps disposable state in one isolate with an HTTP-only, same-site room cookie. Tabs in a browser may share a room. Eviction or 30 minutes of inactivity can lose it. The local bridge is a single-operator test tool. Keep it on loopback and keep real personal data out of both modes. Independent participants, persistent identity, reliable background hold recovery and funded RUSD testing remain open work.

## Reproduce the checks

| Local check | Result for this checkout |
| --- | --- |
| `npm test` or `npm run test:unit` | **38/38** tests, including loopback HTTP fixtures, an archived signature check and a spending-limit regression |
| `npm run check:worker-bundle` | **48.76 KiB raw** (49,932 bytes), **15.84 KiB gzip** (16,222 bytes at level 9), **0 external runtime dependencies** for Worker, shared and bridge. Browser libraries are bundled separately. Wrangler’s default gzip reports 15.85 KiB (16,230 bytes) for the same module. |
| `npm run test:e2e` | Macro, Meso and Micro browser passes at 1440, 390 and 360 px. Five consumer screens, 0 px horizontal overflow, 0 clipped elements, 0 text runs below 12 px, 0 protocol terms in consumer copy. |
| `npm run check:facts` | Checks the archived log digest, benchmark, comparison, counts, bundle sizes, links and release files. |

The browser suite launches a loopback preview and blocks external requests. If you don’t have Playwright, run `npm install --no-save --package-lock=false playwright` and `npx playwright install chromium` once for local testing. Run `npm run test:e2e -- --screens` to refresh the six screenshots.

[Architecture](docs/architecture.svg) · [Original video mirror](https://github.com/janitestkr-collab/pulsedesk/releases/download/v1.0.0/demo-pulsedesk.mp4) · [MIT license](LICENSE)
