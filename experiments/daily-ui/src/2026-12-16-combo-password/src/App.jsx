import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate, useMotionValue, useMotionValueEvent, useReducedMotion } from "motion/react";
import { DialRoot, useDialKit, useDialKitController } from "dialkit";
import { createSound } from "./sound.js";
import { createSparks } from "./sparks.js";

const CLIP = /clip/.test(location.hash + location.search);
const sound = createSound();

// ---- The rules -------------------------------------------------------------
// Each rule is worth points; every rule met adds one to the multiplier. Score = points × rules met,
// so the last rules land far harder than the first: 20, 100, 210, 400, then 750.
const RULES = [
  { id: "length", label: "8+ characters", pts: 30, test: (s) => s.length >= 8 },
  { id: "upper", label: "A capital", pts: 20, test: (s) => /\p{Lu}/u.test(s) },
  { id: "number", label: "A number", pts: 20, test: (s) => /\p{N}/u.test(s) },
  { id: "symbol", label: "A symbol", pts: 30, test: (s) => /[^\p{L}\p{N}\s]/u.test(s) },
  { id: "long", label: "14+ characters", pts: 50, test: (s) => s.length >= 14 },
];
const MAX = RULES.reduce((a, r) => a + r.pts, 0) * RULES.length; // 750
const DEMO = "Pancakes4ever!";

// How long an offline attack takes to try half of every password like this one: the characters it
// could be drawn from, to the power of its length, at ten billion guesses a second (one strong GPU
// against a fast hash).
function crackTime(s) {
  if (!s) return "";
  let set = 0;
  if (/[a-z]/.test(s)) set += 26;
  if (/[A-Z]/.test(s)) set += 26;
  if (/[0-9]/.test(s)) set += 10;
  if (/[^A-Za-z0-9]/.test(s)) set += 33;
  const log10s = s.length * Math.log10(set) - Math.log10(2) - 10;
  const sec = Math.pow(10, log10s);
  const n = (v) => (v < 10 ? Math.round(v * 10) / 10 : Math.round(v)).toLocaleString("en-US");
  const unit = (v, one, many) => `${n(v)} ${n(v) === "1" ? one : many}`;
  if (sec < 1) return "an instant";
  if (sec < 60) return unit(sec, "second", "seconds");
  if (sec < 3600) return unit(sec / 60, "minute", "minutes");
  if (sec < 86400) return unit(sec / 3600, "hour", "hours");
  const years = sec / 31557600;
  if (years < 1) return unit(sec / 86400, "day", "days");
  if (years < 1e3) return unit(years, "year", "years");
  if (years < 1e6) return `${n(years / 1e3)} thousand years`;
  if (years < 1e9) return `${n(years / 1e6)} million years`;
  if (years < 1.38e10) return `${n(years / 1e9)} billion years`;
  return "longer than the universe has existed";
}

// ---- Looks -----------------------------------------------------------------
// Five tiers, one per combo step. Heat runs hot to cool and lands on the brand teal; candy is the
// same idea on white; mono keeps to the one brand colour and only gets brighter.
const PALETTES = {
  heat: {
    theme: "dark", bg: "#140f27", ink: "#f7f3ff", muted: "#8c83b4", well: "rgb(255 255 255 / 0.07)",
    on: "#140f27", ghost: "#ffffff", tiers: ["#ff4d6d", "#ff8a3d", "#ffd23f", "#8be04e", "#2dd4bf"],
  },
  candy: {
    theme: "light", bg: "#ffffff", ink: "#1c1631", muted: "#8b85a0", well: "rgb(28 22 49 / 0.06)",
    on: "#1c1631", ghost: "#ffe14d", tiers: ["#ff6fa1", "#b47cff", "#4fb6ff", "#33d69a", "#2dd4bf"],
  },
  mono: {
    theme: "light", bg: "#ffffff", ink: "#16181d", muted: "#8b9099", well: "rgb(22 24 29 / 0.06)",
    on: "#0d3b35", ghost: "#16181d", tiers: ["#c5f6ef", "#9aefe3", "#6fe5d6", "#4adcca", "#2dd4bf"],
  },
};
const VARIANTS = Object.keys(PALETTES);

