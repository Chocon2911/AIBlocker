// Gắn nhãn "Có thể là AI" cho bài đang hiển thị. Không tự che: model còn bỏ sót và có thể nhầm.
(function () {
  const filters = globalThis.AIB_FILTERS;
  const siteName = Object.keys(filters.sites).find((n) => location.hostname.endsWith(`${n}.com`));
  if (!siteName) return;
  const site = filters.sites[siteName];
  const { TEXT, resolve } = globalThis.AIB_I18N;
  const DEFAULTS = { enabled: true, language: "auto", aiEnabled: false, aiDismissed: [], aiThreshold: 0.5, aiIdleMs: 60000, aiDwellMs: 300, aiThreads: 0, aiImages: false };
  const WORDS = {
    vi: { maybe: "Có thể là AI", block: "Chặn video", wrong: "Không phải AI" },
    en: { maybe: "Possibly AI", block: "Block video", wrong: "Not AI" },
  };
  let settings = DEFAULTS;
  let generation = 0; // đổi cài đặt thì kết quả đang chờ bị bỏ
  const cache = new Map(); // mã ảnh -> điểm
  const cards = new Map(); // card -> { visible, timer, mediaId, pending }
  const counters = { flagged: 0, checked: 0, skipped: 0 };
  const active = () => settings.enabled && settings.aiEnabled;
  const words = () => WORDS[resolve(settings.language, chrome.i18n.getUILanguage())] || TEXT && WORDS.en;

  function media(card) {
    const video = [...card.querySelectorAll("video")].find((v) => v.videoWidth >= 100 && v.readyState >= 2);
    if (video) return { element: video, id: `video:${video.currentSrc || ""}:${card.querySelector("a[href]")?.getAttribute("href") || card.dataset.videoId || ""}` };
    // Ảnh tĩnh tắt mặc định: trên thumbnail (chữ ghép, chỉnh màu) model nhầm 22% video thật, khung hình video thì không.
    if (!settings.aiImages) return null;
    let best = null;
    for (const img of card.querySelectorAll("img")) {
      const area = img.clientWidth * img.clientHeight;
      if (img.clientWidth >= 100 && img.clientHeight >= 100 && (!best || area > best.area)) best = { img, area };
    }
    const src = best && (best.img.currentSrc || best.img.src);
    return src ? { element: best.img, id: `img:${src}`, src } : null;
  }

  async function capture(found) {
    let source = found.element;
    if (found.src) {
      source = new Image();
      source.crossOrigin = "anonymous";
      source.src = found.src;
      await source.decode();
    }
    // Gửi ảnh gần cỡ gốc, không mất mát: việc thu về cỡ model do offscreen làm theo đúng cách model được huấn luyện.
    const width = source.naturalWidth || source.videoWidth, height = source.naturalHeight || source.videoHeight;
    const scale = Math.min(1, 768 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png"); // ảnh khác nguồn không cho đọc thì ném lỗi ở đây
  }

  // Khoá để nhớ "Không phải AI": theo video/bài nếu có, vì địa chỉ ảnh của CDN đổi mỗi lần tải.
  function stableKey(card, id) {
    if (card.dataset.videoId) return `/reel/${card.dataset.videoId}`;
    const href = card.querySelector("a[href*='/watch?v='], a[href*='/shorts/'], a[href*='/video/'], a[href*='/posts/']")?.getAttribute("href");
    if (href) return globalThis.AIB_MATCHER.videoKey(href, "", []);
    return id.split("?")[0];
  }

  const removeBadge = (card) => card.querySelector(":scope > .aib-ai")?.remove();

  function badge(card, key, score) {
    removeBadge(card);
    const box = document.createElement("div");
    box.className = "aib-ui aib-ai";
    box.dataset.score = score.toFixed(3);
    const label = document.createElement("span");
    label.textContent = words().maybe;
    const button = (text, className, onClick) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = className;
      el.textContent = text;
      el.addEventListener("click", (event) => { event.preventDefault(); event.stopPropagation(); onClick(); });
      return el;
    };
    box.append(label);
    const report = card.querySelector(":scope > .aib-report .aib-video");
    if (report) box.append(button(words().block, "aib-ai-block", () => { removeBadge(card); report.click(); }));
    box.append(button(words().wrong, "aib-ai-wrong", async () => {
      removeBadge(card);
      const { aiDismissed } = await chrome.storage.local.get({ aiDismissed: [] });
      await chrome.storage.local.set({ aiDismissed: [...aiDismissed.filter((v) => v !== key), key].slice(-500) });
    }));
    card.classList.add("aib-card");
    card.append(box);
  }

  function show(card, id, score) {
    if (score >= settings.aiThreshold && !settings.aiDismissed.includes(stableKey(card, id)) && !card.classList.contains("aib-blocked")) badge(card, stableKey(card, id), score);
    else removeBadge(card);
  }

  async function check(card) {
    const state = cards.get(card);
    if (!state || !state.visible || state.pending || !active() || document.hidden || card.classList.contains("aib-blocked")) return;
    const found = media(card);
    if (!found) return;
    if (state.mediaId !== found.id) removeBadge(card); // phần tử được tái sử dụng cho nội dung khác
    state.mediaId = found.id;
    if (cache.has(found.id)) {
      if (!card.querySelector(":scope > .aib-ai")) show(card, found.id, cache.get(found.id));
      return;
    }
    state.pending = true;
    const started = generation;
    let image;
    try {
      image = await capture(found);
      const reply = await chrome.runtime.sendMessage({ type: "aib-score", image, idleMs: settings.aiIdleMs, threads: settings.aiThreads });
      if (started !== generation || !active()) return;
      if (reply.dropped) return void setTimeout(() => check(card), 1000);
      if (reply.error) throw new Error(reply.error);
      cache.set(found.id, reply.score);
      if (cache.size > 500) cache.delete(cache.keys().next().value);
      counters.checked++;
      if (media(card)?.id !== found.id) return void setTimeout(() => check(card), 0);
      if (reply.score >= settings.aiThreshold) counters.flagged++;
      show(card, found.id, reply.score);
    } catch (error) {
      counters.skipped++;
      // Không đọc được ảnh thì thôi; lỗi của model (đang khởi động, hết bộ nhớ) thì thử lại, tối đa 2 lần.
      state.failures = (state.failures || 0) + 1;
      if (!image || state.failures > 2) cache.set(found.id, 0);
      else setTimeout(() => check(card), 2000);
      console.debug("AI Filter:", error.message);
    } finally {
      state.pending = false;
      document.documentElement.dataset.aibAi = JSON.stringify(counters);
    }
  }

  const visibility = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const state = cards.get(entry.target);
      if (!state) continue;
      state.visible = entry.intersectionRatio >= 0.5;
      clearTimeout(state.timer);
      if (state.visible) state.timer = setTimeout(() => check(entry.target), settings.aiDwellMs);
    }
  }, { threshold: [0, 0.5] });

  function scan() {
    for (const card of cards.keys()) {
      if (!card.isConnected) { visibility.unobserve(card); clearTimeout(cards.get(card).timer); cards.delete(card); }
    }
    if (!active()) return;
    document.querySelectorAll(site.cards).forEach((card) => {
      if (card.parentElement.closest(site.cards)) return;
      if (!cards.has(card)) { cards.set(card, { visible: false }); visibility.observe(card); }
      else if (card.classList.contains("aib-blocked")) removeBadge(card);
      else if (cards.get(card).visible) check(card);
    });
  }

  let waiting = false;
  const later = () => {
    if (waiting) return;
    waiting = true;
    setTimeout(() => { waiting = false; scan(); }, 500);
  };
  const mine = (node) => node.nodeType === 1 && node.classList.contains("aib-ui");
  new MutationObserver((list) => {
    if (list.some((m) => m.type === "attributes" || ![...m.addedNodes, ...m.removedNodes].every(mine))) later();
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
  document.addEventListener("loadeddata", later, true);
  document.addEventListener("load", later, true);
  document.addEventListener("visibilitychange", later);

  function reset() {
    generation++;
    for (const [card, state] of cards) { clearTimeout(state.timer); removeBadge(card); visibility.unobserve(card); }
    cards.clear();
    scan();
  }

  chrome.storage.onChanged.addListener(async (changes) => {
    settings = await chrome.storage.local.get(DEFAULTS);
    if (["enabled", "aiEnabled", "language", "aiThreshold", "aiImages"].some((k) => k in changes)) reset();
    else later();
  });
  chrome.storage.local.get(DEFAULTS).then((stored) => { settings = stored; scan(); });
})();
