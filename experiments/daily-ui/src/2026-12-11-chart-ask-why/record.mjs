// Records the clip: hover the curve, drag-select the dip, ask, answer panel slides in.
// Run: npm run clip   (needs `npx playwright install chromium` once, and ffmpeg on PATH)
// Output: ../../public/2026-12-11-chart-ask-why.mp4 (1920x1080, 60 fps)
//
// Zoom: the camera pushes in on the plus button while you pick Select, then on the dip while
// you drag, and eases back out before the chip flies into the input. It's done after capture
// (the page itself is never scaled, so the chip's arc stays true). Adjust here or per run:
//   ZOOM_PLUS=2.4 ZOOM_DRAG=1.6 npm run clip      (1 turns that zoom off)
//   ZOOM_MS=900 npm run clip                       (how long each camera move takes)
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

const ZOOM = {
  plus: Number(process.env.ZOOM_PLUS ?? 2.2), // how far to push in on the plus button and its menu
  drag: Number(process.env.ZOOM_DRAG ?? 1.8), // how far to push in on the stretch of curve you drag across
  ms: Number(process.env.ZOOM_MS ?? 700), // length of each camera move, ms
};
const VW = 1280, VH = 720; // viewport, CSS px

const N = 31, LO = 5000, HI = 14000; // data length and the chart's y domain (src/data.js, src/App.jsx)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 3 });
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
// Captured at 3x so the zoomed shots stay sharp at 1080p.
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: VW * 3, maxHeight: VH * 3, everyNthFrame: 1 });
const t0 = Date.now() / 1000;

// Camera keyframes in CSS px: { t (wall seconds), z, cx, cy }. A move starts from wherever the
// camera is now and runs alongside the cursor, so it never adds time to the clip.
const cam = [{ t: t0, z: 1, cx: VW / 2, cy: VH / 2 }];
function camTo(z, cx, cy, ms = ZOOM.ms) {
  const now = Date.now() / 1000;
  const last = cam[cam.length - 1];
  cam.push({ ...last, t: Math.max(now, last.t + 0.001) }); // hold until now
  cam.push({ t: now + ms / 1000, z, cx, cy });
}

// 1. Hover the curve (weekly dips)
await sleep(500);
await glide({ x: xAt(3), y: yAt(3) - 2 }, 500);
await along(3, 18, 1700);
await sleep(350);
// 2. Open the plus menu, pick "Select", then drag across Christmas
const plus = await page.locator(".composer .tool-btn").boundingBox();
// The menu opens above the button, so frame a little above it.
camTo(ZOOM.plus, plus.x + plus.width / 2 + 95, plus.y + plus.height / 2 - 75);
await glide({ x: plus.x + plus.width / 2, y: plus.y + plus.height / 2 }, 650);
await sleep(120);
await page.mouse.down(); await sleep(80); await page.mouse.up();
await sleep(350);
const pick = await page.locator('.menu-item[data-action="pick"]').boundingBox();
await glide({ x: pick.x + 60, y: pick.y + pick.height / 2 }, 450);
await sleep(150);
await page.mouse.down(); await sleep(80); await page.mouse.up();
await sleep(300);
// Move the camera onto the dip as the cursor heads there.
{
  const ys = [23, 24, 25].map(yAt);
  camTo(ZOOM.drag, (xAt(23) + xAt(25)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2);
}
await glide({ x: xAt(23), y: yAt(23) - 2 }, 650);
await sleep(250);
await page.mouse.down();
await along(23, 25, 900);
await sleep(150);
await page.mouse.up();
// Back out wide before the chip leaves the chart, so its arc into the input is in shot.
camTo(1, VW / 2, VH / 2, Math.min(ZOOM.ms, 380));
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

// Camera as ffmpeg expressions of the clip's time `it`, eased with smootherstep between keyframes.
const base = list[0].t; // the clip's time 0 on the wall clock
const keys = cam.map((k) => ({ ...k, t: Math.max(0, k.t - base) }));
const f = (n) => n.toFixed(4);
function curve(prop) {
  let expr = f(keys[keys.length - 1][prop]);
  for (let k = keys.length - 2; k >= 0; k--) {
    const a = keys[k], b = keys[k + 1];
    const span = Math.max(0.001, b.t - a.t);
    const p = `clip((it-${f(a.t)})/${f(span)},0,1)`;
    const e = `(${p}*${p}*${p}*(${p}*(6*${p}-15)+10))`;
    expr = `if(lt(it,${f(b.t)}),${f(a[prop])}+(${f(b[prop] - a[prop])})*${e},${expr})`;
  }
  return expr;
}
const Z = curve("z");
// zoompan wants the crop's top-left in input pixels; keep it inside the frame.
const X = `clip((${curve("cx")})*iw/${VW}-iw/zoom/2,0,iw-iw/zoom)`;
const Y = `clip((${curve("cy")})*ih/${VH}-ih/zoom/2,0,ih-ih/zoom)`;
// The 2x upscale first keeps zoompan's whole-pixel steps too small to see as jitter.
const vf = [
  "fps=60",
  "scale=iw*2:ih*2:flags=bicubic",
  `zoompan=z='max(1,${Z})':x='${X}':y='${Y}':d=1:s=1920x1080:fps=60`,
  "format=yuv420p",
].join(",");

execFileSync("ffmpeg", [
  "-y", "-f", "concat", "-safe", "0", "-i", path.join(frames, "list.txt"),
  "-vf", vf,
  "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-movflags", "+faststart", out,
], { stdio: "inherit" });
fs.rmSync(frames, { recursive: true, force: true });
console.log(`Saved ${out}`);
