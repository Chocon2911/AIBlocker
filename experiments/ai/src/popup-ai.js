const AI_WORDS = {
  vi: { toggle: "Phát hiện bằng AI (thử nghiệm)", note: "Chỉ kiểm video đang phát. Dự đoán trên máy bạn, có thể sai hoặc bỏ sót. Tốn thêm khoảng 1 GB RAM.", off: "", idle: "Đang nghỉ (chưa nạp model)", ready: "Đang chạy: đã kiểm {done} ảnh, {ms} ms/ảnh" },
  en: { toggle: "AI detection (experimental)", note: "Checks playing videos only. Guesses on your device; can be wrong or miss things. Uses about 1 GB more RAM.", off: "", idle: "Idle (model not loaded)", ready: "Running: {done} images checked, {ms} ms each" },
};
(async () => {
  const box = document.getElementById("aiEnabled");
  const language = async () => globalThis.AIB_I18N.resolve((await chrome.storage.local.get({ language: "auto" })).language, chrome.i18n.getUILanguage());
  async function refresh() {
    const words = AI_WORDS[await language()];
    document.getElementById("ai-toggle").textContent = words.toggle;
    document.getElementById("ai-note").textContent = words.note;
    const running = (await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] })).length > 0;
    const stats = running ? await chrome.runtime.sendMessage({ target: "offscreen", type: "stats" }).catch(() => null) : null;
    document.getElementById("ai-status").textContent = !box.checked ? words.off
      : stats ? words.ready.replace("{done}", stats.done).replace("{ms}", stats.lastMs) : words.idle;
  }
  box.checked = (await chrome.storage.local.get({ aiEnabled: false })).aiEnabled;
  box.addEventListener("change", async () => { await chrome.storage.local.set({ aiEnabled: box.checked }); refresh(); });
  chrome.storage.onChanged.addListener(refresh);
  setInterval(refresh, 1000);
  refresh();
})();
