(function () {
  const filters = globalThis.AIB_FILTERS;
  const { match, normalizeAuthor } = globalThis.AIB_MATCHER;
  const siteName = Object.keys(filters.sites).find((n) => location.hostname.endsWith(`${n}.com`));
  if (!siteName) return;
  const site = filters.sites[siteName];

  const DEFAULTS = { enabled: true, blockedAuthors: [], customKeywords: [] };
  let settings = DEFAULTS;
  const state = new WeakMap(); // card -> { signature, allowed }

  function readStrings(card) {
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    const strings = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const value = node.nodeValue.trim();
      if (value && !node.parentElement.closest(".aib-ui, script, style")) strings.push(value);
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
    message.textContent = `AIBlocker đã che. ${reason}`;
    cover.append(message, button("Vẫn xem", "aib-show", () => {
      state.get(card).allowed = true;
      unblock(card);
    }));
    card.append(cover);
  }

  async function reportAuthor(author) {
    const { blockedAuthors } = await chrome.storage.local.get(DEFAULTS);
    if (!blockedAuthors.includes(author)) {
      await chrome.storage.local.set({ blockedAuthors: [...blockedAuthors, author] });
    }
  }

  function evaluate(card) {
    const author = readAuthor(card);
    const strings = readStrings(card);
    // YouTube tái sử dụng phần tử, nên đánh giá lại khi nội dung bên trong đổi.
    const signature = JSON.stringify([author, strings.filter((s) => !/^[\d:.,\sKMB]+$/.test(s))]);
    if (state.get(card)?.signature === signature) return;
    state.set(card, { signature, allowed: false });

    unblock(card);
    card.querySelector(":scope > .aib-report")?.remove();
    if (!settings.enabled) return;

    card.classList.add("aib-card");
    if (author) card.append(button("Đây là AI", "aib-report", () => reportAuthor(author)));
    const reason = match({ author, strings }, filters, settings);
    if (reason) block(card, reason);
  }

  function scan() {
    document.querySelectorAll(site.cards).forEach((card) => {
      // Chỉ xử lý khối ngoài cùng (bỏ qua bình luận và khối lồng nhau).
      if (!card.parentElement.closest(site.cards)) evaluate(card);
    });
  }

  function rescanAll() {
    document.querySelectorAll(".aib-card").forEach((card) => state.delete(card));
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
    settings = await chrome.storage.local.get(DEFAULTS);
    rescanAll();
  });

  chrome.storage.local.get(DEFAULTS).then((stored) => {
    settings = stored;
    scan();
  });
})();
