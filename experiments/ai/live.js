// Chạy trên trang thật, không đăng nhập: model có đọc được ảnh không, gắn bao nhiêu nhãn, trông ra sao.
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { chromium } = require("playwright");
const ext = path.join(__dirname, "build"), out = path.join(__dirname, "out");
const PAGES = {
  ytShorts: "https://www.youtube.com/shorts",
  tiktokFeed: "https://www.tiktok.com/foryou",
};
(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "aib-live-"));
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium", headless: false, locale: "vi-VN", viewport: { width: 1200, height: 850 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  const worker = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker"));
  await worker.evaluate(() => chrome.storage.local.set({ aiEnabled: true, language: "vi" }));
  for (const [name, url] of Object.entries(PAGES)) {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => e.stack?.includes("chrome-extension") && errors.push(e.message));
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.waitForTimeout(8000);
      for (let i = 0; i < 8; i++) { await page.waitForTimeout(5000); await page.keyboard.press("ArrowDown"); }
      await page.waitForTimeout(5000);
      const result = await page.evaluate(() => ({
        counters: JSON.parse(document.documentElement.dataset.aibAi || "{}"),
        cards: document.querySelectorAll(".aib-card").length,
        covered: document.querySelectorAll(".aib-blocked").length,
        badges: document.querySelectorAll(".aib-ai").length,
        videos: [...document.querySelectorAll("video")].filter((v) => v.videoWidth).length,
      }));
      console.log(name, JSON.stringify({ ...result, errors }));
      await page.waitForTimeout(1000);
      await page.screenshot({ path: path.join(out, `live-${name}.png`) });
    } catch (e) { console.log(name, "ERROR", e.message.split("\n")[0]); }
    await page.close();
  }
  await context.close();
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
})();
