// Tạo ảnh trang store: bảng tin minh họa tự vẽ, extension thật che lên, rồi ghép tiêu đề.
// Chạy: node scripts/make-store-images.js
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
const ext = path.join(root, "extension");
const out = path.join(root, "doc", "store");
const font = "'Segoe UI', system-ui, sans-serif";
const logo = `data:image/png;base64,${fs.readFileSync(path.join(ext, "icons", "icon128.png")).toString("base64")}`;

// Cảnh vẽ bằng SVG, không dùng ảnh của ai.
const art = (sky, ground, sun) => `<svg viewBox="0 0 300 170" width="100%" height="170" preserveAspectRatio="xMidYMid slice">
  <rect width="300" height="170" fill="${sky}"/><circle cx="228" cy="48" r="24" fill="${sun}"/>
  <path d="M0 125 70 70l55 50 50-38 125 70v18H0z" fill="${ground}"/></svg>`;
const POSTS = [
  ["Chợ nổi buổi sớm", "minhanh", art("#fde68a", "#15803d", "#f97316")],
  ["Mèo phi hành gia #aivideo", "vutru", art("#312e81", "#6d28d9", "#e9d5ff")],
  ["Công thức phở gà tại nhà", "bepnha", art("#bae6fd", "#b45309", "#fef08a")],
  ["Cá mập bay giữa phố #veo3", "lalung", art("#0e7490", "#164e63", "#a5f3fc")],
  ["Sửa xe đạp trong 5 phút", "thoxe", art("#e0f2fe", "#475569", "#fbbf24")],
  ["Thành phố trên mây #ai", "mongmo", art("#fbcfe8", "#9d174d", "#fff1f2")],
];
const feed = `<style>
  body { margin:0; padding:20px; background:#fff; font:15px ${font}; color:#111; }
  main { display:grid; grid-template-columns:repeat(3,300px); gap:20px; }
  ytd-video-renderer { display:block; height:246px; border-radius:12px; overflow:hidden; background:#f1f5f9; }
  h3 { margin:10px 12px 2px; font-size:15px; } a { margin:0 12px; color:#64748b; text-decoration:none; font-size:13px; }
  svg { display:block; }
</style><main>${POSTS.map(([title, author, svg], i) =>
  `<ytd-video-renderer id="p${i}">${svg}<h3>${title}</h3><a href="/@${author}">${author}</a></ytd-video-renderer>`).join("")}</main>`;

const frame = (title, subtitle, body) => `<body style="margin:0;width:1280px;height:800px;overflow:hidden;color:#fff;font-family:${font};
  background:radial-gradient(1000px 600px at 80% -10%,#2563eb 0,#0b1020 65%)">
  <div style="padding:44px 64px 0">
    <div style="display:flex;align-items:center;gap:12px;font-size:22px;font-weight:600"><img src="${logo}" width="40">AI Filter</div>
    <h1 style="margin:18px 0 6px;font-size:50px;line-height:1.15">${title}</h1>
    <p style="margin:0;font-size:23px;color:#cbd5e1">${subtitle}</p>
  </div>${body}</body>`;
const picture = (data, style) => `<img src="data:image/png;base64,${data}" style="border-radius:16px;box-shadow:0 30px 70px #0009;${style}">`;

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "aib-shot-"));
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium", viewport: { width: 980, height: 552 }, deviceScaleFactor: 1,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  await context.route("https://www.youtube.com/**", (route) =>
    route.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><meta charset="utf-8">${feed}` }));
  const manager = await context.newPage();
  await manager.goto("chrome://extensions");
  const id = await manager.locator("extensions-item").first().getAttribute("id");
  const page = await context.newPage();
  const shot = async () => (await page.screenshot()).toString("base64");
  const popupUrl = `chrome-extension://${id}/popup.html`;
  const set = async (values) => {
    await page.goto(popupUrl);
    await page.evaluate((v) => chrome.storage.local.set(v), values);
  };
  const openFeed = async () => {
    await page.setViewportSize({ width: 980, height: 552 });
    await page.goto("https://www.youtube.com/");
    await page.waitForTimeout(900);
  };

  await set({ enabled: false });
  await openFeed();
  const before = await shot();
  await set({ enabled: true, language: "vi" });
  await openFeed();
  const after = await shot();
  await page.hover("#p2");
  await page.waitForTimeout(300);
  const hover = await shot();

  await set({ blockedAuthors: ["kenh-video-ai", "slop-studio"], customKeywords: ["tạo bằng ai"] });
  await page.setViewportSize({ width: 304, height: 300 });
  await page.reload();
  await page.waitForTimeout(400);
  const popup = await shot();

  const save = async (file, html, width = 1280, height = 800) => {
    await page.setViewportSize({ width, height });
    await page.goto("about:blank");
    await page.setContent(html);
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(out, file) });
  };
  const wide = (data) => `<div style="text-align:center;margin-top:30px">${picture(data, "width:900px")}</div>`;
  const tag = (text, color) => `<span style="display:inline-block;margin-bottom:12px;padding:6px 18px;border-radius:99px;background:${color};font-weight:700">${text}</span>`;

  await save("screenshot-1.png", frame("Chặn nội dung AI. Giữ lại người thật.", "Làm sạch bảng tin YouTube, TikTok và Facebook",
    `<div style="display:flex;justify-content:center;gap:32px;margin-top:52px;text-align:center">
      <div>${tag("Trước", "#475569")}<br>${picture(before, "width:560px")}</div>
      <div>${tag("Sau", "#16a34a")}<br>${picture(after, "width:560px")}</div></div>`));
  await save("screenshot-2.png", frame("Tự động che khi bạn lướt", "Nhận diện qua nhãn AI, hashtag và từ khóa. Muốn xem thì mở lại.", wide(after)));
  await save("screenshot-3.png", frame("Chặn cả kênh chỉ với một cú bấm", "Di chuột vào bài và chọn “Chặn video” hoặc “Chặn kênh”", wide(hover)));
  await save("screenshot-4.png", frame("Bạn quyết định chặn gì", "Thêm kênh và từ khóa của riêng bạn",
    `<div style="text-align:center;margin-top:40px">${picture(popup, "width:500px")}</div>`));
  const promo = (width, height, scale) => `<body style="margin:0;width:${width}px;height:${height}px;display:flex;align-items:center;justify-content:center;
    gap:${24 * scale}px;color:#fff;font-family:${font};background:radial-gradient(${width}px ${height}px at 80% 0,#2563eb 0,#0b1020 75%)">
    <img src="${logo}" width="${104 * scale}"><div><div style="font-size:${44 * scale}px;font-weight:700">AI Filter</div>
    <div style="font-size:${19 * scale}px;color:#cbd5e1">Chặn AI, làm sạch bảng tin</div></div></body>`;
  await save("promo-440x280.png", promo(440, 280, 1), 440, 280);
  await save("marquee-1400x560.png", promo(1400, 560, 2.4), 1400, 560);

  await context.close();
  fs.rmSync(profile, { recursive: true, force: true });
})();
