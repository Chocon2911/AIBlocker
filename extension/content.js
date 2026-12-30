(function () {
  const filters = globalThis.AIB_FILTERS;
  const { match, normalizeAuthor, videoKey } = globalThis.AIB_MATCHER;
  const siteName = Object.keys(filters.sites).find((n) => location.hostname.endsWith(`${n}.com`));
  if (!siteName) return;
  const site = filters.sites[siteName];

  const DEFAULTS = { enabled: true, language: "auto", blockedAuthors: [], blockedVideos: [], customKeywords: [] };
  let settings = DEFAULTS;
  const { TEXT, resolve } = globalThis.AIB_I18N;
  const t = (key) => TEXT[resolve(settings.language, chrome.i18n.getUILanguage())][key];
  const state = new WeakMap(); // card -> { signature, key, reason, allowed }
  const CONTENT_LINK = "a[href*='/watch?v='], a[href*='/shorts/'], a[href*='/video/'], a[href*='/posts/']";

  // Dữ liệu lưu có thể sai kiểu (bản cũ, sửa tay): ép về đúng dạng.
  async function loadSettings() {
    const stored = await chrome.storage.local.get(DEFAULTS);
    const list = (v) => (Array.isArray(v) ? v.filter((s) => typeof s === "string") : []);
    return {
      enabled: stored.enabled !== false,
      language: stored.language,
      blockedAuthors: list(stored.blockedAuthors),
      blockedVideos: list(stored.blockedVideos),
      customKeywords: list(stored.customKeywords),
    };
  }

  function readStrings(card) {
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    const strings = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const value = node.nodeValue.trim();
      const skip = [".aib-ui", "script", "style", site.ignore].filter(Boolean).join(", ");
      const skipped = node.parentElement.closest(skip);
      if (value && !(skipped && card !== skipped && card.contains(skipped))) strings.push(value);
    }
    return strings;
  }

  function readAuthor(card) {
    const link = site.authorLink && card.querySelector(site.authorLink);
    if (link) return normalizeAuthor(link.getAttribute("href").slice(1).split(/[/?]/)[0]);
    return normalizeAuthor(card.querySelector(site.authorText)?.textContent);
  }

  function button(text, className, onClick) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = `aib-ui ${className}`;
    el.textContent = text;
    el.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      onClick();
    });
    return el;
  }

  function unblock(card) {
    card.classList.remove("aib-blocked");
    card.querySelector(":scope > .aib-cover")?.remove();
  }

  function block(card, reason) {
    unblock(card);
    card.classList.add("aib-blocked");
    card.querySelectorAll("video").forEach((v) => v.pause());

    const cover = document.createElement("div");
    cover.className = "aib-ui aib-cover";
    const message = document.createElement("div");
    message.textContent = [t("covered"), t(reason.key), reason.value].filter(Boolean).join(" ");
    cover.append(message, button(t("show"), "aib-show", () => {
      state.get(card).allowed = true;
      unblock(card);
    }));
    card.append(cover);
  }

  // Xếp hàng các lần ghi, để hai lần bấm liên tiếp không ghi đè nhau.
  let writes = Promise.resolve();
  function addToList(name, value) {
    writes = writes.then(async () => {
      const list = (await loadSettings())[name];
      if (!list.includes(value)) {
        await chrome.storage.local.set({ [name]: [...list, value].slice(-2000) });
      }
    }).catch((error) => console.warn("AI Filter:", error.message));
  }

  function actions(author, key) {
    const bar = document.createElement("div");
    bar.className = "aib-ui aib-report";
    if (key) bar.append(button(t("blockVideo"), "aib-video", () => addToList("blockedVideos", key)));
    if (author) bar.append(button(t("blockChannel"), "aib-channel", () => addToList("blockedAuthors", author)));
    return bar;
  }

  // Gắn lại nút và lớp che nếu trang tự xóa mất. Không đổi gì khi đã đủ, nên không tạo vòng lặp.
  function render(card, author) {
    const { reason, allowed, key } = state.get(card);
    card.classList.add("aib-card");
    if ((author || key) && !card.querySelector(":scope > .aib-report")) card.append(actions(author, key));
    const covered = card.classList.contains("aib-blocked") && card.querySelector(":scope > .aib-cover");
    if (reason && !allowed && !covered) block(card, reason);
  }

  function evaluate(card) {
    const author = readAuthor(card);
    const strings = readStrings(card);
    // Reels Facebook không có liên kết tới chính nó, nhưng có mã video.
    const href = card.dataset.videoId ? `/reel/${card.dataset.videoId}` : card.querySelector(CONTENT_LINK)?.getAttribute("href");
    const key = videoKey(href, author, strings);
    // YouTube tái sử dụng phần tử, nên đánh giá lại khi nội dung bên trong đổi.
    const signature = JSON.stringify([author, key, strings]);
    const previous = state.get(card);
    if (previous?.signature !== signature) {
      // "Vẫn xem" giữ theo video, không theo giờ đăng hay lượt xem.
      const allowed = previous?.key === key && previous.allowed;
      const reason = settings.enabled ? match({ author, key, strings }, filters, settings) : null;
      state.set(card, { signature, key, reason, allowed });
      unblock(card);
      card.querySelector(":scope > .aib-report")?.remove();
    }
    if (settings.enabled) render(card, author);
  }

  function scan() {
    document.querySelectorAll(site.cards).forEach((card) => {
      // Chỉ xử lý khối ngoài cùng (bỏ qua bình luận và khối lồng nhau).
      if (card.parentElement.closest(site.cards)) return;
      try {
        evaluate(card);
      } catch (error) {
        console.warn("AI Filter:", error.message); // một bài lỗi không được làm dừng các bài khác
      }
    });
  }

  function rescanAll() {
    document.querySelectorAll(".aib-card").forEach((card) => {
      const previous = state.get(card);
      if (previous) previous.signature = null;
    });
    scan();
  }

  let pending = false;
  new MutationObserver(() => {
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; scan(); }, 250);
  }).observe(document.body, { childList: true, subtree: true, characterData: true });

  // Video tự phát lại khi cuộn, nên phải chặn cả sự kiện play.
  document.addEventListener("play", (event) => {
    if (event.target.closest?.(".aib-blocked")) event.target.pause();
  }, true);

  chrome.storage.onChanged.addListener(async () => {
    settings = await loadSettings();
    rescanAll();
  });

  loadSettings().then((stored) => {
    settings = stored;
    scan();
  });
})();
