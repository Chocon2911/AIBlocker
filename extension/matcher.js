// Logic so khớp thuần (không đụng DOM) để test được bằng Node và dùng lại cho app Android sau này.
(function () {
  const normalize = (s) => (s || "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
  const normalizeAuthor = (s) => normalize(s).replace(/^@/, "");

  function containsWord(text, word) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, "u").test(text);
  }

  // item: { author, strings: [từng đoạn chữ trong bài] }. Trả về lý do chặn, hoặc null.
  function match(item, filters, settings) {
    const author = normalizeAuthor(item.author);
    if (author && settings.blockedAuthors.map(normalizeAuthor).includes(author)) {
      return `Kênh trong danh sách chặn: ${author}`;
    }

    const strings = item.strings.map(normalize);
    const label = filters.labels.find((l) => strings.includes(normalize(l)));
    if (label) return `Có nhãn AI: ${label}`;

    const text = strings.join(" ");
    const keywords = [
      ...filters.keywords,
      ...settings.customKeywords,
    ];
    const keyword = keywords.map(normalize).find((k) => k && containsWord(text, k));
    return keyword ? `Có từ khóa: ${keyword}` : null;
  }

  const api = { match, normalizeAuthor };
  globalThis.AIB_MATCHER = api;
  if (typeof module !== "undefined") module.exports = api;
})();
