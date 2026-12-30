// Nạp extension thật vào Chromium, chạy trên trang giả lập (không cần mạng hay tài khoản).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require("playwright");

const ext = process.env.AIB_EXT || path.join(__dirname, "..", "extension");
const video = (id, title, handle = "normal") =>
  `<ytd-video-renderer id="${id}" style="display:block;width:400px;height:140px">
     <a href="/@${handle}">${handle}</a><h3 class="title">${title}</h3><span class="age">2 giờ trước</span>
   </ytd-video-renderer>`;
const PAGES = {
  "www.youtube.com": video("ai", "Mèo nhảy #sora2", "slop") + video("ok", "Cách nấu phở", "bep") +
    video("vn", "Món ngon", encodeURIComponent("kênhviệt")),
  "www.tiktok.com": `<article id="ai"><a href="/@slop">slop</a><p>AI-generated</p></article>
    <article id="ok"><a href="/@a">a</a><p>du lịch</p></article>
    <div><div id="s1"><div data-e2e="search_top-item" style="height:40px">video</div><div><p>#aivideo</p><a href="/@us1">u</a></div></div><div id="s2"><div data-e2e="search_top-item" style="height:40px">video</div><div><p>thường</p><a href="/@us2">u</a></div></div></div>
    <div><div id="c1"><div data-e2e="challenge-item" style="height:40px">video</div><div><p>#aivideo</p><a href="/@uc1">u</a></div></div><div id="c2"><div data-e2e="challenge-item" style="height:40px">video</div><div><p>thường</p><a href="/@uc2">u</a></div></div></div>
    <div><div id="x1"><div data-e2e="explore-item" style="height:40px">video</div><div><p>#aivideo</p><a href="/@ux1">u</a></div></div><div id="x2"><div data-e2e="explore-item" style="height:40px">video</div><div><p>thường</p><a href="/@ux2">u</a></div></div></div>`,
  "www.facebook.com": `<div role="article" aria-posinset="1" id="ai"><h3><a>Người A</a></h3><span>Thông tin về AI</span></div>
    <div role="article" aria-posinset="2" id="ok"><h3><a>Người B</a></h3><span>Chào buổi sáng</span>
      <div role="article" id="comment"><span>#sora2</span></div></div>`,
};

let context, profile, popup;
const errors = [];

test.before(async () => {
  profile = fs.mkdtempSync(path.join(os.tmpdir(), "aib-e2e-"));
  context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "chrome-extension:") return route.continue();
    const body = PAGES[url.hostname];
    return body === undefined ? route.abort()
      : route.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><meta charset="utf-8"><body>${body}</body>` });
  });
  const manager = await context.newPage();
  await manager.goto("chrome://extensions");
  const id = await manager.locator("extensions-item").first().getAttribute("id");
  popup = await context.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await manager.close();
});

test.after(async () => {
  await context?.close();
  fs.rmSync(profile, { recursive: true, force: true });
});

test.beforeEach(async () => {
  errors.length = 0;
  await popup.evaluate(() => chrome.storage.local.clear());
});

const settle = (page) => page.waitForTimeout(700);
const blocked = (page, id) => page.locator(`#${id}`).evaluate((el) => el.classList.contains("aib-blocked"));
const set = (values) => popup.evaluate((v) => chrome.storage.local.set(v), values);
const stored = () => popup.evaluate(() => chrome.storage.local.get());

async function open(host) {
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().includes("Failed to load") && errors.push(m.text()));
  await page.goto(`https://${host}/`);
  await page.locator(".aib-card").first().waitFor({ state: "attached" });
  await settle(page);
  return page;
}

// Đếm số lần DOM đổi khi trang đứng yên: khác 0 nghĩa là extension tự kích hoạt lại chính nó.
const idleMutations = (page) => page.evaluate(() => new Promise((resolve) => {
  let n = 0;
  const o = new MutationObserver((list) => { n += list.length; });
  o.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  setTimeout(() => { o.disconnect(); resolve(n); }, 1500);
}));

