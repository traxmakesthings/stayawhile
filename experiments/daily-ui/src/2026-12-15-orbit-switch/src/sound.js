// Every sound is made here with Web Audio, so there are no files to load or license.
//
// click: the switch. A short snap of filtered noise over a tiny pitched "tock", like a physical
//        switch. The off click is a touch lower than the on click.
// rotor: the take-off. Filtered noise chopped into pulses, one per blade pass, over a low thump
//        and a faint turbine whine. The chop rate follows the track's real spin, so the clicks of
//        a spammed switch run together into a rotor as it spins up.
//
// The page has no sound until the first tap or key press (browsers block it before then). When
// recording the clip the clock is fake and nothing can play, so instead every sound is logged
// with its time and rendered afterwards, offline, into a WAV that the recorder lays under the video.

const CLIP = typeof location !== "undefined" && /clip/.test(location.hash + location.search);

let noiseCache = new WeakMap();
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

// One switch click, starting at `when` on ctx's clock. s is the Sound panel's values.
function playClick(ctx, out, when, s, on, level = 1) {
  const c = s.click;
  const pitch = c.pitch * (on ? 1 : c.off);
  const dec = c.decay / 1000;
  const peak = level;
  // Snap: a burst of noise through a bandpass an octave above the tock.
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = pitch * 2.2;
  bp.Q.value = 1.4;
  const g1 = ctx.createGain();
  g1.gain.setValueAtTime(0, when);
  g1.gain.linearRampToValueAtTime(peak * (1 - c.body * 0.6), when + 0.0008);
  g1.gain.exponentialRampToValueAtTime(0.0001, when + dec * 0.5);
  src.connect(bp).connect(g1).connect(out);
  src.start(when, Math.random() * 1.5);
  src.stop(when + dec + 0.05);
  // Tock: a short triangle that drops into its pitch, so it lands like a body, not a beep.
  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(pitch * 1.5, when);
  osc.frequency.exponentialRampToValueAtTime(pitch, when + 0.008);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0, when);
  g2.gain.linearRampToValueAtTime(peak * c.body * 0.7, when + 0.001);
  g2.gain.exponentialRampToValueAtTime(0.0001, when + dec);
  osc.connect(g2).connect(out);
  osc.start(when);
  osc.stop(when + dec + 0.05);
}

// The rotor: one long-lived graph whose loudness, rate and brightness are steered each frame.
function makeRotor(ctx, out) {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  src.loop = true;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.Q.value = 0.8;
  const amp = ctx.createGain(); // chopped by the LFO
  const vol = ctx.createGain(); // overall loudness
  vol.gain.value = 0;
  // Blade passes: a sine shaped into short pulses, added onto amp's gain.
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 10;
  const shaper = ctx.createWaveShaper();
  const depth = ctx.createGain();
  lfo.connect(shaper).connect(depth);
  depth.connect(amp.gain);
  src.connect(lp).connect(amp).connect(vol).connect(out);
  // Thump: a low sine pulsed by the same blade passes.
  const thump = ctx.createOscillator();
  thump.frequency.value = 62;
  const thumpAmp = ctx.createGain();
  thumpAmp.gain.value = 0;
  const thumpLevel = ctx.createGain();
  depth.connect(thumpAmp.gain);
  thump.connect(thumpAmp).connect(thumpLevel).connect(vol);
  // Whine: a quiet turbine tone that rises with the spin.
  const whine = ctx.createOscillator();
  whine.type = "sawtooth";
  const whineLp = ctx.createBiquadFilter();
  whineLp.type = "lowpass";
  whineLp.frequency.value = 2400;
  const whineLevel = ctx.createGain();
  whine.connect(whineLp).connect(whineLevel).connect(vol);
  src.start();
  lfo.start();
  thump.start();
  whine.start();
  let sharp = 0;
  return {
    set(p, s, when) {
      const r = s.rotor, k = 0.03;
      if (r.sharp !== sharp) {
        sharp = r.sharp;
        const curve = new Float32Array(256);
        for (let i = 0; i < 256; i++) curve[i] = Math.pow((i / 255), sharp); // sine -1..1 mapped to 0..1, peaked
        shaper.curve = curve;
      }
      const chop = r.depth * p.chop;
      vol.gain.setTargetAtTime(p.vol, when, k);
      lfo.frequency.setTargetAtTime(Math.max(0.5, p.rate * r.chops), when, k);
      amp.gain.setTargetAtTime(1 - chop, when, k);
      depth.gain.setTargetAtTime(chop, when, k);
      lp.frequency.setTargetAtTime(Math.max(120, r.tone * p.bright), when, k);
      thumpLevel.gain.setTargetAtTime(r.thump * 1.6 * p.chop, when, k);
      whine.frequency.setTargetAtTime(180 + p.rate * 90, when, k);
      whineLevel.gain.setTargetAtTime(r.whine * 0.08 * p.bright, when, k);
    },
  };
}

// Live sound for the page, or a log of it while recording.
export function createSound() {
  let ctx = null, master = null, rotor = null;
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
    click(s, on, level = 1) {
      if (!s.on || s.volume <= 0) return;
      if (CLIP) { log.push({ k: "click", t: performance.now() / 1000, on, level, s: structuredClone(s) }); return; }
      const c = live();
      if (!c) return;
      master.gain.value = s.volume;
      playClick(c, master, c.currentTime + 0.005, s, on, level);
    },
    // p: { vol 0..1, rate turns/s, chop 0..1, bright 0..1+ }
    rotor(s, p) {
      const v = s.on ? p : { ...p, vol: 0 };
      if (CLIP) { log.push({ k: "rotor", t: performance.now() / 1000, p: v, s: structuredClone(s) }); return; }
      if (!ctx) return; // never start sound outside a gesture
      if (!rotor) {
        if (v.vol <= 0) return;
        rotor = makeRotor(ctx, master);
      }
      master.gain.value = s.volume;
      rotor.set(v, s, ctx.currentTime);
    },
  };
  if (CLIP) {
    // The recorder marks the first frame, then asks for everything since as a WAV.
    window.__soundMark = () => { t0 = performance.now() / 1000; log.length = 0; };
    window.__renderSound = async (seconds) => {
      const rate = 48000;
      const off = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
      const out = off.createGain();
      out.connect(off.destination);
      let r = null;
      for (const e of log) {
        const when = Math.max(0, e.t - t0);
        if (when > seconds) break;
        out.gain.setValueAtTime(e.s.volume, when);
        if (e.k === "click") playClick(off, out, when + 0.005, e.s, e.on, e.level);
        else {
          if (!r) r = makeRotor(off, out);
          r.set(e.p, e.s, when);
        }
      }
      const buf = await off.startRendering();
      return toWavBase64(buf);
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
