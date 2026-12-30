// Logic so khớp thuần (không đụng DOM) để test được bằng Node và dùng lại cho app Android sau này.
(function () {
  const normalize = (s) => (s || "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
  // Đường dẫn kênh tiếng Việt bị mã hóa %xx; chuỗi mã hóa hỏng thì giữ nguyên.
  const decode = (s) => {
    try { return decodeURIComponent(s); } catch { return s; }
  };
  const normalizeAuthor = (s) => normalize(decode(s || "")).replace(/^@/, "");

  function containsWord(text, word) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, "u").test(text);
  }

  // item: { author, strings: [từng đoạn chữ trong bài] }. Trả về lý do chặn, hoặc null.
  function match(item, filters, settings) {
    const author = normalizeAuthor(item.author);
    if (author && settings.blockedAuthors.map(normalizeAuthor).includes(author)) {
      return { key: "reasonAuthor", value: author };
    }

    if (item.key && (settings.blockedVideos || []).includes(item.key)) return { key: "reasonVideo" };

    const strings = item.strings.map(normalize);
    const label = filters.labels.find((l) => strings.includes(normalize(l)));
    if (label) return { key: "reasonLabel", value: label };

    const text = strings.join(" ");
    const keywords = [
      ...filters.keywords,
      ...settings.customKeywords,
    ];
    const keyword = keywords.map(normalize).find((k) => k && containsWord(text, k));
    return keyword ? { key: "reasonKeyword", value: keyword } : null;
  }

  // Khóa nhận ra một video/bài: đường dẫn đã bỏ tham số theo dõi; không có thì dùng người đăng + đoạn chữ dài nhất.
  function videoKey(href, author, strings) {
    if (href) {
      const url = new URL(href, "https://x.invalid");
      const v = url.searchParams.get("v");
      return v ? `/watch?v=${v}` : url.pathname.replace(/\/$/, "");
    }
    const longest = strings.reduce((a, b) => (b.length > a.length ? b : a), "");
    return longest.length < 12 ? "" : normalize(`${author}|${longest}`).slice(0, 200);
  }

  const api = { match, normalizeAuthor, videoKey };
  globalThis.AIB_MATCHER = api;
  if (typeof module !== "undefined") module.exports = api;
})();
