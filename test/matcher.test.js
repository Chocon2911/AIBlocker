const test = require("node:test");
const assert = require("node:assert");
require("../extension/filters.js");
const { match } = require("../extension/matcher.js");

const filters = globalThis.AIB_FILTERS;
const run = (item, settings = {}) =>
  match({ author: "", strings: [], ...item }, filters,
    { blockedAuthors: [], customKeywords: [], ...settings });

test("chặn theo nhãn AI trùng cả đoạn chữ", () => {
  assert.ok(run({ strings: ["Tiêu đề", "Altered or synthetic content"] }));
  assert.ok(run({ strings: ["Thông tin về AI"] }));
});

test("không chặn bài chỉ nhắc đến nhãn", () => {
  assert.strictEqual(run({ strings: ["How to read the AI info label"] }), null);
});

test("hashtag phải đúng cả từ", () => {
  assert.ok(run({ strings: ["cute cat #Sora2"] }));
  assert.strictEqual(run({ strings: ["#sora2blue hair"] }), null);
});

test("chặn #ai và video AI, không dính #air", () => {
  assert.ok(run({ strings: ["#ai news"] }));
  assert.ok(run({ strings: ["Tổng hợp video AI"] }));
  assert.strictEqual(run({ strings: ["#air jordan"] }), null);
});

test("chặn kênh, không phân biệt hoa thường và @", () => {
  assert.ok(run({ author: "SlopChannel" }, { blockedAuthors: ["@slopchannel"] }));
});

test("từ khóa tiếng Việt tự thêm", () => {
  assert.ok(run({ strings: ["Phim hoạt hình Tạo Bằng AI"] }, { customKeywords: ["tạo bằng ai"] }));
});
