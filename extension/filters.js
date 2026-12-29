// Danh sách lọc mặc định. Giao diện các nền tảng đổi thì chỉ cần sửa file này.
globalThis.AIB_FILTERS = {
  // Nhãn AI của nền tảng: phải trùng TOÀN BỘ một đoạn chữ, để không chặn nhầm bài chỉ nhắc đến nhãn.
  labels: [
    "ai-generated",
    "ai info",
    "altered or synthetic content",
    "creator labeled as ai-generated",
    "contains ai-generated media",
    "thông tin về ai",
    "nội dung do ai tạo",
    "người sáng tạo đã gắn nhãn là nội dung do ai tạo",
    "nội dung đã chỉnh sửa hoặc tổng hợp"
  ],
  keywords: ["#aigenerated", "#aivideo", "#aiart", "#aislop", "#sora", "#sora2", "#veo3", "#midjourney", "#ai", "ai generated", "made with ai", "video ai"],
  sites: {
    youtube: {
      cards: "ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-reel-video-renderer, yt-lockup-view-model, ytm-shorts-lockup-view-model",
      authorLink: "a[href^='/@']",
      authorText: "ytd-channel-name"
    },
    tiktok: {
      cards: "[data-e2e='recommend-list-item-container'], [data-e2e='user-post-item'], [data-e2e='search_top-item'], article",
      authorLink: "a[href^='/@']",
      authorText: "[data-e2e='video-author-uniqueid']"
    },
    facebook: {
      cards: "div[aria-posinset], div[role='article']",
      authorLink: null,
      authorText: "h2 a, h3 a, h4 a"
    }
  }
};
