// Records the clip: the cursor comes to the field and clicks it, then "Pancakes4ever!" is typed at
// a human pace. The P scores the first combo, the s the second, the 4 the third, and the ! lands
// the last two back to back, which closes the lock.
// Run: npm run clip   (needs `npx playwright install chromium` once, and ffmpeg on PATH)
// Output: ~/daily-ui-clips/combo-password.mp4 (1920x1080, 60 fps). CLIPS_DIR=/some/folder to change.
// VARIANT=candy npm run clip records that colour variation (heat, candy or mono) to its own file.
//
// Frames are taken one at a time on a paused clock: the page's timers, requestAnimationFrame,
// performance.now and its CSS/WAAPI animations all step between screenshots, so every frame of the
// MP4 is a real, distinct frame however slow the screenshots are. The clock steps 17, 17, 16 ms in
// turn (50 ms every 3 frames, exactly 60 fps) rather than rounding every frame to 17 ms, which would
// run the picture about 2% fast against the sound. Each screenshot is taken at 3x pixel density,
// then ffmpeg downscales it to 1920x1080 with lanczos.
//
// Sound: the page logs every sound against its (fake) clock, then renders them offline into a WAV
// once the frames are done; ffmpeg lays that under the video. SOUND=0 records a silent clip.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { writeFile, rm, mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const VARIANT = process.env.VARIANT;
const page_url = pathToFileURL(path.join(here, "dist/index.html")).href + (VARIANT ? `?v=${VARIANT}` : "") + "#clip";
const clipsDir = process.env.CLIPS_DIR || path.join(os.homedir(), "daily-ui-clips");
await mkdir(clipsDir, { recursive: true });
const out = path.join(clipsDir, `combo-password${VARIANT ? "-" + VARIANT : ""}.mp4`);

const SOUND = process.env.SOUND !== "0";
const tmp = path.join(os.tmpdir(), `combo-password-${process.pid}`);
const VW = 1280, VH = 720; // viewport, CSS px
const DPR = 3; // screenshot pixel density
const FPS = 60;
const STEPS = [17, 17, 16]; // ms per frame, in turn: 50 ms per 3 frames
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

const field = await page.locator(".field").boundingBox();

let frame = 0;
let elapsed = 0; // ms of page time since the first frame
const ff = spawn("ffmpeg", [
  "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
  "-vf", "scale=1920:1080:flags=lanczos,setsar=1,format=yuv420p",
  "-r", String(FPS), "-c:v", "libx264", "-preset", "slow", "-crf", "14", "-movflags", "+faststart", SOUND ? tmp + ".mp4" : out,
], { stdio: ["pipe", "inherit", "inherit"] });
const ffDone = new Promise((res, rej) => ff.on("close", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))));

async function shoot() {
  const img = await page.screenshot({ type: "jpeg", quality: 95 });
  if (!ff.stdin.write(img)) await new Promise((r) => ff.stdin.once("drain", r));
}
// One frame: shoot what's on screen, then move the page's clock and animations on by this frame's step.
async function tick() {
  await shoot();
  const dt = STEPS[frame % 3];
  frame++;
  elapsed += dt;
  await page.clock.runFor(dt);
  await page.evaluate((d) => window.__advance(d), dt);
  if (frame % 120 === 0) process.stdout.write(`\r${frame} frames (${(elapsed / 1000).toFixed(1)} s)`);
}
// Hold for about this many ms (whole frames, 50 ms per 3).
const sleep = async (ms) => { const end = elapsed + ms; do await tick(); while (elapsed < end - 8); };

let cur = { x: field.x + field.width * 0.72, y: field.y + field.height + 210 };
async function glide(to, ms) {
  const from = { ...cur };
  const steps = Math.max(2, Math.round((ms * FPS) / 1000));
  for (let s = 1; s <= steps; s++) {
    const t = ease(s / steps);
    cur = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    await page.mouse.move(cur.x, cur.y);
    await tick();
  }
}

await page.mouse.move(cur.x, cur.y);
await page.clock.runFor(200);
await page.evaluate((dt) => window.__advance(dt), 200);
await page.evaluate(() => window.__soundMark?.()); // the sound track starts at the first frame

await sleep(600);
// Click into the field, a little left of centre, then ease the cursor down out of the way.
const into = { x: field.x + field.width * 0.38, y: field.y + field.height * 0.55 };
await glide(into, 750);
await sleep(120);
await page.mouse.down(); await sleep(90); await page.mouse.up();
await sleep(250);
await glide({ x: into.x + 210, y: field.y + field.height + 150 }, 900);
await sleep(150);

// Type it. After each character that ticks a rule, hold long enough for its combo to play out.
const PW = "Pancakes4ever!";
const HOLD = { 0: 1500, 7: 1500, 8: 1600, 13: 3800 }; // after P, the 8th letter, the 4, and the !
for (let i = 0; i < PW.length; i++) {
  await page.keyboard.type(PW[i]);
  await sleep(HOLD[i] ?? 125 + ((i * 37) % 50)); // a slightly uneven typing rhythm
}

ff.stdin.end();
await ffDone;
const seconds = frame / FPS;
if (SOUND) {
  const wav = await page.evaluate((s) => window.__renderSound(s), seconds);
  await writeFile(tmp + ".wav", Buffer.from(wav, "base64"));
  await new Promise((res, rej) => spawn("ffmpeg", [
    "-y", "-loglevel", "error", "-i", tmp + ".mp4", "-i", tmp + ".wav",
    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out,
  ], { stdio: "inherit" }).on("close", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))));
  await rm(tmp + ".mp4", { force: true });
  await rm(tmp + ".wav", { force: true });
}
await browser.close();
console.log(`\n${frame} frames, ${seconds.toFixed(2)} s`);
console.log(`Saved ${out}`);
