// Records the clip: hover the curve, drag-select the dip, ask, answer panel slides in.
// Run: npm run clip   (needs `npx playwright install chromium` once, and ffmpeg on PATH)
// Output: ../../public/2026-12-11-chart-ask-why.mp4 (1920x1080, 60 fps)
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const page_url = pathToFileURL(path.join(here, "dist/index.html")).href + "#clip";
const out = path.resolve(here, "../../public/2026-12-11-chart-ask-why.mp4");
const frames = path.join(here, ".frames");
fs.rmSync(frames, { recursive: true, force: true });
fs.mkdirSync(frames);

const N = 31, LO = 5000, HI = 14000; // data length and the chart's y domain (src/data.js, src/App.jsx)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
const page = await context.newPage();
await page.goto(page_url);
await page.evaluate(() => document.fonts.ready);
await sleep(600);

const box = await page.locator(".plot").boundingBox();
const data = [12584, 13083, 12427, 12384, 11964, 8280, 7196, 11773, 12419, 12203, 12042, 12001, 8596, 7291, 12013, 12748, 12684, 12816, 12714, 8465, 7382, 12799, 12604, 9308, 6749, 10386];
const plotTop = box.y + 16, plotH = box.height - 16 - 30;
const xAt = (i) => box.x + 12 + (i / (N - 1)) * (box.width - 24);
const yAt = (i) => plotTop + (1 - (data[Math.round(i)] - LO) / (HI - LO)) * plotH;

let cur = { x: xAt(2), y: yAt(2) + 40 };
async function glide(to, ms) {
  const from = { ...cur };
  const steps = Math.max(2, Math.round(ms / 16));
  for (let s = 1; s <= steps; s++) {
    const t = ease(s / steps);
    cur = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    await page.mouse.move(cur.x, cur.y);
    await sleep(ms / steps);
  }
}
async function along(i0, i1, ms) {
  const steps = Math.max(2, Math.round(ms / 16));
  for (let s = 1; s <= steps; s++) {
    const i = i0 + (i1 - i0) * ease(s / steps);
    cur = { x: xAt(i), y: yAt(i) - 2 };
    await page.mouse.move(cur.x, cur.y);
    await sleep(ms / steps);
  }
}

await page.mouse.move(cur.x, cur.y);
await sleep(200);

// Capture every painted frame with its timestamp.
const cdp = await context.newCDPSession(page);
const list = [];
cdp.on("Page.screencastFrame", async ({ data: img, metadata, sessionId }) => {
  const f = path.join(frames, `${String(list.length).padStart(5, "0")}.jpg`);
  fs.writeFileSync(f, Buffer.from(img, "base64"));
  list.push({ f, t: metadata.timestamp });
  await cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
});
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 95, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
const t0 = Date.now() / 1000;

// 1. Hover the curve (weekly dips)
await sleep(500);
await glide({ x: xAt(3), y: yAt(3) - 2 }, 500);
await along(3, 18, 1700);
await sleep(350);
// 2. Open the plus menu, pick "Select days on the chart", then drag across Christmas
const plus = await page.locator(".composer .tool-btn").boundingBox();
await glide({ x: plus.x + plus.width / 2, y: plus.y + plus.height / 2 }, 650);
await sleep(120);
await page.mouse.down(); await sleep(80); await page.mouse.up();
await sleep(350);
const pick = await page.locator('.menu-item[data-action="pick"]').boundingBox();
await glide({ x: pick.x + 60, y: pick.y + pick.height / 2 }, 450);
await sleep(150);
await page.mouse.down(); await sleep(80); await page.mouse.up();
await sleep(300);
await glide({ x: xAt(23), y: yAt(23) - 2 }, 650);
await sleep(250);
await page.mouse.down();
await along(23, 25, 900);
await sleep(150);
await page.mouse.up();
await sleep(600);
// 3. Ask
const input = await page.locator(".composer-input").boundingBox();
await glide({ x: input.x + 120, y: input.y + input.height / 2 }, 600);
await page.mouse.down(); await page.mouse.up();
await page.keyboard.type("Why is this dip happening?", { delay: 42 });
await sleep(350);
const send = await page.locator(".send").boundingBox();
await glide({ x: send.x + send.width / 2, y: send.y + send.height / 2 }, 450);
await sleep(120);
await page.mouse.down(); await sleep(80); await page.mouse.up();
// 4. Answer panel
await sleep(4300);

const tEnd = Date.now() / 1000;
await cdp.send("Page.stopScreencast");
await browser.close();

// Each frame lasts until the next one; the last until the end.
const lines = [];
list.forEach((fr, k) => {
  const next = k + 1 < list.length ? list[k + 1].t : Math.max(fr.t, tEnd - t0 + list[0].t);
  lines.push(`file '${fr.f}'`, `duration ${Math.max(0.001, next - fr.t).toFixed(4)}`);
});
lines.push(`file '${list[list.length - 1].f}'`);
fs.writeFileSync(path.join(frames, "list.txt"), lines.join("\n"));
fs.mkdirSync(path.dirname(out), { recursive: true });
execFileSync("ffmpeg", [
  "-y", "-f", "concat", "-safe", "0", "-i", path.join(frames, "list.txt"),
  "-vf", "fps=60,scale=1920:1080:flags=lanczos,format=yuv420p",
  "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-movflags", "+faststart", out,
], { stdio: "inherit" });
fs.rmSync(frames, { recursive: true, force: true });
console.log(`Saved ${out}`);
