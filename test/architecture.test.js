const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const dir = path.join(__dirname, "..", "extension");
const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
const manifest = JSON.parse(read("manifest.json"));
const scripts = fs.readdirSync(dir).filter((f) => f.endsWith(".js"));

test("manifest chỉ xin quyền storage và chỉ chạy trên 3 trang", () => {
  assert.deepStrictEqual(manifest.permissions, ["storage"]);
  assert.strictEqual(manifest.host_permissions, undefined);
  assert.deepStrictEqual(manifest.content_scripts.flatMap((c) => c.matches).sort(),
    ["*://*.facebook.com/*", "*://*.tiktok.com/*", "*://*.youtube.com/*"]);
});

test("mọi file được tham chiếu đều tồn tại", () => {
  const files = [manifest.action.default_popup, ...Object.values(manifest.icons),
    ...manifest.content_scripts.flatMap((c) => [...c.js, ...c.css]),
    ...[...read("popup.html").matchAll(/src="([^"]+)"/g)].map((m) => m[1])];
  for (const f of files) assert.ok(fs.existsSync(path.join(dir, f)), f);
});

test("thứ tự nạp: filters, matcher rồi mới đến content", () => {
  assert.deepStrictEqual(manifest.content_scripts[0].js, ["filters.js", "i18n.js", "matcher.js", "content.js"]);
});

test("matcher là logic thuần, không đụng DOM hay API trình duyệt", () => {
  assert.doesNotMatch(read("matcher.js"), /\b(document|window|chrome|location)\b/);
});

test("không gửi dữ liệu ra ngoài, không chạy mã động", () => {
  for (const f of scripts) {
    assert.doesNotMatch(read(f), /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|eval)\b|new Function|innerHTML/, f);
  }
});

test("content và popup dùng cùng cài đặt mặc định, popup có đủ ô", () => {
  const defaults = (f) => read(f).match(/const DEFAULTS = (\{.*\});/)[1];
  assert.strictEqual(defaults("content.js"), defaults("popup.js"));
  for (const key of defaults("popup.js").matchAll(/(\w+):/g)) {
    assert.ok(read("popup.html").includes(`id="${key[1]}"`), key[1]);
  }
});

test("danh sách lọc viết thường, không trùng, đủ cấu hình từng trang", () => {
  require("../extension/filters.js");
  const { labels, keywords, sites } = globalThis.AIB_FILTERS;
  for (const list of [labels, keywords]) {
    assert.strictEqual(new Set(list).size, list.length);
    for (const item of list) assert.strictEqual(item, item.toLowerCase().trim());
  }
  for (const [name, site] of Object.entries(sites)) {
    assert.ok(site.cards && site.authorText, name);
  }
});

test("hai ngôn ngữ đủ chữ như nhau, manifest và popup không thiếu khóa", () => {
  const { TEXT, resolve } = require("../extension/i18n.js");
  assert.deepStrictEqual(Object.keys(TEXT.vi).sort(), Object.keys(TEXT.en).sort());
  for (const [, key] of read("popup.html").matchAll(/data-i18n="(\w+)"/g)) assert.ok(TEXT.en[key], key);
  const used = [...read("content.js").matchAll(/\bt\("(\w+)"\)/g), ...read("matcher.js").matchAll(/key: "(\w+)"/g)];
  for (const [, key] of used) assert.ok(TEXT.en[key], key);
  for (const locale of ["vi", "en"]) {
    const messages = JSON.parse(read(`_locales/${locale}/messages.json`));
    for (const [, key] of JSON.stringify(manifest).matchAll(/__MSG_(\w+)__/g)) assert.ok(messages[key]?.message, key);
    assert.ok(messages.extDescription.message.length <= 132);
  }
  assert.strictEqual(resolve("auto", "vi-VN"), "vi");
  assert.strictEqual(resolve("auto", "fr"), "en");
  assert.strictEqual(resolve("vi", "en-US"), "vi");
});
