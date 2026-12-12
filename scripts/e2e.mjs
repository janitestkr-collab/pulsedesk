import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { preview } from "./local-preview.mjs";

// Use a developer's existing Playwright installation. All requests stay on loopback.
const { chromium } = createRequire(import.meta.url)("playwright");
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const publishScreens = process.argv.includes("--screens");
const dir = join(root, "logs", "browser");
const facts = JSON.parse(await readFile(join(root, "apps/web/src/lib/build-facts.json"), "utf8"));
const { flow1_noShowAutoRefund: refundRun, flow2_liveMeteredSession: paidRun } =
  JSON.parse(await readFile(join(root, "docs/live-bridge-e2e-proof.json"), "utf8"));
await mkdir(dir, { recursive: true });
const app = await preview();
const failures = [];
const metrics = [];
const launchOptions = { headless: true, downloadsPath: dir };
let browser;
const dina = "Dina Kusuma";
const sora = "Sora Takahashi";
const minho = "Minho Park";
const direct = "/?expert=dina-ielts-english";
const button = (p, name) => p.getByRole("button", { name, exact: true });
const click = (p, name) => button(p, name).click();
const see = (p, text) => p.getByText(text, { exact: false }).first().waitFor();
const has = async (p, text) => assert.ok((await p.locator("body").innerText()).includes(text), text);
const display = (p, key) => p.locator('[data-screen="' + key + '"]').waitFor();
const next = (p, name) => p.waitForResponse(r => r.url().endsWith("/" + name) && r.request().method() === "POST");

async function open(width, route = "/", config = {}) {
  const context = await browser.newContext({
    viewport: { width, height: width === 360 ? 800 : width <= 390 ? 844 : 920 }, locale: "en-US",
    serviceWorkers: "block", reducedMotion: "reduce", acceptDownloads: true,
  });
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== app.origin && url.protocol !== "blob:") {
      failures.push("Nonlocal request: " + url.origin);
      return route.abort();
    }
    return route.continue();
  });
  const p = await context.newPage();
  p.setDefaultTimeout(25_000);
  p.on("pageerror", e => failures.push(e.message));
  p.on("console", e => {
    if (e.type() === "error" && !e.text().includes("Failed to load resource")) failures.push(e.text());
  });
  if (config.denyClipboard) await p.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined }));
  if (config.clock) await p.clock.install();
  const response = await p.goto(app.origin + route);
  assert.equal(response.status(), 200);
  await display(p, "discover");
  await p.evaluate(() => document.fonts.ready);
  return { p, context, response };
}

async function audit(p, stage, screen) {
  await display(p, stage);
  await p.evaluate(() => document.fonts.ready);
  const result = await p.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const scroll = document.documentElement.scrollWidth - width;
    const clipped = [];
    const tiny = [];
    const copies = [];
    const controls = [];
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (!r.width || !r.height || style.visibility === "hidden" || !el.checkVisibility()) continue;
      const name = el.tagName + "." + el.classList.value;
      if (r.left < -0.5 || r.right > width + 0.5) clipped.push(name);
      if (el.matches("button, summary, input, textarea")) {
        controls.push(el.getAttribute("aria-label"), el.getAttribute("placeholder"));
        if (el.matches("input, textarea")) copies.push(el.value);
      }
      const text = Array.from(el.childNodes).filter(n => n.nodeType === 3 && n.textContent.trim());
      if (!text.length && !el.matches("input,textarea")) continue;
      if (parseFloat(style.fontSize) < 12) tiny.push(name);
      for (const node of text) {
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) {
          if (rect.left < -0.5 || rect.right > width + 0.5) clipped.push("text:" + name);
          if (["clip", "hidden"].includes(style.overflowX) &&
              (rect.left < r.left - 1 || rect.right > r.right + 1)) clipped.push("hidden:" + name);
        }
      }
    }
    const text = [document.body.innerText, ...controls, ...copies].filter(Boolean).join(" ");
    const jargon = text.match(/\b(?:CKB|RUSD|Pudge|Fiber|fnn|TLC|HTLC|RPC|UDT|LSP|Ed25519|crypto|wallet|token|blockchain|preimage|shannons?|hash|sha-?256|SSE|on-chain|off-chain|testnet)\b|0x[0-9a-f]{16,}/gi) || [];
    return { width, scroll, clipped, tiny, jargon };
  });
  metrics.push({ stage, ...result });
  assert.equal(result.scroll, 0, stage + " horizontal overflow");
  for (const k of ["clipped", "tiny", "jargon"]) assert.deepEqual(result[k], [], stage + " " + k);
  if (screen) {
    if (stage === "review") {
      const reserveBottom = await p.locator(".narrow .primary").evaluate(el =>
        el.getBoundingClientRect().bottom + window.scrollY);
      assert.ok(reserveBottom <= p.viewportSize().height, "show the full reserve button without scrolling");
    }
    if (stage === "room" && result.width === 1440) {
      assert.ok(await p.locator(".messages").evaluate(el => el.scrollHeight <= el.clientHeight),
        "the first sender and the complete sample exchange must be visible");
    }
    await p.mouse.move(0, 0);
    const path = publishScreens && result.width === 1440 ? join(root, "docs", "screens", screen)
      : join(dir, result.width + "-" + screen);
    await p.screenshot({ path, fullPage: true, animations: "disabled" });
  }
}

