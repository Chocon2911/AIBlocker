// Chữ trên giao diện. Không dùng chrome.i18n cho phần này vì người dùng được đổi ngôn ngữ trong popup.
(function () {
  const TEXT = {
    vi: {
      covered: "AI Filter đã che.",
      reasonVideo: "Video bạn đã chặn",
      reasonAuthor: "Kênh trong danh sách chặn:",
      reasonLabel: "Có nhãn AI:",
      reasonKeyword: "Có từ khóa:",
      show: "Vẫn xem",
      blockVideo: "Chặn video",
      blockChannel: "Chặn kênh",
      enabled: "Bật AI Filter",
      language: "Ngôn ngữ",
      auto: "Theo trình duyệt",
      channels: "Kênh bị chặn (mỗi dòng một kênh)",
      videos: "Video đã chặn (xóa dòng để bỏ chặn)",
      keywords: "Từ khóa của bạn (mỗi dòng một từ)",
    },
    en: {
      covered: "Hidden by AI Filter.",
      reasonVideo: "You blocked this video",
      reasonAuthor: "Blocked channel:",
      reasonLabel: "AI label:",
      reasonKeyword: "Keyword:",
      show: "Show anyway",
      blockVideo: "Block video",
      blockChannel: "Block channel",
      enabled: "Enable AI Filter",
      language: "Language",
      auto: "Browser default",
      channels: "Blocked channels (one per line)",
      videos: "Blocked videos (delete a line to unblock)",
      keywords: "Your keywords (one per line)",
    },
  };

  const resolve = (choice, browserLanguage) =>
    TEXT[choice] ? choice : String(browserLanguage || "").toLowerCase().startsWith("vi") ? "vi" : "en";

  const api = { TEXT, resolve };
  globalThis.AIB_I18N = api;
  if (typeof module !== "undefined") module.exports = api;
})();
