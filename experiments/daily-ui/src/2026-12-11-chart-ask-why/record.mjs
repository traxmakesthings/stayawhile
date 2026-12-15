// Records the clip: hover the curve, drag-select the dip, ask, answer panel slides in.
// Run: npm run clip   (needs `npx playwright install chromium` once, and ffmpeg on PATH)
// Output: ~/daily-ui-clips/ask-your-chart.mp4 (1920x1080, 60 fps)
//
// Frames are taken one at a time on a paused clock: the page's timers, requestAnimationFrame,
// performance.now and its CSS/WAAPI animations all step 1/60 s between screenshots, so every
// frame of the MP4 is a real, distinct frame however slow the screenshots are. Each screenshot
// is taken at 3x pixel density and already cropped to the camera, then ffmpeg downscales it
// to 1920x1080 with lanczos.
//
// Zoom: the camera pushes in on the plus button while you pick Select, then on the dip while
// you drag, and eases back out before the chip flies into the input. The page itself is never
// scaled (so the chip's arc stays true): the camera is the screenshot's crop. Adjust here or per run:
//   ZOOM_PLUS=2.4 ZOOM_DRAG=1.6 npm run clip      (1 turns that zoom off)
//   ZOOM_MS=900 npm run clip                       (how long each camera move takes)
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { mkdir } from "node:fs/promises";
import os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const page_url = pathToFileURL(path.join(here, "dist/index.html")).href + "#clip";
// Clips are saved outside the repo, in ~/daily-ui-clips (CLIPS_DIR=/some/folder to change it).
const clipsDir = process.env.CLIPS_DIR || path.join(os.homedir(), "daily-ui-clips");
await mkdir(clipsDir, { recursive: true });
const out = path.join(clipsDir, "ask-your-chart.mp4");
fs.rmSync(path.join(here, ".frames"), { recursive: true, force: true }); // left over from the old recorder

const ZOOM = {
  plus: Number(process.env.ZOOM_PLUS ?? 2.2), // how far to push in on the plus button and its menu
  drag: Number(process.env.ZOOM_DRAG ?? 1.8), // how far to push in on the stretch of curve you drag across
  ms: Number(process.env.ZOOM_MS ?? 700), // length of each camera move, ms
};
const VW = 1280, VH = 720; // viewport, CSS px
const DPR = 3; // screenshot pixel density
const FPS = 60, DT = 1000 / FPS;

const N = 31, LO = 5000, HI = 14000; // data length and the chart's y domain (src/data.js, src/App.jsx)
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const smoother = (p) => p * p * p * (p * (6 * p - 15) + 10);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: DPR });
const page = await context.newPage();

// Step CSS transitions/animations and motion's WAAPI animations by hand: a new one is paused
// at its start, then moved on by exactly one frame per tick (and finished once past its end).
await page.addInitScript(() => {
  const seen = new WeakSet();
  window.__advance = (dt) => {
    for (const a of document.getAnimations()) {
      if (!seen.has(a)) { seen.add(a); a.pause(); a.currentTime = 0; continue; }
      if (a.playState === "finished") continue;
      const end = a.effect?.getComputedTiming().endTime ?? Infinity;
      const t = (a.currentTime ?? 0) + dt * (a.playbackRate || 1);
      if (end !== Infinity && t >= end) a.finish();
      else a.currentTime = t;
    }
  };
});
// Fake timers, rAF and performance.now; time runs freely while the page loads, then pauses.
const T0 = Date.UTC(2026, 0, 1);
await page.clock.install({ time: T0 });
await page.goto(page_url);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(800);
await page.clock.pauseAt(T0 + 10000);
await page.evaluate(() => window.__advance(0)); // pause whatever is already running

const box = await page.locator(".plot").boundingBox();
const data = [12584, 13083, 12427, 12384, 11964, 8280, 7196, 11773, 12419, 12203, 12042, 12001, 8596, 7291, 12013, 12748, 12684, 12816, 12714, 8465, 7382, 12799, 12604, 9308, 6749, 10386];
const plotTop = box.y + 16, plotH = box.height - 16 - 30;
const xAt = (i) => box.x + 12 + (i / (N - 1)) * (box.width - 24);
const yAt = (i) => plotTop + (1 - (data[Math.round(i)] - LO) / (HI - LO)) * plotH;

