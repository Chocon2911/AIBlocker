// Nạp bản build có AI vào Chromium với trang giả lập; dùng chung cho e2e và chạy thử dài.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { chromium } = require("playwright");

const ext = path.join(__dirname, "build");
const fixtures = path.join(__dirname, "out", "fixtures");
const list = JSON.parse(fs.readFileSync(path.join(fixtures, "list.json"), "utf8"));
const ai = list.filter((i) => i.ai).sort((a, b) => b.score - a.score);
const real = list.filter((i) => !i.ai).sort((a, b) => a.score - b.score);

const HOSTS = ["www.youtube.com", "www.facebook.com"];
const img = (name, extra = "") => `<img src="https://i.ytimg.com/fx/${name}" width="320" height="180"${extra}>`;
const ytCard = (id, name, title = "video", handle = "kenh") =>
  `<ytd-rich-item-renderer id="${id}" style="display:block;width:340px;height:250px;margin:10px">
     ${img(name)}<h3><a href="/watch?v=${id}">${title} ${id}</a></h3><a href="/@${handle}">${handle}</a></ytd-rich-item-renderer>`;

async function launch(pages = {}, options = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "aib-ai-"));
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium", headless: !options.headed, viewport: { width: 1000, height: 800 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  const external = [];
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "chrome-extension:") return route.continue();
    if (url.hostname === "i.ytimg.com") {
      const file = path.join(fixtures, path.basename(url.pathname));
      const headers = url.pathname.startsWith("/nocors/") ? { "access-control-allow-origin": "https://other.example" } : { "access-control-allow-origin": "*" };
      return fs.existsSync(file) ? route.fulfill({ path: file, headers }) : route.abort();
    }
    if (HOSTS.includes(url.hostname)) {
      return route.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#fff">${pages[url.hostname] || ""}</body>` });
    }
    external.push(url.href);
    return route.abort();
  });
  const manager = await context.newPage();
  await manager.goto("chrome://extensions");
  const id = await manager.locator("extensions-item").first().getAttribute("id");
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await manager.close();

  const errors = [];
  return {
    context, popup, external, errors, id, profile,
    set: (values) => popup.evaluate((v) => chrome.storage.local.set(v), values),
    offscreen: () => popup.evaluate(async () => (await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] })).length),
    stats: () => popup.evaluate(() => chrome.runtime.sendMessage({ target: "offscreen", type: "stats" }).catch(() => null)),
    async open(host = HOSTS[0]) {
      const page = await context.newPage();
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => m.type() === "error" && !m.text().includes("Failed to load") && !m.text().includes("CORS") && errors.push(m.text()));
      await page.goto(`https://${host}/`);
      return page;
    },
    // Bộ nhớ thực chiếm (MB) của toàn bộ trình duyệt thử nghiệm.
    memory: () => Math.round(Number(execFileSync("powershell", ["-NoProfile", "-Command",
      `(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${path.basename(profile)}*' } | Measure-Object WorkingSetSize -Sum).Sum`]).toString().trim()) / 1e6),
    async close() {
      await context.close();
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
    },
  };
}

module.exports = { launch, ytCard, img, ai, real, list };
