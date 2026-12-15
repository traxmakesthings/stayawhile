// Every sound is made here with Web Audio, so there are no files to load or license.
//
// key:    a tiny soft tick for each character typed
// chip:   a bright pluck when a rule ticks off; each step of the combo plays the next note up a
//         pentatonic scale, so a run of ticks climbs
// count:  quick soft ticks while the points count up
// mult:   a punchy low thud with a crack of noise when the multiplier slams in
// total:  a rising whoosh with a shimmer on top; brighter and longer the higher the combo
// lock:   a heavy clunk, then a bell chord, when the last rule closes the lock
// drop:   a soft falling blip when a rule stops being met
//
// The page has no sound until the first tap or key press (browsers block it before then). When
// recording the clip the clock is fake and nothing can play, so instead every sound is logged
// with its time and rendered afterwards, offline, into a WAV that the recorder lays under the video.

const CLIP = typeof location !== "undefined" && /clip/.test(location.hash + location.search);
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16]; // major pentatonic, in semitones

const noiseCache = new WeakMap();
function noise(ctx) {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, b);
  }
  return b;
}
const semis = (f, n) => f * Math.pow(2, n / 12);

function env(ctx, when, peak, attack, decay) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(peak, when + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, when + attack + decay);
  return g;
}
function tone(ctx, out, when, { type = "sine", f, f0, glide = 0.01, peak, attack = 0.002, decay }) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0 ?? f, when);
  if (f0) o.frequency.exponentialRampToValueAtTime(f, when + glide);
  const g = env(ctx, when, peak, attack, decay);
  o.connect(g).connect(out);
  o.start(when);
  o.stop(when + attack + decay + 0.05);
}
function hiss(ctx, out, when, { type = "bandpass", f, f1, q = 1, peak, attack = 0.001, decay }) {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const bq = ctx.createBiquadFilter();
  bq.type = type;
  bq.frequency.setValueAtTime(f, when);
  if (f1) bq.frequency.exponentialRampToValueAtTime(f1, when + attack + decay);
  bq.Q.value = q;
  const g = env(ctx, when, peak, attack, decay);
  src.connect(bq).connect(g).connect(out);
  src.start(when, Math.random() * 1.5);
  src.stop(when + attack + decay + 0.05);
}

// One sound, starting at `when` on ctx's clock. s is the Sound panel's values, k the combo step (1-5).
function play(ctx, out, when, kind, s, k = 1) {
  const base = s.pitch;
  const note = (i) => semis(base, SCALE[Math.min(SCALE.length - 1, Math.max(0, i))]);
  switch (kind) {
    case "key":
      hiss(ctx, out, when, { f: 3200, q: 2, peak: 0.18 * s.keys, decay: 0.03 });
      tone(ctx, out, when, { type: "triangle", f: 1400, peak: 0.05 * s.keys, decay: 0.025 });
      break;
    case "chip": {
      const f = note(k - 1 + s.lift);
      tone(ctx, out, when, { type: "triangle", f, f0: f * 1.5, glide: 0.012, peak: 0.42, decay: 0.32 });
      tone(ctx, out, when, { type: "sine", f: f * 2, peak: 0.16, decay: 0.22 });
      tone(ctx, out, when, { type: "sine", f: f * 3.01, peak: 0.06, decay: 0.12 });
      hiss(ctx, out, when, { f: 6000, q: 0.8, peak: 0.08, decay: 0.03 });
      break;
    }
    case "count":
      tone(ctx, out, when, { type: "square", f: semis(base * 2, k), peak: 0.035 * s.ticks, decay: 0.02 });
      break;
    case "mult": {
      const f = 150 - k * 8;
      tone(ctx, out, when, { type: "sine", f: f * 0.42, f0: f, glide: 0.09, peak: 0.85 * s.thump, decay: 0.24 });
      hiss(ctx, out, when, { type: "highpass", f: 1800, peak: 0.32 * s.thump, decay: 0.07 });
      tone(ctx, out, when, { type: "square", f: note(k + 4), peak: 0.05, decay: 0.08 });
      break;
    }
    case "total": {
      const len = 0.28 + k * 0.05;
      hiss(ctx, out, when, { f: 500, f1: 3000 + k * 900, q: 1.6, peak: 0.25 * s.whoosh, attack: len * 0.55, decay: len });
      [0, 4, 7].forEach((n, i) =>
        tone(ctx, out, when + 0.02 + i * 0.035, { type: "sine", f: semis(note(k - 1 + s.lift), n + 12), peak: 0.07 + k * 0.012, decay: 0.35 + k * 0.05 })
      );
      break;
    }
    case "lock": {
      tone(ctx, out, when, { type: "sine", f: 52, f0: 120, glide: 0.07, peak: 1, decay: 0.38 });
      hiss(ctx, out, when, { type: "bandpass", f: 2400, q: 3, peak: 0.55, decay: 0.05 });
      hiss(ctx, out, when + 0.045, { type: "bandpass", f: 3800, q: 4, peak: 0.35, decay: 0.04 });
      [0, 4, 7, 12, 16].forEach((n, i) => {
        const t = when + 0.1 + i * 0.06;
        const f = semis(base, n + 12);
        tone(ctx, out, t, { type: "sine", f, peak: 0.16 * s.bell, decay: 1.4 });
        tone(ctx, out, t, { type: "sine", f: f * 2.76, peak: 0.04 * s.bell, decay: 0.5 });
      });
      break;
    }
    case "drop":
      tone(ctx, out, when, { type: "triangle", f: base * 0.5, f0: base * 0.75, glide: 0.12, peak: 0.16, decay: 0.16 });
      break;
  }
}

