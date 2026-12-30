// Model chạy ở đây. Mỗi lần một ảnh, ảnh mới nhất trước (người dùng đang nhìn nó), hàng đợi có giới hạn.
const SIZE = 256, MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
const QUEUE_LIMIT = 8;
const stats = { done: 0, dropped: 0, errors: 0, loadMs: 0, lastMs: 0 };
const queue = [];
let session = null, busy = false, idleTimer = null;

ort.env.wasm.wasmPaths = chrome.runtime.getURL("ai/");
const autoThreads = Math.max(1, Math.min(4, Math.floor(navigator.hardwareConcurrency / 2)));
ort.env.wasm.numThreads = autoThreads;

function loadSession() {
  session ||= (async () => {
    const started = performance.now();
    const created = await ort.InferenceSession.create(chrome.runtime.getURL("ai/b-int8-oe.onnx"), {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "disabled",
      externalData: [{ path: "b-int8-oe.onnx.data", data: chrome.runtime.getURL("ai/b-int8-oe.onnx.data") }],
    });
    stats.loadMs = Math.round(performance.now() - started);
    return created;
  })();
  session.catch(() => { session = null; });
  return session;
}

// Thu nhỏ bicubic có khử răng cưa, giống Pillow (model được huấn luyện với cách này, canvas cho kết quả khác).
function weights(from, to) {
  const scale = from / to, stretch = Math.max(scale, 1), support = 2 * stretch;
  const cubic = (x) => (x = Math.abs(x)) < 1 ? (1.5 * x - 2.5) * x * x + 1 : x < 2 ? ((-0.5 * x + 2.5) * x - 4) * x + 2 : 0;
  return Array.from({ length: to }, (_, i) => {
    const center = (i + 0.5) * scale;
    const start = Math.max(0, Math.floor(center - support)), end = Math.min(from, Math.ceil(center + support));
    const w = [];
    for (let j = start; j < end; j++) w.push(cubic((j + 0.5 - center) / stretch));
    const sum = w.reduce((a, b) => a + b, 0);
    return { start, w: w.map((v) => v / sum) };
  });
}

function resize(rgba, width, height) {
  const across = weights(width, SIZE), down = weights(height, SIZE);
  const half = new Uint8ClampedArray(SIZE * height * 4), out = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < SIZE; x++) for (let c = 0; c < 3; c++) {
    const { start, w } = across[x];
    let v = 0;
    for (let k = 0; k < w.length; k++) v += rgba[(y * width + start + k) * 4 + c] * w[k];
    half[(y * SIZE + x) * 4 + c] = v;
  }
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) for (let c = 0; c < 3; c++) {
    const { start, w } = down[y];
    let v = 0;
    for (let k = 0; k < w.length; k++) v += half[((start + k) * SIZE + x) * 4 + c] * w[k];
    out[(y * SIZE + x) * 4 + c] = v;
  }
  return out;
}

async function infer(image) {
  const bitmap = await createImageBitmap(await (await fetch(image)).blob());
  const { width, height } = bitmap;
  const context = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const pixels = resize(context.getImageData(0, 0, width, height).data, width, height);
  const input = new Float32Array(3 * SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    for (let c = 0; c < 3; c++) input[c * SIZE * SIZE + i] = (pixels[i * 4 + c] / 255 - MEAN[c]) / STD[c];
  }
  const model = await loadSession();
  const logits = (await model.run({ pixel_values: new ort.Tensor("float32", input, [1, 3, SIZE, SIZE]) })).logits.data;
  return 1 / (1 + Math.exp(logits[1] - logits[0]));
}

async function drain(idleMs) {
  if (busy) return;
  busy = true;
  clearTimeout(idleTimer);
  while (queue.length) {
    const job = queue.pop();
    const started = performance.now();
    try {
      const score = await infer(job.image);
      stats.done++;
      stats.lastMs = Math.round(performance.now() - started);
      job.reply({ score, ms: stats.lastMs });
    } catch (error) {
      stats.errors++;
      job.reply({ error: String(error.message || error) });
    }
  }
  busy = false;
  idleTimer = setTimeout(() => chrome.runtime.sendMessage({ type: "aib-idle" }), idleMs);
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.target !== "offscreen") return false;
  if (message.type === "stats") {
    sendResponse({ ...stats, queued: queue.length, threads: ort.env.wasm.numThreads });
    return false;
  }
  if (!session) ort.env.wasm.numThreads = message.threads || autoThreads;
  queue.push({ image: message.image, reply: sendResponse });
  if (queue.length > QUEUE_LIMIT) {
    stats.dropped++;
    queue.shift().reply({ dropped: true });
  }
  drain(message.idleMs || 60000);
  return true;
});