// ---- DialKit panels --------------------------------------------------------
const VARIATION = { pick: { type: "select", options: VARIANTS, default: "heat" } };
// The order things happen in when a rule ticks off: the chip pops, its points fly up and land,
// the multiplier slams in, then the total counts up and the bar fills.
const COMBO = {
  flight: [0.42, 0.15, 1.2, 0.01], // seconds for the points to fly from the chip to the counter
  arc: [110, -300, 300, 1], // how far the flight bows out sideways, px
  countUp: [0.28, 0.05, 1, 0.01], // seconds the points take to count up once they land
  multAfter: [0.14, 0, 0.6, 0.01], // seconds from the points landing to the multiplier slamming in
  totalAfter: [0.16, 0, 0.6, 0.01], // seconds from the multiplier to the total
  totalCount: [0.5, 0.1, 1.5, 0.01], // seconds the total takes to count up
  stagger: [0.62, 0.15, 1.5, 0.01], // when two rules tick at once, seconds between their combos
};
const JUICE = {
  shake: [5, 0, 30, 0.5], // px of shake at the first step
  shakeGrow: [1.45, 1, 2.5, 0.05], // each step shakes this many times harder
  punch: [0.09, 0, 0.4, 0.01], // how much the total swells per step
  chipPop: [1.24, 1, 1.8, 0.01], // the chip's pop when it ticks
  slam: [2.4, 1, 4, 0.05], // the multiplier lands from this size
  glow: [0.55, 0, 1, 0.01], // the glow behind the score at full strength
  pop: { type: "spring", visualDuration: 0.38, bounce: 0.5 }, // springs for every punch and slam
};
const SPARKS = {
  on: true,
  count: [10, 0, 40, 1], // sparks at the bar's edge per step
  grow: [1.4, 1, 2.5, 0.05], // each step throws this many times more
  speed: [460, 50, 1200, 10], // px/s
  gravity: [1100, 0, 3000, 10], // px/s²
  life: [0.7, 0.2, 2, 0.05], // seconds
  size: [3, 1, 8, 0.5],
};
const BAR = {
  curve: [0.6, 0.3, 1, 0.01], // fill = (score / 750) ^ curve; 1 is linear, lower gives the early steps more room
  fill: { type: "spring", visualDuration: 0.55, bounce: 0.38 },
  ghost: [0.85, 0, 1, 0.01], // the flash that jumps ahead to where the fill is going
  squash: [2.1, 1, 4, 0.05], // the bar's height at the moment it's hit
  height: [12, 4, 28, 1],
};
const LOCK = {
  slam: { type: "spring", visualDuration: 0.32, bounce: 0.5 },
  burst: [70, 0, 200, 1], // sparks when it locks
  shake: [22, 0, 60, 0.5],
  flash: [0.18, 0, 0.6, 0.01], // the whole page flashes the final colour
};
const TYPING = {
  cell: [21, 14, 34, 0.5], // width of each character, px
  peek: [0.7, 0, 2, 0.05], // seconds a typed letter shows before it folds into a dot
  reveal: false,
};
const SOUND = {
  on: true,
  volume: [0.6, 0, 1, 0.01],
  pitch: [523, 200, 1200, 1], // Hz; the chip notes climb a pentatonic scale from here
  lift: [0, 0, 3, 1], // scale steps to start higher
  keys: [0.6, 0, 1.5, 0.05], // key ticks
  ticks: [0.8, 0, 2, 0.05], // count-up ticks
  thump: [1, 0, 2, 0.05], // the multiplier's thud
  whoosh: [1, 0, 2, 0.05], // the total's whoosh
  bell: [1, 0, 2, 0.05], // the lock's chord
};
const PLAYBACK = {
  demo: { type: "action", label: "Type the demo" },
  clear: { type: "action", label: "Clear" },
};

// DialKit hands back { type: "spring", ... }; motion wants its own shape.
const toMotion = (t) => (t?.type === "spring" ? { type: "spring", visualDuration: t.visualDuration, bounce: t.bounce } : { duration: t?.duration ?? 0.3, ease: t?.ease });
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const center = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

// ---- App -------------------------------------------------------------------

