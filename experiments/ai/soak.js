// Chạy thử dài: tốc độ, RAM, độ chính xác qua đúng đường xử lý của extension, lướt feed, độ mượt.
const fs = require("node:fs");
const path = require("node:path");
const { launch, ytCard, list } = require("./harness");

const q = (a, p) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(p * a.length))];
const out = {};
const save = () => fs.writeFileSync(path.join(__dirname, "out", process.argv[2] === "feed" ? "soak-feed.json" : "soak.json"), JSON.stringify(out, null, 1));
const log = (key, value) => { out[key] = value; console.log(key, JSON.stringify(value)); save(); };
const card = (id, name) => ytCard(id, `${name}?v=${id}`);

// Đưa từng bài vào giữa màn hình rồi chờ kết quả. Ngưỡng 0 để mọi ảnh đều hiện điểm.
async function one(page, id, name) {
  await page.evaluate((html) => { document.body.innerHTML = html; }, card(id, name));
  const started = Date.now();
  const badge = page.locator(`#${id} > .aib-ai`);
  await badge.waitFor({ timeout: 60000 });
  return { ms: Date.now() - started, score: Number(await badge.getAttribute("data-score")) };
}

async function longSession() {
  const env = await launch();
  const page = await env.open();
  log("isolated", await env.popup.evaluate(() => ({ crossOriginIsolated: self.crossOriginIsolated, cores: navigator.hardwareConcurrency })));
  log("mbBeforeAI", env.memory());
  await env.set({ aiEnabled: true, aiImages: true, aiThreshold: 0, aiDwellMs: 0 });
  const rows = [], memory = [];
  for (let i = 0; i < list.length * 2; i++) {
    const item = list[i % list.length];
    rows.push({ ...item, ...(await one(page, `c${i}`, item.name)), measured: null });
    rows.at(-1).expected = item.score;
    if ([0, 10, 50, 100, 200, 300, list.length * 2 - 1].includes(i)) {
      memory.push({ after: i + 1, mb: env.memory() });
      log("memory", memory);
    }
  }
  const lat = rows.slice(1).map((r) => r.ms);
  const half = Math.floor(lat.length / 2);
  log("latency", { firstMs: rows[0].ms, p50: q(lat, 0.5), p95: q(lat, 0.95), max: Math.max(...lat), p50FirstHalf: q(lat.slice(0, half), 0.5), p50SecondHalf: q(lat.slice(half), 0.5) });
  log("stats", await env.stats());
  const first = rows.slice(0, list.length);
  const ai = first.filter((r) => r.ai), real = first.filter((r) => !r.ai);
  log("accuracy", {
    n: first.length, caught: ai.filter((r) => r.score >= 0.5).length / ai.length, falseAlarm: real.filter((r) => r.score >= 0.5).length / real.length,
    changedVerdict: first.filter((r) => (r.score >= 0.5) !== (r.expected >= 0.5)).length,
    meanDiff: first.reduce((s, r) => s + Math.abs(r.score - r.expected), 0) / first.length,
  });
  await env.set({ aiIdleMs: 2000 });
  await one(page, "last", list[0].name);
  await page.waitForTimeout(8000);
  log("afterIdleClose", { offscreen: await env.offscreen(), mb: env.memory() });
  log("pageErrors", env.errors);
  await env.close();
}

// Người dùng dừng ở mỗi bài một khoảng rồi lướt tiếp: bao nhiêu bài kịp có kết quả khi còn trên màn hình?
async function feed() {
  const env = await launch({}, { headed: true });
  const page = await env.open();
  await env.set({ aiEnabled: true, aiImages: true, aiThreshold: 0 });
  await one(page, "warm", list[0].name);
  const result = [];
  for (const dwell of [1000, 2000, 3000, 5000]) {
    let seen = 0;
    const n = 20;
    for (let i = 0; i < n; i++) {
      const id = `d${dwell}-${i}`;
      await page.evaluate((html) => { document.body.innerHTML = html; }, card(id, list[(i * 7 + dwell / 100) % list.length].name));
      await page.waitForTimeout(dwell);
      seen += await page.locator(`#${id} > .aib-ai`).count();
    }
    result.push({ dwellMs: dwell, inTime: seen, of: n });
    log("feed", result);
  }
  await env.close();
}

// Độ mượt của trang khi đang cuộn, có và không có AI.
async function smoothness() {
  const cards = Array.from({ length: 80 }, (_, i) => card(`s${i}`, list[i].name)).join("");
  const env = await launch({ "www.youtube.com": cards });
  const result = {};
  for (const [name, aiEnabled] of [["off", false], ["on", true], ["offAgain", false], ["onAgain", true]]) {
    await env.set({ aiEnabled, aiImages: true });
    const page = await env.open();
    await page.waitForTimeout(aiEnabled ? 6000 : 1000);
    result[name] = await page.evaluate(async () => {
      let long = 0;
      new PerformanceObserver((l) => l.getEntries().forEach((e) => { long += e.duration; })).observe({ type: "longtask" });
      const gaps = [];
      let last = performance.now();
      const end = last + 15000;
      await new Promise((done) => {
        (function frame(now) {
          gaps.push(now - last); last = now;
          window.scrollBy(0, 6);
          if (window.scrollY % 270 < 6) { const t = performance.now(); while (performance.now() - t < 1) { /* mô phỏng trang làm việc nhẹ */ } }
          now < end ? requestAnimationFrame(frame) : done();
        })(last);
      });
      gaps.sort((a, b) => a - b);
      return { frames: gaps.length, p95FrameMs: +gaps[Math.floor(gaps.length * 0.95)].toFixed(1), framesOver50ms: gaps.filter((g) => g > 50).length, longTaskMs: Math.round(long) };
    });
    log("smoothness", result);
    await page.close();
  }
  await env.close();
}

(async () => {
  const only = process.argv[2];
  for (const [name, run] of Object.entries({ longSession, feed, smoothness })) if (!only || only === name) await run();
})();
