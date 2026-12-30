// Danh sách lọc mặc định. Giao diện các nền tảng đổi thì chỉ cần sửa file này.
globalThis.AIB_FILTERS = {
  // Nhãn AI của nền tảng: phải trùng TOÀN BỘ một đoạn chữ, để không chặn nhầm bài chỉ nhắc đến nhãn.
  labels: [
    "ai-generated",
    "ai info",
    "ai content",
    "altered or synthetic content",
    "creator labeled as ai-generated",
    "contains ai-generated media",
    "thông tin về ai",
    "nội dung do ai tạo",
    "người sáng tạo đã gắn nhãn là nội dung do ai tạo",
    "nội dung đã chỉnh sửa hoặc tổng hợp"
  ],
  keywords: ["#aigenerated", "#aivideo", "#aiart", "#aislop", "#soraai", "#sora2", "#veo3", "#midjourney", "#ai", "ai generated", "made with ai", "video ai"],
  sites: {
    youtube: {
      cards: "ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-reel-video-renderer, yt-lockup-view-model, ytm-shorts-lockup-view-model",
      authorLink: "a[href^='/@']",
      authorText: "ytd-channel-name"
    },
    tiktok: {
      // Ở trang tìm kiếm, hashtag, khám phá: video và chú thích là hai khối anh em, nên lấy khối cha.
      cards: "[data-e2e='recommend-list-item-container'], [data-e2e='user-post-item'], div:has(> [data-e2e='search_top-item']), div:has(> [data-e2e='search_video-item']), div:has(> [data-e2e='challenge-item']), div:has(> [data-e2e='explore-item']), article",
      authorLink: "a[href^='/@']",
      authorText: "[data-e2e='video-author-uniqueid'], [data-e2e='search-card-user-unique-id'], [data-e2e='explore-card-user-unique-id'], [data-e2e='challenge-item-username']"
    },
    facebook: {
      // [data-video-id]: trình phát Reels, không nằm trong bài viết nào.
      cards: "div[aria-posinset], div[role='article'], div[data-video-id]",
      authorLink: null,
      authorText: "h2 a, h3 a, h4 a",
      // Bình luận: không tính chữ trong đó khi xét bài viết.
      ignore: "div[role='article'] div[role='article']"
    }
  }
};
