// Đo riêng: (1) tốc độ theo số luồng và chế độ cửa sổ, (2) RAM có được trả sau khi đóng model không, (3) độ khớp điểm.
const { launch, ytCard, list } = require("./harness");
const card = (id, name) => ytCard(id, `${name}?v=${id}`);
async function one(page, id, name) {
  await page.evaluate((html) => { document.body.innerHTML = html; }, card(id, name));
  const badge = page.locator(`#${id} > .aib-ai`);
  await badge.waitFor({ timeout: 60000 });
  return Number(await badge.getAttribute("data-score"));
}
(async () => {
  for (const headed of [false, true]) for (const threads of [4, 8]) {
    const env = await launch({}, { headed });
    const page = await env.open();
    await env.set({ aiEnabled: true, aiThreshold: 0, aiDwellMs: 0, aiThreads: threads });
    const times = [];
    for (let i = 0; i < 9; i++) { await one(page, `c${i}`, list[i].name); times.push((await env.stats()).lastMs); }
    times.sort((a, b) => a - b);
    console.log("speed", JSON.stringify({ headed, threads, medianMs: times[4] }));
    await env.close();
  }
  // Đóng trang popup: nếu để mở, nó giữ tiến trình của extension sống và bộ nhớ không được trả.
  const env = await launch();
  const page = await env.open();
  const before = env.memory();
  const worker = env.context.serviceWorkers()[0] || (await env.context.waitForEvent("serviceworker"));
  await env.popup.evaluate(() => chrome.storage.local.set({ aiEnabled: true, aiThreshold: 0, aiDwellMs: 0, aiIdleMs: 5000 }));
  await env.popup.close();
  await page.bringToFront();
  await one(page, "m", list[0].name);
  const loaded = env.memory();
  const after = {};
  let waited = 0;
  for (const s of [10, 30, 60, 120]) { await page.waitForTimeout((s - waited) * 1000); waited = s; after[`${s}s`] = env.memory(); }
  console.log("memory", JSON.stringify({ before, loaded, after }));
  await env.close();
})();
