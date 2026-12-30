const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const { launch, ytCard, img, ai, real } = require("./harness");

const shot = (name) => path.join(__dirname, "out", name);
const PAGES = {
  "www.youtube.com": ytCard("ai1", ai[0].name) + ytCard("real1", real[0].name) + ytCard("text1", ai[1].name, "#sora2"),
  "www.facebook.com": `<div role="article" aria-posinset="1" id="fb" style="width:500px;height:320px"><h3><a>Người A</a></h3><span>Ảnh đẹp hôm nay</span><br>${img(ai[2].name)}</div>`,
};
let env;
test.before(async () => { env = await launch(PAGES); });
test.after(async () => { await env?.close(); });
test.beforeEach(async () => {
  env.errors.length = 0;
  await env.popup.evaluate(() => chrome.storage.local.clear());
  for (const page of env.context.pages()) if (page !== env.popup) await page.close();
});

const badge = (page, id) => page.locator(`#${id} > .aib-ai`);
const enable = (extra = {}) => env.set({ aiEnabled: true, aiImages: true, ...extra });
const counters = (page) => page.evaluate(() => JSON.parse(document.documentElement.dataset.aibAi || "{}"));

test("mặc định tắt: không nạp model, không gắn nhãn", async () => {
  const page = await env.open();
  await page.waitForTimeout(2000);
  assert.strictEqual(await page.locator(".aib-ai").count(), 0);
  assert.strictEqual(await env.offscreen(), 0);
});

test("bật: ảnh AI được gắn nhãn, ảnh thật thì không, bài đã che theo chữ không bị phân tích", async () => {
  await enable();
  const page = await env.open();
  const started = Date.now();
  await badge(page, "ai1").waitFor({ timeout: 60000 });
  console.log(`      nhãn đầu tiên sau ${Date.now() - started} ms (gồm nạp model)`);
  await page.waitForTimeout(2500);
  assert.strictEqual(await badge(page, "real1").count(), 0);
  assert.strictEqual(await badge(page, "text1").count(), 0);
  assert.strictEqual((await counters(page)).checked, 2);
  await page.screenshot({ path: shot("ui-youtube-vi.png") });
  assert.deepStrictEqual(env.errors, []);
});

test("facebook: ảnh trong bài viết được gắn nhãn", async () => {
  await enable();
  const page = await env.open("www.facebook.com");
  await badge(page, "fb").waitFor({ timeout: 60000 });
  await page.screenshot({ path: shot("ui-facebook.png") });
});

test("video đang phát: lấy khung hình để kiểm", async () => {
  await enable();
  const page = await env.open();
  await page.evaluate(async (name) => {
    const source = new Image(); source.crossOrigin = "anonymous"; source.src = `https://i.ytimg.com/fx/${name}`; await source.decode();
    const canvas = document.createElement("canvas"); canvas.width = 640; canvas.height = 360;
    setInterval(() => canvas.getContext("2d").drawImage(source, 0, 0, 640, 360), 100);
    document.body.insertAdjacentHTML("afterbegin", '<ytd-video-renderer id="vid" style="display:block;width:340px;height:220px"><a href="/watch?v=vid">v</a></ytd-video-renderer>');
    const video = Object.assign(document.createElement("video"), { muted: true, width: 320, height: 180, srcObject: canvas.captureStream(10) });
    document.getElementById("vid").append(video);
    await video.play();
  }, ai[3].name);
  await badge(page, "vid").waitFor({ timeout: 60000 });
});

test("ảnh không cho đọc (không CORS): bỏ qua, không gắn nhãn, không lặp lại", async () => {
  await enable();
  const page = await env.open();
  await page.evaluate((name) => document.body.insertAdjacentHTML("afterbegin",
    `<ytd-video-renderer id="nocors" style="display:block;width:340px;height:200px"><img src="https://i.ytimg.com/nocors/${name}" width="320" height="180"><a href="/watch?v=n">n</a></ytd-video-renderer>`), ai[4].name);
  await page.waitForFunction(() => JSON.parse(document.documentElement.dataset.aibAi || "{}").skipped >= 1, null, { timeout: 30000 });
  await page.waitForTimeout(2000);
  assert.strictEqual((await counters(page)).skipped, 1);
  assert.strictEqual(await badge(page, "nocors").count(), 0);
});

test("'Không phải AI' gỡ nhãn và nhớ sau khi tải lại", async () => {
  await enable();
  const page = await env.open();
  await badge(page, "ai1").locator(".aib-ai-wrong").click({ timeout: 60000 });
  assert.strictEqual(await badge(page, "ai1").count(), 0);
  await page.reload();
  await page.waitForTimeout(3000);
  assert.strictEqual(await badge(page, "ai1").count(), 0);
});

test("'Không phải AI' vẫn nhớ khi địa chỉ ảnh đổi", async () => {
  await enable();
  const page = await env.open();
  await badge(page, "ai1").locator(".aib-ai-wrong").click({ timeout: 60000 });
  await page.locator("#ai1 img").evaluate((el) => { el.src += "?token=moi"; });
  await page.waitForTimeout(5000);
  assert.strictEqual(await badge(page, "ai1").count(), 0);
});

