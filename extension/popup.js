const DEFAULTS = { enabled: true, blockedAuthors: [], customKeywords: [] };

chrome.storage.local.get(DEFAULTS).then((settings) => {
  for (const [key, value] of Object.entries(settings)) {
    const el = document.getElementById(key);
    const isList = Array.isArray(value);
    if (isList) el.value = value.join("\n");
    else el.checked = value;

    el.addEventListener("change", () => {
      const next = isList ? el.value.split("\n").map((s) => s.trim()).filter(Boolean) : el.checked;
      chrome.storage.local.set({ [key]: next });
    });
  }
});