async function review(p, name, fee) {
  await click(p, "Review session with " + name);
  await display(p, "review");
  await button(p, "Reserve with " + fee).waitFor();
}
async function hold(p, fee) {
  await click(p, "Reserve with " + fee);
  await display(p, "waiting");
  await button(p, "Join demo for " + fee).waitFor();
}
async function joinRoom(p, fee) {
  await click(p, "Join demo for " + fee);
  await display(p, "room");
}
async function manual(p, rate) {
  const tick = next(p, "tick-slice");
  await click(p, "Add 30 sec for " + rate);
  assert.equal((await tick).status(), 200);
}
async function checkCertificate(p) {
  await click(p, "Verify certificate");
  await see(p, "5/5 checks passed");
  await audit(p, "receipt", "04-receipt-ed25519.png");
  await click(p, "Test a 1¢ change");
  await see(p, "A 1¢ change broke the signature");
  const download = p.waitForEvent("download");
  await click(p, "Save certificate");
  const file = await download;
  assert.match(file.suggestedFilename(), /^PulseDesk-.*\.json$/);
  const path = await file.path();
  const record = JSON.parse(await readFile(path, "utf8"));
  assert.equal(record.signatureAlgorithm, "Ed25519");
  assert.equal(record.totalUsd, 2.1);
  for (const k of ["chat", "scratchpad", "learnerName"]) assert.equal(k in record, false);
  await p.locator(".import summary").click();
  const input = p.locator('input[type="file"]');
  const requests = [];
  const track = req => requests.push(req.url());
  p.on("request", track);
  await input.setInputFiles(path);
  await see(p, "5/5 checks passed");
  await input.setInputFiles({ name: "edited.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ ...record, totalUsd: 2.11 })) });
  await see(p, "doesn’t match the signed session");
  p.off("request", track);
  assert.deepEqual(requests, [], "file checks must stay local");
  await file.delete();
}

async function macro() {
  const { p, context } = await open(1440);
  await audit(p, "discover", "01-discovery.png");
  await review(p, dina, "$1.50");
  await p.getByLabel("Stop billing after").selectOption("2");
  await has(p, "Maximum total");
  await has(p, "$2.10");
  await audit(p, "review", "02-review.png");
  await hold(p, "$1.50");
  await audit(p, "waiting", "02-hold-shield.png");
  await click(p, "Cancel and refund $1.50");
  await see(p, "Deposit returned");
  await has(p, "Demo budget $97.50");
  await has(p, "$0.00");
  await audit(p, "receipt", "05-refund.png");
  await p.goto(app.origin + direct);
  await display(p, "discover");
  assert.equal(await p.locator(".person").count(), 1);
  await has(p, dina);
  await review(p, dina, "$1.50");
  await p.getByLabel("Stop billing after").selectOption("2");
  await hold(p, "$1.50");
  await has(p, "Billing stops at $2.10");
  await joinRoom(p, "$1.50");
  await p.getByLabel("Message", { exact: true }).fill("I made our weekly report faster. How could I open?");
  await click(p, "Send message");
  await see(p, "weekly report");
  await click(p, "Show a sample reply");
  await see(p, "Start with the outcome");
  await p.getByLabel("Session notes").fill("Our team cut reporting time from two hours to ten minutes.");
  const saved = next(p, "scratchpad");
  await click(p, "Save notes");
  assert.equal((await saved).status(), 200);
  await p.locator(".demo-tools summary").click();
  await manual(p, "$0.30");
  await see(p, "1 × $0.30");
  await manual(p, "$0.30");
  await see(p, "2 × $0.30");
  await see(p, "Limit reached");
  assert.equal(await button(p, "Add 30 sec for $0.30").count(), 0);
  assert.equal(await button(p, "Resume").count(), 0);
  await audit(p, "room", "03-live-meter.png");
  await click(p, "End session");
  await display(p, "receipt");
  await has(p, "Demo budget $95.40");
  await has(p, "Dina Kusuma earned $2.10");
  await p.locator(".comparison summary").click();
  await has(p, "$0.3145 (62.9%)");
  await checkCertificate(p);
  await p.reload();
  await display(p, "receipt");
  await click(p, "Verify certificate");
  await see(p, "5/5 checks passed");
  await click(p, "Back to experts");
  await display(p, "discover");
  assert.equal(await p.locator(".person").count(), 3);
  await context.close();
  console.log("Macro PASS / refund, direct link, chat, notes, two intervals, totals, signature, altered and saved copies, reload");
}

async function meso() {
  const { p, context } = await open(390, direct, { denyClipboard: true });
  await click(p, "Copy link for " + dina);
  assert.equal(await p.locator(".manual input").inputValue(), app.origin + direct);
  await click(p, "All experts");
  assert.equal(await p.locator(".person").count(), 3);
  await p.goBack();
  assert.equal(await p.locator(".person").count(), 1);
  await p.goForward();
  await audit(p, "discover");
  await click(p, "Technical details");
  const dialog = p.getByRole("dialog");
  await dialog.waitFor();
  await has(p, "v0.11.0-rc2 target");
  await has(p, (facts.raw / 1024).toFixed(2) + " KiB raw");
  await has(p, (facts.gzip / 1024).toFixed(2) + " KiB gzip");
  await has(p, "0 external runtime dependencies");
  await has(p, facts.tests + "/" + facts.tests + " local tests");
  const select = dialog.getByRole("combobox");
  const count = dialog.getByLabel("30-sec intervals");
  await select.selectOption("minho-sea-fundraising");
  await count.fill("3");
  await has(p, "6.00 RUSD");
  for (const invalid of ["", "-1", "0.2", "1e2", "121"]) {
    await count.fill(invalid);
    assert.ok(await button(p, "Check sandbox quote").isDisabled());
  }
  await count.fill("0");
  await has(p, "3.75 RUSD");
  await select.selectOption("dina-ielts-english");
  await count.fill("2");
  await click(p, "Check sandbox quote");
  await see(p, "No hosted request was sent");
  await has(p, "210000000 units / 0xc845880");
  for (const ms of [refundRun.lockLatencyMs, refundRun.refundLatencyMs, paidRun.lockLatencyMs,
    paidRun.settleLatencyMs, ...paidRun.slices.map(s => s.latencyMs), paidRun.receipt.avgSettlementMs]) {
    await has(p, ms.toFixed(1) + " ms");
  }
  await dialog.getByText("Sandbox event log (2)").click();
  for (const ms of [paidRun.settleLatencyMs, refundRun.refundLatencyMs]) {
    await has(p, "Pudge recording / " + ms.toFixed(1) + " ms");
  }
  await p.getByText("Standalone v0.10.1 RUSD examples").click();
  assert.equal(await dialog.locator("details details").count(), 4);
  await p.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await p.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Technical details");

  await p.goto(app.origin + direct);
  await review(p, dina, "$1.50");
  await click(p, "Back to experts");
  assert.equal(await p.locator(".person").count(), 3);
  assert.equal(new URL(p.url()).searchParams.has("expert"), false);
  await review(p, minho, "$3.75");
  await audit(p, "review");
  await click(p, "Back to experts");
  await review(p, sora, "$2.50");
  const calls = [];
  p.on("request", req => { if (req.url().endsWith("/lock-hold")) calls.push(req.method()); });
  await button(p, "Reserve with $2.50").evaluate(el => { el.click(); el.click(); el.click(); });
  await audit(p, "waiting");
  assert.deepEqual(calls, ["POST"]);
  await click(p, "Technical details");
  assert.ok(await button(p, "Reset sandbox").isDisabled());
  assert.ok(await button(p, "Use local bridge").isDisabled());
  await click(p, "Close details");
  await joinRoom(p, "$2.50");
  await audit(p, "room");
  await p.locator(".demo-tools summary").click();
  await p.getByRole("checkbox").check();
  await see(p, "at demo speed");
  const automatic = await next(p, "tick-slice");
  assert.equal(automatic.status(), 200);
  const paid = (await automatic.json()).session;
  assert.equal(paid.slices.length, 1);
  await click(p, "Pause");
  await see(p, "No new charges");
  assert.ok(await button(p, "Add 30 sec for $0.50").isDisabled());
  const rejected = await context.request.post(app.origin + "/api/sessions/" + paid.id + "/tick-slice", {
    data: { expectedIndex: 2 },
  });
  assert.equal(rejected.status(), 409);
  assert.equal((await rejected.json()).code, "METERING_PAUSED");
  await p.getByRole("checkbox").uncheck();
  await see(p, "0:30 billed so far");
  await click(p, "Resume");
  await see(p, "Next $0.50");
  // Lose a successful response. Reconcile with GET before any new request can bill.
  await p.route("**/tick-slice", async route => {
    const ok = await route.fetch();
    assert.equal(ok.status(), 200);
    await route.abort("failed");
  }, { times: 1 });
  await click(p, "Add 30 sec for $0.50");
  await see(p, "Refresh session");
  assert.ok(await button(p, "Add 30 sec for $0.50").isDisabled());
  await click(p, "Refresh session");
  await see(p, "2 × $0.50");
  await has(p, "$3.50");
  await p.reload();
  await see(p, "Refresh session");
  await click(p, "Refresh session");
  await see(p, "Next $0.50");
  await click(p, "End session");
  await audit(p, "receipt");
  await has(p, "$3.50");
  await click(p, "Technical details");
  await click(p, "Reset sandbox");
  await click(p, "Clear demo sessions");
  await display(p, "discover");
  await has(p, "$97.50");
  await context.close();
  console.log("Meso PASS / history, clipboard fallback, quote bounds, modal, repeated actions, 5s timer, pause 409, lost reply, restore, reset");
}

async function micro() {
  const xss = '<img src=x onerror="window.testExecuted=true">';
  const { p, context, response } = await open(360, "/?expert=" + encodeURIComponent(xss), { clock: true });
  const headers = response.headers();
  assert.equal(headers["x-content-type-options"], "nosniff");
  assert.equal(headers["x-frame-options"], "DENY");
  assert.equal(headers["referrer-policy"], "strict-origin-when-cross-origin");
  assert.equal(headers["permissions-policy"], "camera=(), microphone=(), geolocation=()");
  for (const rule of ["script-src 'self'", "style-src 'self'", "default-src 'self'", "form-action 'self'",
    "frame-ancestors 'none'", "base-uri 'self'", "object-src 'none'"]) {
    assert.ok(headers["content-security-policy"].split("; ").includes(rule), rule);
  }
  assert.doesNotMatch(headers["content-security-policy"], /unsafe-inline|unsafe-eval/);
  await see(p, "expert link is unavailable");
  assert.equal(await p.locator("img").count(), 0);
  assert.equal((await p.locator("body").innerText()).includes(xss), false);
  for (const query of ["?expert=", "?expert=%E0%A4%A", "?expert=" + "s".repeat(256),
    "?expert=sora-rust-fullstack&expert=dina-ielts-english"]) {
    await p.goto(app.origin + "/" + query);
    await see(p, "expert link is unavailable");
    assert.equal(await p.locator(".person").count(), 3);
  }
  await click(p, "All experts");
  await audit(p, "discover", "mobile-experts.png");
  const first = button(p, "Review session with Sora Takahashi");
  await first.focus();
  await p.keyboard.press("Enter");
  await display(p, "review");
  await hold(p, "$2.50");
  const room = (await context.cookies(app.origin + "/api/sessions")).find(c => c.name === "pd_room");
  assert.ok(room.httpOnly && room.sameSite === "Strict" && room.path === "/api");
  const canceled = next(p, "cancel-hold");
  await p.clock.fastForward(121_000);
  assert.equal((await canceled).status(), 200);
  await see(p, "Deposit returned");
  await has(p, "$97.50");
  await click(p, "Back to experts");
  await review(p, dina, "$1.50");
  await p.getByLabel("Stop billing after").selectOption("2");
  await audit(p, "review", "mobile-review.png");
  await hold(p, "$1.50");
  await audit(p, "waiting", "mobile-hold.png");
  await joinRoom(p, "$1.50");
  await audit(p, "room", "mobile-room.png");
  await click(p, "Pause");
  await see(p, "No new charges");
  await p.getByLabel("Message", { exact: true }).fill(xss + "Z".repeat(128));
  await p.keyboard.press("Enter");
  await p.locator(".messages .learner").waitFor();
  await has(p, xss);
  const notes = p.getByLabel("Session notes");
  await notes.fill(xss);
  const saved = next(p, "scratchpad");
  await click(p, "Save notes");
  assert.equal((await saved).status(), 200);
  assert.equal(await notes.inputValue(), xss);
  assert.equal(await p.locator("img").count(), 0);
  assert.equal(await p.evaluate(() => window.testExecuted), undefined);
  await audit(p, "room");
  await click(p, "End session");
  await display(p, "receipt");
  await click(p, "Verify certificate");
  await see(p, "5/5 checks passed");
  await audit(p, "receipt", "mobile-receipt.png");
  await has(p, "0 × 30 sec");
  await has(p, "$1.50");
  await click(p, "Back to experts");
  await review(p, minho, "$3.75");
  await hold(p, "$3.75");
  await joinRoom(p, "$3.75");
  await p.clock.fastForward(31_000);
  await see(p, "1 × $0.75");
  await has(p, "$4.50");
  // Exercise the visibility handler without activating a desktop window.
  await p.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await see(p, "No new charges");
  await p.clock.fastForward(95_000);
  await p.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await has(p, "1 × $0.75");
  await click(p, "End session");
  await display(p, "receipt");
  await has(p, "$4.50");
  await context.close();
  console.log("Micro PASS / malformed & duplicate links, keyboard, expiry, cookie isolation, inert HTML, long words, security headers");
}

try {
  browser = await chromium.launch(launchOptions);
  console.log("Chromium", browser.version());
  const tasks = { macro, meso, micro };
  const only = process.argv.slice(2).filter(a => !a.startsWith("--"));
  for (const [key, run] of Object.entries(tasks)) {
    if (only.length && !only.includes(key)) continue;
    try { await run(); }
    catch (error) { failures.push(key + " / " + (error.stack || error)); }
  }
  assert.ok(metrics.length, "No browser checks ran");
  for (const width of new Set(metrics.map(m => m.width))) {
    const observed = metrics.filter(m => m.width === width);
    console.log(width + " px", [...new Set(observed.map(m => m.stage))].join(", "),
      "/ overflow", Math.max(...observed.map(m => m.scroll)), "px / clipped", observed.flatMap(m => m.clipped).length,
      "/ <12px", observed.flatMap(m => m.tiny).length, "/ crypto", observed.flatMap(m => m.jargon).length);
  }
  if (failures.length) throw new Error(failures.join("\n"));
} finally {
  await browser?.close();
  await app.close();
}