// Live sound for the page, or a log of it while recording.
export function createSound() {
  let ctx = null, master = null;
  const log = [];
  let t0 = 0;
  const live = () => {
    if (CLIP) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  };
  const api = {
    // Call from a tap or key press: browsers only allow sound to start inside one.
    unlock() { live(); },
    play(kind, s, k) {
      if (!s.on || s.volume <= 0) return;
      if (CLIP) { log.push({ kind, k, t: performance.now() / 1000, s: { ...s } }); return; }
      if (!ctx) return; // never start sound outside a gesture
      if (ctx.state === "suspended") ctx.resume();
      master.gain.value = s.volume;
      play(ctx, master, ctx.currentTime + 0.005, kind, s, k);
    },
  };
  if (CLIP) {
    // The recorder marks the first frame, then asks for everything since as a WAV.
    window.__soundMark = () => { t0 = performance.now() / 1000; log.length = 0; };
    window.__renderSound = async (seconds) => {
      const rate = 48000;
      const off = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
      const out = off.createGain();
      // A gentle limiter, since a five-step combo stacks a lot of sound in one moment
      const comp = off.createDynamicsCompressor();
      comp.threshold.value = -8;
      comp.ratio.value = 6;
      out.connect(comp).connect(off.destination);
      for (const e of log) {
        const when = Math.max(0, e.t - t0);
        if (when > seconds) break;
        out.gain.setValueAtTime(e.s.volume, when);
        play(off, out, when + 0.005, e.kind, e.s, e.k);
      }
      return toWavBase64(await off.startRendering());
    };
  }
  return api;
}

function toWavBase64(buf) {
  const ch = buf.numberOfChannels, n = buf.length, rate = buf.sampleRate;
  const data = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const str = (o, s) => { for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); data.setUint32(4, 36 + n * ch * 2, true); str(8, "WAVE");
  str(12, "fmt "); data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, ch, true);
  data.setUint32(24, rate, true); data.setUint32(28, rate * ch * 2, true); data.setUint16(32, ch * 2, true); data.setUint16(34, 16, true);
  str(36, "data"); data.setUint32(40, n * ch * 2, true);
  const chans = Array.from({ length: ch }, (_, i) => buf.getChannelData(i));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) {
    const v = Math.max(-1, Math.min(1, chans[c][i]));
    data.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true);
    o += 2;
  }
  const bytes = new Uint8Array(data.buffer);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