test("'Chặn video' trên nhãn thì che bài và gỡ nhãn", async () => {
  await enable();
  const page = await env.open();
  await badge(page, "ai1").locator(".aib-ai-block").click({ timeout: 60000 });
  await page.locator("#ai1.aib-blocked").waitFor({ timeout: 5000 });
  await page.waitForTimeout(1000);
  assert.strictEqual(await badge(page, "ai1").count(), 0);
});

test("ảnh trong thẻ đổi sang nội dung thật: nhãn cũ phải biến mất", async () => {
  await enable();
  const page = await env.open();
  await badge(page, "ai1").waitFor({ timeout: 60000 });
  await page.locator("#ai1 img").evaluate((el, name) => { el.src = `https://i.ytimg.com/fx/${name}`; }, real[1].name);
  await badge(page, "ai1").waitFor({ state: "detached", timeout: 15000 });
  await page.waitForTimeout(2000);
  assert.strictEqual(await badge(page, "ai1").count(), 0);
});

test("tắt AI: gỡ nhãn và đóng model; bật lại thì có lại", async () => {
  await enable();
  const page = await env.open();
  await badge(page, "ai1").waitFor({ timeout: 60000 });
  await env.set({ aiEnabled: false });
  await page.waitForTimeout(1500);
  assert.strictEqual(await page.locator(".aib-ai").count(), 0);
  assert.strictEqual(await env.offscreen(), 0);
  await enable();
  await badge(page, "ai1").waitFor({ timeout: 60000 });
});

test("tắt cả extension thì AI cũng dừng", async () => {
  await enable({ enabled: false });
  const page = await env.open();
  await page.waitForTimeout(2500);
  assert.strictEqual(await page.locator(".aib-ui").count(), 0);
});

test("rảnh thì đóng model trả RAM, có nội dung mới thì tự nạp lại", async () => {
  await enable({ aiIdleMs: 3000 });
  const page = await env.open();
  await badge(page, "ai1").waitFor({ timeout: 60000 });
  await env.popup.waitForFunction(async () => (await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] })).length === 0, null, { timeout: 30000, polling: 500 });
  await page.evaluate((html) => document.body.insertAdjacentHTML("afterbegin", html), ytCard("late", ai[5].name));
  await badge(page, "late").waitFor({ timeout: 60000 });
});

test("hai tab cùng lúc đều có kết quả", async () => {
  await enable();
  const first = await env.open();
  const second = await env.open("www.facebook.com");
  await badge(second, "fb").waitFor({ timeout: 60000 });
  await first.bringToFront();
  await badge(first, "ai1").waitFor({ timeout: 60000 });
});

test("cuộn nhanh qua 60 bài: chỉ kiểm bài dừng lại xem, bài đó có kết quả", async () => {
  await enable();
  const page = await env.open();
  await badge(page, "ai1").waitFor({ timeout: 60000 });
  await page.evaluate((html) => document.body.insertAdjacentHTML("beforeend", html),
    Array.from({ length: 60 }, (_, i) => ytCard(`f${i}`, (i % 2 ? real : ai)[6 + (i % 30)].name)).join("") + ytCard("last", ai[7].name) + '<div style="height:600px"></div>');
  await page.waitForTimeout(800);
  const before = (await counters(page)).checked;
  for (let y = 0; y < 14000; y += 700) { await page.mouse.wheel(0, 700); await page.waitForTimeout(80); }
  await page.locator("#last").scrollIntoViewIfNeeded();
  const started = Date.now();
  await badge(page, "last").waitFor({ timeout: 60000 });
  const after = (await counters(page)).checked;
  console.log(`      kiểm thêm ${after - before}/61 bài; bài dừng lại có nhãn sau ${Date.now() - started} ms`);
  assert.ok(after - before < 30, `kiểm quá nhiều: ${after - before}`);
});

test("đổi ngôn ngữ: nhãn đổi theo; popup hiện trạng thái", async () => {
  await enable({ language: "en" });
  const page = await env.open();
  await badge(page, "ai1").waitFor({ timeout: 60000 });
  assert.match(await badge(page, "ai1").textContent(), /Possibly AI.*Block video.*Not AI/);
  await env.popup.reload();
  await env.popup.waitForFunction(() => /ms each/.test(document.getElementById("ai-status").textContent), null, { timeout: 10000 });
  await env.popup.setViewportSize({ width: 304, height: 520 });
  await env.popup.screenshot({ path: shot("ui-popup.png"), fullPage: true });
});

test("mặc định không kiểm ảnh tĩnh, chỉ kiểm video đang phát", async () => {
  await env.set({ aiEnabled: true });
  const page = await env.open();
  await page.waitForTimeout(3000);
  assert.strictEqual(await page.locator(".aib-ai").count(), 0);
  assert.strictEqual(await env.offscreen(), 0);
});

test("không có yêu cầu mạng ra ngoài trang đang xem và ảnh của trang", () => {
  assert.deepStrictEqual(env.external.filter((u) => !u.includes("favicon")), []);
});
