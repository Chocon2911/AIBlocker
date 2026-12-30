const test = require("node:test");
const assert = require("node:assert");
require("../extension/filters.js");
const { match, normalizeAuthor } = require("../extension/matcher.js");
const { videoKey } = require("../extension/matcher.js");

const filters = globalThis.AIB_FILTERS;
const run = (item, settings = {}) =>
  match({ author: "", strings: [], ...item }, filters,
    { blockedAuthors: [], customKeywords: [], ...settings });

test("#sora đứng một mình là tên người, không bị chặn", () => {
  assert.strictEqual(run({ strings: ["cosplay #sora"] }), null);
  assert.ok(run({ strings: ["clip #soraai"] }));
});

test("bài rỗng không bị chặn", () => {
  assert.strictEqual(run({}), null);
  assert.strictEqual(run({ author: undefined, strings: [""] }), null);
});

test("từ khóa rỗng hoặc toàn khoảng trắng không chặn mọi thứ", () => {
  assert.strictEqual(run({ strings: ["bình thường"] }, { customKeywords: ["", "   "] }), null);
});

test("ký tự đặc biệt của regex trong từ khóa không gây lỗi", () => {
  for (const k of ["(", "[a-z", "c++", ".*", "\\", "?"]) {
    assert.doesNotThrow(() => run({ strings: ["abc"] }, { customKeywords: [k] }), k);
  }
  assert.strictEqual(run({ strings: ["abc"] }, { customKeywords: [".*"] }), null);
});

test("chữ tiếng Việt tổ hợp (NFD) vẫn khớp", () => {
  assert.ok(run({ strings: ["Thông tin về AI".normalize("NFD")] }));
});

test("tên kênh tiếng Việt bị mã hóa trong đường dẫn vẫn khớp", () => {
  assert.ok(run({ author: encodeURIComponent("kênhAI") }, { blockedAuthors: ["kênhai"] }));
});

test("đường dẫn mã hóa hỏng không làm sập", () => {
  assert.doesNotThrow(() => normalizeAuthor("%E0%A4%A"));
});

test("chuỗi cực dài vẫn chạy nhanh", () => {
  const start = Date.now();
  run({ strings: ["#a".repeat(200000), "ai ".repeat(100000)] }, { customKeywords: ["aaaa"] });
  assert.ok(Date.now() - start < 1000);
});

test("khóa video bỏ tham số theo dõi và khớp danh sách chặn", () => {
  assert.strictEqual(videoKey("/watch?v=abc&pp=xyz", "a", []), "/watch?v=abc");
  assert.strictEqual(videoKey("https://www.facebook.com/u/posts/123?__cft__=1", "a", []), "/u/posts/123");
  assert.strictEqual(videoKey(null, "a", ["ngắn"]), "");
  assert.ok(run({ key: "/shorts/x" }, { blockedVideos: ["/shorts/x"] }));
});