for (const host of Object.keys(PAGES)) {
  test(`${host}: che đúng bài, không lỗi, không lặp vô hạn`, async () => {
    const page = await open(host);
    assert.strictEqual(await blocked(page, "ai"), true);
    assert.strictEqual(await blocked(page, "ok"), false);
    assert.strictEqual(await idleMutations(page), 0);
    assert.deepStrictEqual(errors, []);
    await page.close();
  });
}

test("tiktok: chú thích nằm cạnh video vẫn được tính, không lan sang bài bên cạnh", async () => {
  const page = await open("www.tiktok.com");
  for (const prefix of ["s", "c", "x"]) {
    assert.strictEqual(await blocked(page, prefix + "1"), true, prefix + "1");
    assert.strictEqual(await blocked(page, prefix + "2"), false, prefix + "2");
  }
  await page.close();
});

test("facebook: bài bọc bằng display:contents vẫn bị làm mờ, nhận nhãn 'AI content'", async () => {
  const page = await open("www.facebook.com");
  await page.evaluate(() => document.body.insertAdjacentHTML("beforeend",
    '<div aria-posinset="9" id="wrapped" style="height:200px"><div style="display:contents"><h3><a>C</a></h3><span>AI content</span></div></div>'));
  await settle(page);
  assert.strictEqual(await blocked(page, "wrapped"), true);
  const blur = await page.locator("#wrapped > .aib-cover").evaluate((el) => getComputedStyle(el).backdropFilter);
  assert.match(blur, /blur/);
  await page.close();
});

test("facebook: bình luận lồng bên trong không bị xử lý riêng", async () => {
  const page = await open("www.facebook.com");
  assert.strictEqual(await blocked(page, "comment"), false);
  await page.close();
});

test("'Vẫn xem' giữ nguyên khi phần chữ phụ trong bài đổi", async () => {
  const page = await open("www.youtube.com");
  await page.locator("#ai .aib-show").click();
  await page.locator("#ai .age").evaluate((el) => { el.textContent = "3 giờ trước"; });
  await settle(page);
  assert.strictEqual(await blocked(page, "ai"), false);
  await page.close();
});

test("phần tử được tái sử dụng cho video khác thì đánh giá lại", async () => {
  const page = await open("www.youtube.com");
  await page.locator("#ok .title").evaluate((el) => { el.firstChild.nodeValue = "Chó robot #veo3"; });
  await settle(page);
  assert.strictEqual(await blocked(page, "ok"), true);
  await page.close();
});

test("trang tự xóa lớp che thì được che lại", async () => {
  const page = await open("www.youtube.com");
  await page.locator("#ai .aib-cover").evaluate((el) => el.remove());
  await settle(page);
  assert.strictEqual(await page.locator("#ai .aib-cover").count(), 1);
  await page.close();
});

test("tắt thì gỡ hết, bật lại thì che lại, không nhân đôi nút", async () => {
  const page = await open("www.youtube.com");
  await set({ enabled: false });
  await settle(page);
  assert.strictEqual(await page.locator(".aib-ui").count(), 0);
  for (let i = 0; i < 10; i++) await set({ enabled: i % 2 === 1 });
  await settle(page);
  assert.strictEqual(await page.locator("#ai .aib-cover").count(), 1);
  assert.strictEqual(await page.locator("#ai .aib-report").count(), 1);
  assert.deepStrictEqual(errors, []);
  await page.close();
});

test("bấm báo cáo hai kênh liên tiếp không mất dữ liệu", async () => {
  const page = await open("www.youtube.com");
  await page.evaluate(() => document.querySelectorAll("#ok .aib-channel, #ai .aib-channel").forEach((b) => b.click()));
  await settle(page);
  assert.deepStrictEqual((await stored()).blockedAuthors.sort(), ["bep", "slop"]);
  await page.close();
});