export default function App() {
  const reduce = useReducedMotion() && !CLIP;
  const keep = (id) => ({ id: `combo-password-${id}`, persist: true });
  const varCtl = useDialKitController("Variation", VARIATION, keep("variation"));
  const combo = useDialKit("Combo", COMBO, keep("combo"));
  const juice = useDialKit("Juice", JUICE, keep("juice"));
  const sparkd = useDialKit("Sparks", SPARKS, keep("sparks"));
  const bar = useDialKit("Bar", BAR, keep("bar"));
  const lockd = useDialKit("Lock", LOCK, keep("lock"));
  const typing = useDialKit("Typing", TYPING, keep("typing"));
  const snd = useDialKit("Sound", SOUND, keep("sound"));
  const demoRef = useRef(() => {});
  const clearRef = useRef(() => {});
  useDialKitController("Playback", PLAYBACK, {
    onAction: (a) => (a === "demo" ? demoRef.current() : a === "clear" && clearRef.current()),
  });
  useEffect(() => {
    const v = new URLSearchParams(location.search).get("v");
    if (VARIANTS.includes(v)) varCtl.setValue("pick", v);
  }, []);
  const pal = PALETTES[varCtl.values.pick] ?? PALETTES.heat;
  const tierOf = (k) => pal.tiers[Math.max(0, Math.min(4, k - 1))];

  // Everything the combo runner reads, kept fresh on every render so async steps see live dials.
  const live = useRef({});
  live.current = { combo, juice, sparkd, bar, lockd, snd, pal, reduce };

  const [showDials, setShowDials] = useState(false);
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.target.tagName === "INPUT") return;
      if (e.key === "d" || e.key === "D") setShowDials((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = pal.theme; }, [pal.theme]);

  // ---- Refs to the moving parts
  const stageRef = useRef(null);
  const pointsBox = useRef(null), pointsText = useRef(null);
  const multBox = useRef(null), multText = useRef(null);
  const totalBox = useRef(null), totalText = useRef(null);
  const barRef = useRef(null), fillRef = useRef(null), ghostRef = useRef(null);
  const lockRef = useRef(null), shackleRef = useRef(null);
  const fieldRef = useRef(null), inputRef = useRef(null);
  const fxRef = useRef(null), canvasRef = useRef(null), flashRef = useRef(null);
  const chipEls = useRef({});
  const sparks = useRef(null);
  useEffect(() => { sparks.current = createSparks(canvasRef.current); }, []);

  // ---- Counters: motion values that write straight into the DOM
  const mvPoints = useMotionValue(0), mvMult = useMotionValue(0), mvTotal = useMotionValue(0);
  const mvFill = useMotionValue(0), mvGhost = useMotionValue(0), mvGhostOp = useMotionValue(0), mvAura = useMotionValue(0);
  const mvShackle = useMotionValue(-5); // the lock's shackle: -5 is open (lifted), 0 is shut
  useMotionValueEvent(mvShackle, "change", (v) => { shackleRef.current.style.transform = `translateY(${v}px)`; });
  useMotionValueEvent(mvPoints, "change", (v) => { pointsText.current.textContent = Math.round(v); });
  useMotionValueEvent(mvMult, "change", (v) => { multText.current.textContent = Math.round(v); });
  useMotionValueEvent(mvTotal, "change", (v) => {
    totalText.current.textContent = Math.round(v);
    totalBox.current.dataset.zero = Math.round(v) === 0;
  });
  const setClip = (el, f) => { el.style.clipPath = `inset(0 ${(1 - Math.max(0, Math.min(1, f))) * 100}% 0 0 round 999px)`; };
  useMotionValueEvent(mvFill, "change", (v) => setClip(fillRef.current, v));
  useMotionValueEvent(mvGhost, "change", (v) => setClip(ghostRef.current, v));
  useMotionValueEvent(mvGhostOp, "change", (v) => { ghostRef.current.style.opacity = v; });
  useMotionValueEvent(mvAura, "change", (v) => { stageRef.current.style.setProperty("--aura", v); });
  useLayoutEffect(() => {
    setClip(fillRef.current, 0);
    setClip(ghostRef.current, 0);
    shackleRef.current.style.transform = "translateY(-5px)";
  }, []);

  // ---- Combo state
  const shown = useRef(new Map()); // rule id → the step it scored at (1-5)
  const queue = useRef([]);
  const running = useRef(false);
  const valueRef = useRef("");
  const lockedRef = useRef(false);
  const [chipTiers, setChipTiers] = useState({});
  const [locked, setLocked] = useState(false);
  const [level, setLevel] = useState(0);

  const sumPts = () => RULES.reduce((a, r) => a + (shown.current.has(r.id) ? r.pts : 0), 0);
  const fillFor = (total) => Math.pow(total / MAX, live.current.bar.curve);
  const pick = (cs) => cs[(Math.random() * cs.length) | 0];

  function shake(px) {
    const el = stageRef.current;
    if (!el || px <= 0 || live.current.reduce) return;
    const n = 9;
    const xs = [0], ys = [0], rs = [0];
    for (let i = 1; i < n; i++) {
      const d = px * Math.pow(1 - i / n, 1.6);
      xs.push((Math.random() * 2 - 1) * d);
      ys.push((Math.random() * 2 - 1) * d * 0.7);
      rs.push((Math.random() * 2 - 1) * d * 0.12);
    }
    xs.push(0); ys.push(0); rs.push(0);
    animate(el, { x: xs, y: ys, rotate: rs }, { duration: 0.26 + px / 140, ease: "linear" });
  }
  function punch(el, from, opts = {}) {
    if (!el || live.current.reduce) return;
    animate(el, { scale: [from, 1], rotate: [opts.rot ?? 0, 0] }, toMotion(live.current.juice.pop));
  }

  // Points fly from the chip to the points counter along a curve that bows outward.
  function fly(chip, text, color) {
    const { combo: c } = live.current;
    return new Promise((done) => {
      const a = center(chip), b = center(pointsBox.current);
      const side = a.x < innerWidth / 2 ? -1 : 1;
      const ctrl = { x: (a.x + b.x) / 2 + side * c.arc, y: (a.y + b.y) / 2 };
      const el = document.createElement("div");
      el.className = "floater";
      el.textContent = text;
      el.style.background = color;
      fxRef.current.appendChild(el);
      const place = (t) => {
        const u = 1 - t;
        const x = u * u * a.x + 2 * u * t * ctrl.x + t * t * b.x;
        const y = u * u * a.y + 2 * u * t * ctrl.y + t * t * b.y;
        const s = 0.55 + 0.75 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 0.7);
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s})`;
      };
      place(0);
      animate(0, 1, {
        duration: c.flight,
        ease: [0.5, 0, 0.25, 1],
        onUpdate: place,
        onComplete: () => { el.remove(); done(); },
      });
    });
  }

  function countTicks(seconds, k) {
    const { snd: s } = live.current;
    const n = Math.max(1, Math.floor(seconds / 0.05));
    for (let i = 0; i < n; i++) setTimeout(() => sound.play("count", s, k + i * 0.15), i * 50);
  }

  // Total, bar and glow, from whatever is met right now. Used by every step and every drop.
  function settleTotals(k, loud) {
    const { combo: c, juice: j, sparkd: sp, bar: b, pal: p, reduce: rm, snd: s } = live.current;
    const total = sumPts() * shown.current.size;
    const f = fillFor(total);
    if (!loud || rm) {
      animate(mvTotal, total, { duration: rm ? 0 : 0.25, ease: "easeOut" });
      animate(mvFill, f, { duration: rm ? 0 : 0.3, ease: [0.23, 1, 0.32, 1] });
      animate(mvAura, (j.glow * shown.current.size) / 5, { duration: 0.3 });
      return;
    }
    // The ghost jumps straight to the new fill and fades while the colour springs after it.
    mvGhost.set(f);
    animate(mvGhostOp, [b.ghost, 0], { duration: 0.5, ease: "easeOut" });
    animate(mvFill, f, toMotion(b.fill));
    animate(barRef.current, { scaleY: [1, b.squash, 1] }, { duration: 0.32, ease: [0.2, 0.9, 0.3, 1] });
    animate(mvTotal, total, { duration: c.totalCount, ease: [0.2, 0.7, 0.3, 1] });
    countTicks(c.totalCount, k);
    punch(totalBox.current, 1 + j.punch * k, { rot: (Math.random() < 0.5 ? -1 : 1) * k * 1.2 });
    const glow = (j.glow * k) / 5;
    animate(mvAura, [Math.min(1, glow + 0.45), glow], { duration: 0.8, ease: "easeOut" });
    shake(j.shake * Math.pow(j.shakeGrow, k - 1));
    sound.play("total", s, k);
    if (sp.on) {
      const r = barRef.current.getBoundingClientRect();
      sparks.current.burst({
        x: r.left + r.width * f, y: r.top + r.height / 2,
        n: Math.round(sp.count * Math.pow(sp.grow, k - 1)),
        colors: [p.tiers[k - 1], p.tiers[Math.min(4, k)], p.ink],
        speed: sp.speed, gravity: sp.gravity, life: sp.life, size: sp.size,
        dir: -Math.PI / 2 + 0.35, spread: Math.PI * 1.1,
      });
    }
  }

  function setLock(on, loud) {
    if (lockedRef.current === on) return;
    lockedRef.current = on;
    setLocked(on);
    const { lockd: l, sparkd: sp, pal: p, snd: s, reduce: rm } = live.current;
    if (!on) {
      animate(mvShackle, -5, { duration: rm ? 0 : 0.22, ease: [0.23, 1, 0.32, 1] });
      return;
    }
    animate(mvShackle, 0, rm ? { duration: 0 } : toMotion(l.slam));
    if (!loud || rm) return;
    punch(lockRef.current, 1.6, { rot: -14 });
    shake(l.shake);
    sound.play("lock", s, 5);
    animate(flashRef.current, { opacity: [l.flash, 0] }, { duration: 0.6, ease: "easeOut" });
    if (sp.on && l.burst > 0) {
      const c = center(lockRef.current);
      const fr = fieldRef.current.getBoundingClientRect();
      const colors = [...p.tiers, p.ink];
      sparks.current.burst({ x: c.x, y: c.y, n: Math.round(l.burst * 0.5), colors, speed: sp.speed * 1.4, gravity: sp.gravity, life: sp.life * 1.3, size: sp.size * 1.2, diamonds: 0.4 });
      sparks.current.burst({ x: fr.left + fr.width / 2, y: fr.top, n: Math.round(l.burst * 0.5), colors, speed: sp.speed * 1.1, gravity: sp.gravity, life: sp.life * 1.3, size: sp.size, spread: Math.PI * 0.9, diamonds: 0.4 });
    }
  }

  // One rule's combo. Returns once the next one may start; the rest of it plays on behind.
  async function score(rule) {
    const { combo: c, juice: j, pal: p, snd: s, reduce: rm } = live.current;
    shown.current.set(rule.id, shown.current.size + 1);
    const k = shown.current.size;
    setChipTiers((t) => ({ ...t, [rule.id]: k }));
    setLevel(k);
    sound.play("chip", s, k);
    const chip = chipEls.current[rule.id];
    if (rm) {
      mvPoints.set(sumPts()); mvMult.set(shown.current.size);
      settleTotals(k, false);
      if (shown.current.size === RULES.length) setLock(true, false);
      return;
    }
    animate(chip, { scale: [1, j.chipPop, 1], rotate: [0, k % 2 ? -5 : 5, 0] }, { duration: 0.36, ease: [0.2, 0.9, 0.3, 1] });
    const next = wait(c.stagger);
    (async () => {
      await wait(0.06);
      await fly(chip, `+${rule.pts}`, p.tiers[k - 1]);
      if (!shown.current.has(rule.id)) return; // dropped mid-flight
      animate(mvPoints, sumPts(), { duration: c.countUp, ease: "easeOut" });
      countTicks(c.countUp, k);
      punch(pointsBox.current, 1.35, { rot: -4 });
      await wait(c.multAfter);
      if (!shown.current.has(rule.id)) return;
      mvMult.set(shown.current.size);
      punch(multBox.current, j.slam, { rot: 10 });
      sound.play("mult", s, k);
      shake(j.shake * 0.5 * Math.pow(j.shakeGrow, k - 1));
      await wait(c.totalAfter);
      if (!shown.current.has(rule.id)) return;
      settleTotals(shown.current.size, true);
      if (shown.current.size === RULES.length) {
        await wait(0.12);
        if (shown.current.size === RULES.length) setLock(true, true);
      }
    })();
    await next;
  }

  // A rule that's no longer met leaves quietly: no flight, no shake, everything just drains.
  function drop(rule) {
    shown.current.delete(rule.id);
    // Close the gap so the remaining steps stay 1..n
    const order = [...shown.current.entries()].sort((a, b) => a[1] - b[1]);
    shown.current = new Map(order.map(([id], i) => [id, i + 1]));
    setChipTiers(Object.fromEntries(shown.current));
    setLevel(shown.current.size);
    sound.play("drop", live.current.snd, 1);
    animate(mvPoints, sumPts(), { duration: 0.22, ease: "easeOut" });
    mvMult.set(shown.current.size);
    settleTotals(shown.current.size, false);
    setLock(false);
  }

  async function pump() {
    if (running.current) return;
    running.current = true;
    while (queue.current.length) {
      const rule = queue.current.shift();
      if (!rule.test(valueRef.current) || shown.current.has(rule.id)) continue;
      await score(rule);
    }
    running.current = false;
  }

  function sync(v) {
    valueRef.current = v;
    for (const r of RULES) if (shown.current.has(r.id) && !r.test(v)) drop(r);
    queue.current = queue.current.filter((r) => r.test(v));
    for (const r of RULES) if (r.test(v) && !shown.current.has(r.id) && !queue.current.includes(r)) queue.current.push(r);
    pump();
  }

  // ---- The field
  const [value, setValue] = useState("");
  const [peek, setPeek] = useState(-1);
  const [reveal, setReveal] = useState(false);
  const [sel, setSel] = useState({ start: 0, end: 0 });
  const [focused, setFocused] = useState(false);
  const [scroll, setScroll] = useState(0);
  const [spacing, setSpacing] = useState(0);
  const peekTimer = useRef(0);
  useEffect(() => setReveal(typing.reveal), [typing.reveal]);

  // The native input stays in the page for typing, selection, password managers and screen readers,
  // with its text and caret invisible. Its monospace advance plus letter-spacing equals one cell, so
  // the drawn characters line up with wherever the real caret and selection are.
  useLayoutEffect(() => {
    const measure = () => {
      const cs = getComputedStyle(inputRef.current);
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      setSpacing(typing.cell - ctx.measureText("0").width);
    };
    measure();
    document.fonts?.ready.then(measure);
  }, [typing.cell]);

  const readSel = () => {
    const el = inputRef.current;
    setSel({ start: el.selectionStart ?? 0, end: el.selectionEnd ?? 0 });
    setScroll(el.scrollLeft);
  };
  // typed: from the keyboard (plays a key tick). at: where the newest character went, for the peek.
  function change(v, typed, at = v.length - 1) {
    const prev = valueRef.current;
    setValue(v);
    sync(v);
    if (typed && v.length > prev.length) {
      setPeek(at);
      clearTimeout(peekTimer.current);
      peekTimer.current = setTimeout(() => setPeek(-1), typing.peek * 1000);
    } else setPeek(-1);
    if (typed) sound.play("key", snd);
    requestAnimationFrame(readSel);
  }

  // Playback: type the demo password at a human pace, or clear the field.
  const demoTimers = useRef([]);
  demoRef.current = () => {
    demoTimers.current.forEach(clearTimeout);
    sound.unlock();
    change("", false);
    inputRef.current.focus();
    let t = 0.5;
    [...DEMO].forEach((ch, i) => {
      t += i === 1 || i === 8 || i === 9 ? 0.9 : 0.11 + Math.random() * 0.06;
      demoTimers.current.push(setTimeout(() => change(DEMO.slice(0, i + 1), true), t * 1000));
    });
  };
  clearRef.current = () => { demoTimers.current.forEach(clearTimeout); change("", false); };

  const crack = crackTime(value);
  const caretX = sel.start * typing.cell - scroll;
  const accent = level ? tierOf(level) : pal.muted;

  return (
    <main
      className="page"
      style={{
        "--bg": pal.bg, "--ink": pal.ink, "--muted": pal.muted, "--well": pal.well, "--on": pal.on, "--ghost": pal.ghost,
        "--accent": accent, "--top": pal.tiers[4],
        "--heat": `linear-gradient(90deg, ${pal.tiers.join(", ")})`,
        "--cell": `${typing.cell}px`, "--bar-h": `${bar.height}px`,
      }}
    >
      <div className="flash" ref={flashRef} aria-hidden="true" />
      <div className="combo" ref={stageRef}>
        <div className="aura" aria-hidden="true" />
        <div className="score" aria-hidden="true">
          <div className="row">
            <span className="box points" ref={pointsBox}><span ref={pointsText}>0</span></span>
            <span className="times">×</span>
            <span className="box mult" ref={multBox}><span ref={multText}>0</span></span>
          </div>
          <span className="total" ref={totalBox} data-zero="true"><span ref={totalText}>0</span></span>
        </div>

        <div className="field" ref={fieldRef} data-locked={locked} data-focused={focused}>
          <svg className="lock" ref={lockRef} width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <g ref={shackleRef}>
              <path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </g>
            <rect x="5" y="10.5" width="14" height="10.5" rx="3" fill="currentColor" />
          </svg>
          <input
            ref={inputRef}
            type={reveal ? "text" : "password"}
            aria-label="Password"
            aria-describedby="rules-status"
            autoComplete="new-password"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={value}
            style={{ letterSpacing: `${spacing}px` }}
            onChange={(e) => { sound.unlock(); change(e.target.value, true, (e.target.selectionStart ?? e.target.value.length) - 1); }}
            onSelect={readSel}
            onScroll={readSel}
            onKeyUp={readSel}
            onFocus={() => { setFocused(true); readSel(); }}
            onBlur={() => setFocused(false)}
          />
          <div className="glyphs" aria-hidden="true">
            {value ? (
              <div className="run" style={{ transform: `translateX(${-scroll}px)` }}>
                {[...value].map((ch, i) => (
                  <span key={i} className="g" data-show={reveal || i === peek}>
                    <span className="ch">{ch === " " ? " " : ch}</span>
                    <span className="dot" />
                  </span>
                ))}
              </div>
            ) : (
              <span className="placeholder">Make a password</span>
            )}
            {focused && sel.start === sel.end && (
              <span key={value.length + ":" + sel.start} className="caret" style={{ transform: `translateX(${caretX}px)` }} />
            )}
          </div>
          <button
            type="button"
            className="eye"
            aria-label={reveal ? "Hide password" : "Show password"}
            aria-pressed={reveal}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setReveal((r) => !r)}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" />
              <circle cx="12" cy="12" r="3" />
              {!reveal && <path d="M4 20 20 4" />}
            </svg>
          </button>
        </div>

        <div className="meter">
          <div className="bar" ref={barRef}>
            <div className="fill" ref={fillRef} />
            <div className="ghost" ref={ghostRef} />
          </div>
          <p className="crack">{crack && <>Cracked in <b>{crack}</b></>}</p>
        </div>

        <ul className="rules">
          {RULES.map((r) => {
            const k = chipTiers[r.id] ?? 0;
            return (
              <li
                key={r.id}
                ref={(el) => (chipEls.current[r.id] = el)}
                className="chip"
                data-on={k > 0}
                style={k ? { "--c": tierOf(k) } : undefined}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <circle className="ring" cx="8" cy="8" r="6.25" />
                  <path className="tick" d="M4.8 8.3 7 10.4l4.2-4.6" />
                </svg>
                <span>{r.label}</span>
                <span className="sr-only">{k ? ", met" : ", not met"}</span>
              </li>
            );
          })}
        </ul>
        <p id="rules-status" className="sr-only" aria-live="polite">
          {level} of {RULES.length} rules met{locked ? ". Strong password." : ""}
        </p>
      </div>
      <div className="fx" ref={fxRef} aria-hidden="true" />
      <canvas className="sparks" ref={canvasRef} aria-hidden="true" />
      {CLIP ? <FakeCursor /> : showDials && <DialRoot productionEnabled position="bottom-left" defaultOpen />}
    </main>
  );
}

// Only for recording the clip: headless browsers draw no cursor.
function FakeCursor() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const move = (e) => { el.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; el.style.opacity = 1; };
    const down = () => el.classList.add("down");
    const up = () => el.classList.remove("down");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
    };
  }, []);
  return (
    <div ref={ref} className="fake-cursor" aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 24 24">
        <path d="M5 3l14 7.5-6.2 1.7L10 18.5z" fill="#111" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
