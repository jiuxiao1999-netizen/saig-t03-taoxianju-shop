import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { writeFileSync, existsSync, readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
const { chromium } = (
  await import(process.env.PW_CORE_PATH || "playwright-core")
).default;
const base = "http://127.0.0.1:8750",
  db = "/tmp/t03-verify.db";
assert(!existsSync(db), "Use a fresh verification database");
let server, browser;
async function start() {
  server = spawn("./start.sh", [], {
    env: { ...process.env, PORT: "8750", DB_PATH: db },
    stdio: "inherit",
  });
  await delay(550);
  assert.equal(server.exitCode, null);
}
async function stop() {
  if (server?.exitCode === null) {
    const done = once(server, "exit");
    server.kill();
    await done;
  }
}
const errors = [],
  external = [],
  metrics = {};
const time = (t) => ((Date.now() - t) / 1000).toFixed(2) + "s";
const snap = async (p, n, name) => {
  await p.locator(".toast").first().waitFor({ state: "hidden" });
  await p.mouse.move(1, 1);
  await delay(260);
  await p.screenshot({
    path: "deliverables/order-" + n + "/screenshots/" + name + ".png",
    animations: "disabled",
  });
  console.log(name);
};
async function page(path, mobile = false) {
  const p = await browser.newPage({
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    colorScheme: "light",
  });
  p.setDefaultTimeout(6500);
  p.on("console", (msg) => {
    if (msg.type() === "error") {
      errors.push(msg.text());
      console.log(msg.text());
    }
  });
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.on("request", (r) => {
    if (new URL(r.url()).origin !== base) external.push(r.url());
  });
  p.on("dialog", (d) => d.accept());
  await p.goto(base + path);
  return p;
}
const fit = async (p) =>
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
const theme = async (p) => {
  for (const value of ["dark", "light"]) {
    await p.click("[data-theme-toggle]");
    await delay(300);
    assert.equal(await p.getAttribute("html", "data-theme"), value);
    const colors = await p.evaluate(() => [
      getComputedStyle(document.body).color,
      getComputedStyle(document.body).backgroundColor,
    ]);
    console.log(value, colors);
    assert.notEqual(colors[0], colors[1]);
    if (p.viewportSize().width === 390) await fit(p);
  }
};
try {
  await start();
  browser = await chromium.launch({ channel: "chrome" });
  const a = await page("/"),
    m = await page("/m", true),
    k = await page("/kitchen");
  const api = async (path, data, status = 200) => {
    const res = await a.request.fetch(base + "/api/" + path, {
      method: data ? "POST" : "GET",
      data,
    });
    const val = await res.json();
    assert.equal(res.status(), status, JSON.stringify(val).slice(0, 160));
    return val;
  };
  const member = async () => (await api("members/9")).member;
  await theme(m);
  await theme(k);
  await theme(a);
  await a.click("[data-tab=menu]");
  await a.fill('[data-price-input="1"]', "21");
  await a.click('[data-save-price="1"]');
  await a.waitForSelector('[data-price-input="1"][value="21"]');
  let t = Date.now();
  await a.click('[data-toggle-soldout="2"]');
  await m.waitForSelector('[data-dish-id="2"] button:disabled');
  assert.equal(await m.innerText('[data-dish-id="1"] .dish-price'), "¥21");
  metrics["17.4"] = time(t) + " / 409";
  await api(
    "orders",
    { table_no: "A03", dine_type: "dine_in", items: [{ menu_id: 2, qty: 1 }] },
    409,
  );
  await snap(a, 17, "06_menu_live");
  await a.click("#openQrBtn");
  await a.waitForSelector("#qrSvgWrap svg");
  await snap(a, 17, "04_admin_menu_price_soldout_qr");
  await a.locator("[data-close-modal=qrModal]").first().click();
  const terms = readFileSync("backend/ad_compliance.ts", "utf8")
    .match(/'[^']+'\.split\(' '\)/g)
    .flatMap((x) => x.split("'")[1].split(" "));
  for (const q of ["两个人不吃辣怎么点？", "25元以内不辣"]) {
    await m.fill("#assistantInput", q);
    const resp = m.waitForResponse("**/recommend");
    await m.click("#assistantSendBtn");
    const rec = await (await resp).json();
    console.log(rec.reply, rec.total_yuan);
    assert(
      rec.recommended_items.length &&
        rec.recommended_items.every(
          (x) => x.id !== 2 && !x.is_sold_out && x.spicy_level === 0,
        ),
    );
    assert(!terms.some((w) => rec.reply.includes(w)));
    if (q.includes("25")) assert(rec.total_yuan <= 25);
  }
  metrics["17.2"] = "2 / 2";
  await m
    .locator("#assistantResult")
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  await snap(m, 17, "01_mobile_menu_assistant");
  await m.click("[data-theme-toggle]");
  await snap(m, 17, "08_mobile_dark");
  await m.click("[data-theme-toggle]");
  const size = () =>
    m
      .locator(".dish-name")
      .first()
      .evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  const normal = await size();
  await m.click("#elderToggleBtn");
  await fit(m);
  const large = await size(),
    height = await m.evaluate(() =>
      Math.min(
        ...[...document.querySelectorAll("button")]
          .map((e) => e.offsetHeight)
          .filter(Boolean),
      ),
    );
  console.log({ normal, large, height });
  assert(large > normal && height >= 52);
  metrics["17.3"] = large + " / " + height + " px";
  await m.click('[data-read-dish="1"]');
  await m
    .locator(".dish-card")
    .first()
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  await snap(m, 17, "02_mobile_elderly_large_font");
  await m.click("#elderToggleBtn");
  await m.click("#navMember");
  await m.fill("#mNickname", "小陶");
  await m.fill("#mPhoneTail", "0621");
  assert(!(await m.isChecked("#mConsent")));
  await snap(m, 21, "01_mobile_one_step_join_consent");
  await m.click("#joinSubmitBtn");
  await m.waitForSelector("#toggleConsentBtn");
  const joined = await member();
  assert.deepEqual(
    [joined.marketing_consent, joined.points, joined.coupons[0].discount_yuan],
    [0, 20, 5],
  );
  await m.waitForSelector("[data-use-coupon]");
  await fit(m);
  await snap(m, 21, "02_mobile_points_coupon_redeem");
  const remind = async (status) =>
    api(
      "members/reminders/send",
      { message: "欢迎来店尝尝新面", member_ids: [9] },
      status,
    );
  await remind(403);
  const consent = m.waitForResponse("**/consent");
  await m.click("#toggleConsentBtn");
  await consent;
  assert.equal((await remind(200)).sent_count, 1);
  await m.click("#navOrder");
  for (let i = 0; i < 2; i++) {
    await m.click('.qty-add[data-id="1"]');
    await m.click("#openCheckoutBtn");
    await m.waitForSelector("#checkoutModal.open");
    assert.equal(await m.innerText("#coTotal"), i ? "¥21.00" : "¥16.00");
    await m.fill("#orderNoteInput", "少葱");
    const response = m.waitForResponse("**/orders");
    t = Date.now();
    await m.click("#confirmOrderBtn");
    const { order } = await (await response).json();
    assert.equal(order.total_yuan, i ? 21 : 16);
    await m.waitForSelector("#receiptModal.open");
    const ticket = '[data-order-id="' + order.id + '"]';
    await k.waitForSelector("#listPending " + ticket);
    if (!i) {
      metrics["17.5"] = time(t) + " / 已出餐";
      await snap(m, 17, "07_order_receipt");
      await k.click(ticket + " [data-print-order]");
      assert.match(
        await k.innerText("#printReceiptArea"),
        /A03[\s\S]*16\.00[\s\S]*少葱/,
      );
      await snap(k, 17, "03_kitchen_realtime_receipt");
      await k.click("#closePrintBtn");
      await k.click(ticket + " [data-next=preparing]");
      await k.click(ticket + " [data-next=ready]");
      await k.waitForSelector("#listReady " + ticket);
      await k.click("[data-theme-toggle]");
      await snap(k, 17, "09_kitchen_dark");
      await k.click("[data-theme-toggle]");
    }
    await m.click("#receiptDoneBtn");
  }
  metrics["17.1"] = "2 / 2";
  assert.equal((await member()).points, 57);
  metrics["21.1"] = "1 次 / 未授权";
  metrics["21.2"] = "+20 分 / 1 张";
  metrics["21.3"] = "减 5 元 / 1 次";
  await m.click("#navMember");
  await m.click("#unsubscribeBtn");
  await m.waitForSelector('#memberContent :text("已退订")');
  await remind(403);
  const logs = (await api("members/reminders/logs")).logs.filter(
    (x) => x.member_id === 9,
  );
  assert.deepEqual(
    logs.map((x) => x.status),
    ["blocked", "sent", "blocked"],
  );
  metrics["21.4"] = "403 / 2 次";
  await snap(m, 21, "03_mobile_one_step_unsubscribe");
  await a.click("[data-tab=members]");
  await a.waitForSelector('#memRepeatDetail:text("总会员 9 人")');
  const { members, summary } = await api("members");
  assert.equal(members.filter((x) => x.order_count >= 2).length, 6);
  assert.equal(await a.innerText("#memRepeatRate"), "66.7%");
  assert.equal(await a.innerText("#memRedeemRate"), "44.4%");
  assert.equal(summary.total_coupons_redeemed, 4);
  metrics["21.5"] = "66.7% · 44.4%";
  await snap(a, 21, "04_admin_repurchase_rate_dashboard");
  await a.click("#refreshLogsBtn");
  await a.waitForSelector('#reminderLogsBody :text("小陶")');
  await a
    .locator("#reminderLogsBody")
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  await snap(a, 21, "05_admin_reminder_consent_audit");
  await a.click("[data-tab=overview]");
  await a.click("[data-theme-toggle]");
  await a.evaluate(() => scrollTo(0, 0));
  await snap(a, 17, "05_dark_theme_overview");
  await a.click("[data-theme-toggle]");
  await a.click("[data-tab=reviews]");
  await a.waitForSelector('#revStatTotal:text-is("50")');
  const reviews = () => api("reviews");
  const seed = await reviews();
  assert.deepEqual(seed.stats, {
    total: 50,
    positive: 28,
    neutral: 11,
    negative: 11,
    unread_negative_count: 6,
    published_count: 5,
  });
  for (const x of seed.reviews)
    assert.equal(
      x.sentiment,
      x.id <= 8 || (x.id >= 21 && x.id <= 40) ? "positive" : x.id <= 13 || (x.id >= 41 && x.id <= 46) ? "neutral" : "negative",
    );
  metrics["19.2"] = "50/50 · 100%";
  await a.waitForSelector("#reviewList > .is-negative-unread:first-child");
  await a.waitForSelector("#reviewsUrgentBar");
  await snap(a, 19, "01_reviews_dashboard_urgent_alert");
  await a.click("#openBatchImportBtn");
  await a.fill(
    "#batchImportText",
    "匿名食客51|5|鱼籽炸酱面很好吃，鱼籽很香|鱼籽炸酱面\n匿名食客52|3|味道一般|卤蛋\n匿名食客53|1|馄饨漏汤，送达太慢|小馄饨",
  );
  t = Date.now();
  await a.click("#submitBatchImportBtn");
  await a.waitForSelector('#reviewsUrgentText:text("7")');
  metrics["19.3"] = time(t) + " / 6→7";
  const imported = await reviews();
  assert.equal(imported.stats.total, 53);
  assert.deepEqual(
    [51, 52, 53].map(
      (id) => imported.reviews.find((x) => x.id === id).sentiment,
    ),
    ["positive", "neutral", "negative"],
  );
  metrics["19.1"] = "3 / 3";
  await snap(a, 19, "02_reviews_import_classification");
  const draft = '[data-draft-input="53"]',
    publish = '[data-publish-review="53"]',
    endpoint = "reviews/53/publish";
  const good = await api("reviews/51/generate-draft", { tone: "warm" });
  assert.match(good.draft_reply, /鱼籽/);
  await a.click('[data-gen-draft="53"]');
  await a.waitForFunction(
    (s) => document.querySelector(s)?.value.includes("封口"),
    draft,
  );
  const copy = await a.inputValue(draft);
  assert.match(copy, /馄饨/);
  metrics["19.4"] = "2 / 2";
  assert.equal((await reviews()).stats.unread_negative_count, 7);
  await a
    .locator(draft)
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  await snap(a, 19, "03_reviews_personalized_draft_confirm");
  const unsafe = copy + " 13" + "0".repeat(9);
  assert.match(
    (await api(endpoint, { operator_confirmed: true, reply_text: unsafe }, 400))
      .error,
    /隐私/,
  );
  await api(endpoint, { reply_text: copy }, 400);
  await a.fill(draft, unsafe);
  await a.click(publish);
  await a.waitForSelector('[data-rev-err="53"]:text("拦截")');
  await snap(a, 19, "04_reviews_privacy_guard_blocked");
  await a.fill(draft, copy);
  await a.click(publish);
  const sent = a.locator('[data-review-card="53"] .alert-ok');
  await sent.waitFor();
  const final = await reviews(),
    review = final.reviews.find((x) => x.id === 53);
  assert(
    review.published_at &&
      review.published_reply === copy &&
      final.stats.unread_negative_count === 6,
  );
  metrics["19.5"] = "拒 2 / 发 1";
  await a.click("[data-theme-toggle]");
  await sent.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await snap(a, 19, "05_reviews_published_dark_mode");
  await Promise.all([a.close(), m.close(), k.close()]);
  const request = await browser.newContext();
  const read = async () =>
    Promise.all(
      ["menu", "orders", "reviews", "members/9", "members/reminders/logs"].map(
        async (p) => (await request.request.get(base + "/api/" + p)).json(),
      ),
    );
  const before = await read();
  assert.equal(before[3].member.status, "unsubscribed");
  assert.equal(before[0].items.find((x) => x.id === 1).price_yuan, 21);
  await stop();
  await start();
  assert.deepEqual(await read(), before);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log(
    metrics,
    "restart PASS, external_requests=0 console.error=0 pageerror=0",
  );
  writeFileSync(
    "deliverables/results.json",
    JSON.stringify(metrics, null, 2) + "\n",
  );
} finally {
  await browser?.close();
  await stop();
}
