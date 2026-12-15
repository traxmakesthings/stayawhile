// Records the clip: the cursor comes to rest on the thumb and clicks it a few times. The thumb
// never moves, so neither does the cursor; the track turns around them both. Then it clicks fast
// enough to set off the helicopter (FLY=0 leaves that out).
// Run: npm run clip   (needs `npx playwright install chromium` once, and ffmpeg on PATH)
// Output: ~/daily-ui-clips/orbit-switch.mp4 (1920x1080, 60 fps)
//
// Frames are taken one at a time on a paused clock: the page's timers, requestAnimationFrame,
// performance.now and its CSS/WAAPI animations all step 1/60 s between screenshots, so every
// frame of the MP4 is a real, distinct frame however slow the screenshots are. Each screenshot
// is taken at 3x pixel density, then ffmpeg downscales it to 1920x1080 with lanczos.
//
// To record another reading or setting, tune it with DialKit (press D) in `npm run dev`, use
// Save changes so the defaults in src/App.jsx move, then run this again.
// Sound: the page logs every click and the rotor's settings against its (fake) clock, then renders
// them offline into a WAV once the frames are done; ffmpeg lays that under the video. SOUND=0
// records a silent clip.
// Camera: ZOOM=1.4 npm run clip pushes in on the switch for the whole clip (default 1).
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { writeFile, rm, mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
// VARIANT=coin npm run clip records that variation (helicopter, seed, boomerang, coin or zip) to
// its own file; without it, whichever is the default, to orbit-switch.mp4.
const VARIANT = process.env.VARIANT;
const page_url = pathToFileURL(path.join(here, "dist/index.html")).href + (VARIANT ? `?v=${VARIANT}` : "") + "#clip";
// Clips are saved outside the repo, in ~/daily-ui-clips (CLIPS_DIR=/some/folder to change it).
const clipsDir = process.env.CLIPS_DIR || path.join(os.homedir(), "daily-ui-clips");
await mkdir(clipsDir, { recursive: true });
const out = path.join(clipsDir, `orbit-switch${VARIANT ? "-" + VARIANT : ""}.mp4`);

const ZOOM = Number(process.env.ZOOM ?? 1);
const SOUND = process.env.SOUND !== "0";
const tmp = path.join(os.tmpdir(), `orbit-switch-${process.pid}`);
const FLY = process.env.FLY !== "0"; // FLY=0 npm run clip leaves out the helicopter ending
const VW = 1280, VH = 720; // viewport, CSS px
const DPR = 3; // screenshot pixel density
const FPS = 60, DT = 1000 / FPS;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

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

const thumb = await page.locator(".thumb").boundingBox();
const tx = thumb.x + thumb.width / 2, ty = thumb.y + thumb.height / 2;

let frame = 0;
const now = () => frame * DT;
// ffmpeg reads the JPEGs from a pipe; each one is already the camera's crop, so it only scales.
const ff = spawn("ffmpeg", [
  "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
  "-vf", "scale=1920:1080:flags=lanczos,setsar=1,format=yuv420p",
  "-r", String(FPS), "-c:v", "libx264", "-preset", "slow", "-crf", "14", "-movflags", "+faststart", SOUND ? tmp + ".mp4" : out,
], { stdio: ["pipe", "inherit", "inherit"] });
const ffDone = new Promise((res, rej) => ff.on("close", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))));

async function shoot() {
  const w = VW / ZOOM, h = VH / ZOOM;
  const x = Math.min(VW - w, Math.max(0, tx - w / 2));
  const y = Math.min(VH - h, Math.max(0, ty - h / 2));
  const img = await page.screenshot({ type: "jpeg", quality: 95, clip: { x, y, width: w, height: h } });
  if (!ff.stdin.write(img)) await new Promise((r) => ff.stdin.once("drain", r));
}
// One frame: shoot what's on screen, then move the page's clock and animations on by 1/60 s.
async function tick() {
  await shoot();
  frame++;
  await page.clock.runFor(DT);
  await page.evaluate((dt) => window.__advance(dt), DT);
  if (frame % 120 === 0) process.stdout.write(`\r${frame} frames (${(now() / 1000).toFixed(1)} s)`);
}
const sleep = async (ms) => { for (let n = Math.max(1, Math.round(ms / DT)); n > 0; n--) await tick(); };

// The cursor rests a little below and right of the thumb's centre, the way a hand would click it.
const rest = { x: tx + thumb.width * 0.12, y: ty + thumb.height * 0.1 };
let cur = { x: rest.x + 260, y: rest.y + 190 };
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
async function click() { await page.mouse.down(); await sleep(90); await page.mouse.up(); }

await page.mouse.move(cur.x, cur.y);
await page.clock.runFor(200);
await page.evaluate((dt) => window.__advance(dt), 200);
await page.evaluate(() => window.__soundMark?.()); // the sound track starts at the first frame

await sleep(500);
await glide(rest, 700);
await sleep(350);
// On, off, on, off, with a beat to look at each state.
for (const hold of [1100, 1100, 1100, 1300]) {
  await click();
  await sleep(hold);
}
// Then spam it, and the switch makes its exit (which one depends on the variation).
if (FLY) {
  for (let i = 0; i < 12; i++) { // the Helicopter panel's clicks: 12 toggles inside 3 s
    await page.mouse.down(); await sleep(50); await page.mouse.up();
    await sleep(110);
  }
  await sleep(3400);
}

ff.stdin.end();
await ffDone;
if (SOUND) {
  const wav = await page.evaluate((s) => window.__renderSound(s), frame / FPS);
  await writeFile(tmp + ".wav", Buffer.from(wav, "base64"));
  await new Promise((res, rej) => spawn("ffmpeg", [
    "-y", "-loglevel", "error", "-i", tmp + ".mp4", "-i", tmp + ".wav",
    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out,
  ], { stdio: "inherit" }).on("close", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))));
  await rm(tmp + ".mp4", { force: true });
  await rm(tmp + ".wav", { force: true });
}
await browser.close();
console.log(`\n${frame} frames, ${(frame / FPS).toFixed(2)} s`);
console.log(`Saved ${out}`);
