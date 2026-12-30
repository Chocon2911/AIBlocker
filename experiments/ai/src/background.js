// Chuyển ảnh từ trang sang tài liệu nền (offscreen) chạy model, và đóng nó khi rảnh để trả lại RAM.
let creating = null;

async function hasOffscreen() {
  return (await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] })).length > 0;
}

async function ensureOffscreen() {
  if (creating) return creating;
  if (await hasOffscreen()) return creating;
  creating ||= chrome.offscreen.createDocument({
    url: "offscreen.html", reasons: ["WORKERS"], justification: "Run the on-device image classifier",
  }).finally(() => { creating = null; });
  await creating;
}

async function closeOffscreen() {
  if (await hasOffscreen()) await chrome.offscreen.closeDocument().catch(() => {});
}

async function score({ image, idleMs, threads }) {
  for (let attempt = 0; ; attempt++) {
    try {
      await ensureOffscreen();
      const reply = await chrome.runtime.sendMessage({ target: "offscreen", type: "score", image, idleMs, threads });
      if (reply) return reply;
      throw new Error("no reply");
    } catch (error) {
      if (attempt >= 1) return { error: error.message }; // tài liệu nền vừa bị đóng: thử lại một lần
    }
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.target) return false;
  if (message.type === "aib-score") {
    score(message).then(sendResponse);
    return true;
  }
  if (message.type === "aib-idle") closeOffscreen();
  return false;
});

chrome.storage.onChanged.addListener((changes) => {
  if (changes.aiEnabled && !changes.aiEnabled.newValue) closeOffscreen();
});