test("'Chặn video' chỉ che video đó, không chặn kênh", async () => {
  const page = await open("www.youtube.com");
  await page.locator("#ok .aib-video").evaluate((b) => b.click());
  await settle(page);
  assert.strictEqual(await blocked(page, "ok"), true);
  assert.strictEqual(await blocked(page, "vn"), false);
  const data = await stored();
  assert.strictEqual(data.blockedVideos.length, 1);
  assert.strictEqual(data.blockedAuthors, undefined);
  await page.close();
});

test("facebook Reels: trình phát không nằm trong bài viết vẫn được lọc", async () => {
  const page = await open("www.facebook.com");
  await page.evaluate(() => document.body.insertAdjacentHTML("beforeend",
    '<div data-video-id="111" id="reel" style="position:relative;height:300px"><h2><a>D</a></h2><span>AI info</span></div>' +
    '<div data-video-id="222" id="reel2" style="position:relative;height:300px"><h2><a>E</a></h2><span>Buổi sáng ở quê</span></div>'));
  await settle(page);
  assert.strictEqual(await blocked(page, "reel"), true);
  assert.strictEqual(await blocked(page, "reel2"), false);
  await page.locator("#reel2 .aib-video").evaluate((b) => b.click());
  await settle(page);
  assert.deepStrictEqual((await stored()).blockedVideos, ["/reel/222"]);
  assert.strictEqual(await blocked(page, "reel2"), true);
  await page.close();
});

test("đổi ngôn ngữ thì lớp che và nút đổi theo ngay", async () => {
  const page = await open("www.youtube.com");
  for (const [language, show, video] of [["en", "Show anyway", "Block video"], ["vi", "Vẫn xem", "Chặn video"]]) {
    await set({ language });
    await settle(page);
    assert.strictEqual(await page.locator("#ai .aib-show").textContent(), show);
    assert.strictEqual(await page.locator("#ok .aib-video").textContent(), video);
  }
  assert.deepStrictEqual(errors, []);
  await page.close();
});

test("chặn kênh tên tiếng Việt", async () => {
  await set({ blockedAuthors: ["kênhviệt"] });
  const page = await open("www.youtube.com");
  assert.strictEqual(await blocked(page, "vn"), true);
  await page.close();
});

test("cài đặt hỏng kiểu dữ liệu không làm sập", async () => {
  await set({ blockedAuthors: "slop", customKeywords: null });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("https://www.youtube.com/");
  await page.waitForTimeout(1500);
  assert.strictEqual(await blocked(page, "ai"), true);
  assert.deepStrictEqual(errors, []);
  await page.close();
});

test("video trong bài bị che không phát được", async () => {
  const page = await open("www.youtube.com");
  const paused = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.getContext("2d").fillRect(0, 0, 10, 10);
    const v = document.createElement("video");
    v.muted = true;
    v.srcObject = canvas.captureStream(10);
    document.querySelector("#ai").append(v);
    v.play().catch(() => {});
    await new Promise((r) => setTimeout(r, 800));
    return v.paused;
  });
  assert.strictEqual(paused, true);
  await page.close();
});

test("2000 bài và trang đổi liên tục: vẫn che kịp, không treo", async () => {
  const page = await open("www.youtube.com");
  await page.evaluate(() => {
    const tick = document.body.appendChild(document.createElement("div"));
    window.timer = setInterval(() => { tick.textContent = Date.now(); }, 20);
    const html = Array.from({ length: 2000 }, (_, i) =>
      `<ytd-video-renderer class="bulk"><h3>video ${i} ${i % 2 ? "#sora2" : "thường"}</h3></ytd-video-renderer>`).join("");
    document.body.insertAdjacentHTML("beforeend", html);
  });
  await page.waitForFunction(() => document.querySelectorAll(".bulk.aib-blocked").length === 1000, null, { timeout: 5000 });
  // Luồng chính còn phản hồi nhanh trong khi trang vẫn đang đổi.
  const lag = await page.evaluate(() => new Promise((r) => { const t = performance.now(); setTimeout(() => r(performance.now() - t), 0); }));
  assert.ok(lag < 500, `trễ ${lag} ms`);
  await page.close();
});