// Camera keyframes in CSS px: { t (clip ms), z, cx, cy }. A move starts from wherever the
// camera is now and runs alongside the cursor, so it never adds time to the clip.
let frame = 0;
const now = () => frame * DT;
const cam = [{ t: 0, z: 1, cx: VW / 2, cy: VH / 2 }];
function camTo(z, cx, cy, ms = ZOOM.ms) {
  const last = cam[cam.length - 1];
  const t = Math.max(now(), last.t + 0.001);
  cam.push({ ...last, t }); // hold until now
  cam.push({ t: t + ms, z, cx, cy });
}
function camAt(t) {
  for (let k = 0; k < cam.length - 1; k++) {
    const a = cam[k], b = cam[k + 1];
    if (t < b.t) {
      const p = smoother(Math.min(1, Math.max(0, (t - a.t) / Math.max(0.001, b.t - a.t))));
      return { z: a.z + (b.z - a.z) * p, cx: a.cx + (b.cx - a.cx) * p, cy: a.cy + (b.cy - a.cy) * p };
    }
  }
  return cam[cam.length - 1];
}

// ffmpeg reads the JPEGs from a pipe; each one is already the camera's crop, so it only scales.
const ff = spawn("ffmpeg", [
  "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
  "-vf", "scale=1920:1080:flags=lanczos,setsar=1,format=yuv420p",
  "-r", String(FPS), "-c:v", "libx264", "-preset", "slow", "-crf", "14", "-movflags", "+faststart", out,
], { stdio: ["pipe", "inherit", "inherit"] });
const ffDone = new Promise((res, rej) => ff.on("close", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))));

async function shoot() {
  const { z, cx, cy } = camAt(now());
  const w = VW / z, h = VH / z;
  const x = Math.min(VW - w, Math.max(0, cx - w / 2));
  const y = Math.min(VH - h, Math.max(0, cy - h / 2));
  const img = await page.screenshot({ type: "jpeg", quality: 95, clip: { x, y, width: w, height: h } });
  if (!ff.stdin.write(img)) await new Promise((r) => ff.stdin.once("drain", r));
}
// One frame: shoot what's on screen, then move the page's clock and animations on by 1/60 s.
async function tick() {
  await shoot();
  frame++;
  // The fake clock only moves in whole milliseconds, so step it 17, 17, 16 ms to stay on
  // frame * 1000/60 exactly; a flat 16.67 rounds to 17 and runs 2% fast.
  const ms = Math.round(frame * DT) - clockMs;
  clockMs += ms;
  await page.clock.runFor(ms);
  await page.evaluate((dt) => window.__advance(dt), DT);
  if (frame % 120 === 0) process.stdout.write(`\r${frame} frames (${(now() / 1000).toFixed(1)} s)`);
}
let clockMs = 0; // fake ms the clock has moved since the first frame
const sleep = async (ms) => { for (let n = Math.max(1, Math.round(ms / DT)); n > 0; n--) await tick(); };

let cur = { x: xAt(2), y: yAt(2) + 40 };
async function glide(to, ms) {
  const from = { ...cur };
  const steps = Math.max(2, Math.round(ms / DT));
  for (let s = 1; s <= steps; s++) {
    const t = ease(s / steps);
    cur = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    await page.mouse.move(cur.x, cur.y);
    await tick();
  }
}
async function along(i0, i1, ms) {
  const steps = Math.max(2, Math.round(ms / DT));
  for (let s = 1; s <= steps; s++) {
    const i = i0 + (i1 - i0) * ease(s / steps);
    cur = { x: xAt(i), y: yAt(i) - 2 };
    await page.mouse.move(cur.x, cur.y);
    await tick();
  }
}
async function click() { await page.mouse.down(); await sleep(80); await page.mouse.up(); }

await page.mouse.move(cur.x, cur.y);
await page.clock.runFor(200);
await page.evaluate((dt) => window.__advance(dt), 200);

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
await click();
await sleep(350);
const pick = await page.locator('.menu-item[data-action="pick"]').boundingBox();
await glide({ x: pick.x + 60, y: pick.y + pick.height / 2 }, 450);
await sleep(150);
await click();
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
for (const ch of "Why is this dip happening?") { await page.keyboard.type(ch); await sleep(42); }
await sleep(350);
const send = await page.locator(".send").boundingBox();
await glide({ x: send.x + send.width / 2, y: send.y + send.height / 2 }, 450);
await sleep(120);
await click();
// 4. Answer panel
await sleep(4300);

ff.stdin.end();
await ffDone;
await browser.close();
console.log(`\n${frame} frames, ${(frame / FPS).toFixed(2)} s`);
console.log(`Saved ${out}`);
