// Vẽ icon từ SVG. Chạy: node scripts/make-icons.js
const { chromium } = require("playwright");
const path = require("node:path");
const root = path.join(__dirname, "..");
const shield = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="100%" height="100%">
  <path d="M64 6 114 24v36c0 32-21 52-50 62C35 112 14 92 14 60V24z" fill="#2563eb"/>
  <text x="64" y="79" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="46" fill="#fff">AI</text>
  <path d="M30 98 98 30" stroke="#f43f5e" stroke-width="11" stroke-linecap="round"/>
</svg>`;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const shot = async (width, height, html, file) => {
    await page.setViewportSize({ width, height });
    await page.setContent(`<body style="margin:0;width:${width}px;height:${height}px;overflow:hidden">${html}</body>`);
    await page.screenshot({ path: path.join(root, file), omitBackground: true });
  };
  for (const size of [16, 48, 128]) await shot(size, size, shield, `extension/icons/icon${size}.png`);
  await browser.close();
})();
