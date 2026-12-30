const DEFAULTS = { enabled: true, language: "auto", blockedAuthors: [], blockedVideos: [], customKeywords: [] };
const { TEXT, resolve } = globalThis.AIB_I18N;

function translate(choice) {
  const language = resolve(choice, chrome.i18n.getUILanguage());
  document.documentElement.lang = language;
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = TEXT[language][el.dataset.i18n];
}

chrome.storage.local.get(DEFAULTS).then((settings) => {
  translate(settings.language);
  for (const [key, value] of Object.entries(settings)) {
    const el = document.getElementById(key);
    const isList = Array.isArray(DEFAULTS[key]);
    const isToggle = typeof DEFAULTS[key] === "boolean";
    if (isList) el.value = Array.isArray(value) ? value.join("\n") : "";
    else if (isToggle) el.checked = value;
    else el.value = value;

    el.addEventListener("change", () => {
      const next = isList ? el.value.split("\n").map((s) => s.trim()).filter(Boolean)
        : isToggle ? el.checked : el.value;
      if (key === "language") translate(next);
      chrome.storage.local.set({ [key]: next });
    });
  }
});
