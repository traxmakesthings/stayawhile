import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate, useMotionValue, useReducedMotion } from "motion/react";
import { cubicBezier, spring } from "motion";
import { DialRoot, useDialKit, useDialKitController } from "dialkit";

const CLIP = /clip/.test(location.hash + location.search);

// ---- DialKit panels -------------------------------------------------------

// Three readings of "the track rotates around the thumb". All three end in the same place:
// the thumb never moves, and the track ends up on its other side.
//   swing: the pill turns 180° in the page's plane, pivoting on the thumb's centre (the literal reading)
//   flip:  the pill turns 180° in depth, around an upright axis through the thumb
//   slide: the pill slides underneath the thumb, like a tread
const MOTION = {
  reading: { type: "select", options: ["swing", "flip", "slide"], default: "swing" },
  // Which way the track turns, on screen, for each toggle. Swing and flip only.
  // Both the same: it keeps going round. Opposite: it turns back the way it came.
  // Anticlockwise on "on" sends the pill up and over the thumb.
  turnOn: { type: "select", options: ["anticlockwise", "clockwise"], default: "anticlockwise" },
  turnOff: { type: "select", options: ["anticlockwise", "clockwise"], default: "anticlockwise" },
  turn: { type: "spring", visualDuration: 0.55, bounce: 0.18 }, // the turn itself; a spring keeps its speed if you toggle mid-turn
  depth: [520, 200, 1600, 10], // flip only: perspective in px, lower is more dramatic
};
// When the track takes on the brand colour during the turn.
const COLOUR = {
  brand: { type: "color", default: "#2dd4bf" },
  offFill: [0.16, 0, 0.5, 0.01], // the off track: a grey wash, so it works on light and dark
  at: [0.5, 0, 1, 0.01], // point in the turn where the colour is half changed
  blend: [0.5, 0.02, 1, 0.01], // how much of the turn the change is spread over
};
const SHAPE = {
  scale: [4, 1, 8, 0.1], // everything below is in iOS points, times this
  length: [51, 36, 80, 1],
  height: [31, 20, 44, 1],
  inset: [2, 0, 6, 0.5], // gap between the thumb and the track's edge
};
const THUMB = {
  shadow: [1, 0, 2.5, 0.05], // 1 is the iOS thumb shadow
  press: [0.94, 0.8, 1, 0.01], // thumb scale while pressed
};
// Easter egg: toggle fast enough and the track spins up like a rotor, the switch lifts off the top
// of the screen, and a fresh one slides up from the bottom into the same spot.
const HELI = {
  clicks: [6, 3, 12, 1], // toggles that count as spamming...
  within: [1.4, 0.4, 3, 0.05], // ...inside this many seconds
  speed: [5, 1, 14, 0.5], // top rotor speed, turns per second
  spinUp: [1.1, 0.2, 3, 0.05], // seconds to reach top speed
  liftAt: [0.6, 0, 1, 0.01], // point in the spin-up where it leaves the ground
  fly: [1, 0.3, 3, 0.05], // seconds from lift-off to gone; it speeds up as it climbs
  drift: [70, -300, 300, 1], // sideways drift on the way up, px
  lean: [-8, -30, 30, 1], // degrees it leans into the drift, in the screen's plane
  trackFade: [1, 0, 1, 0.01], // how solid the track stays at full speed; 1 never fades
  arriveAt: [0.35, 0, 1, 0.01], // point in the climb where the new switch starts up from the bottom
  arrive: { type: "spring", visualDuration: 0.7, bounce: 0.12 },
};
// When it takes off, the switch tips back in 3D so the thumb faces up like a rotor hub,
// and the track spins flat around it like blades seen from a little above.
const TILT = {
  on: true,
  tiltX: [64, -90, 90, 1], // tips the top edge away from you; 90 lies flat, thumb straight up
  tiltY: [0, -90, 90, 1], // turns it about the upright axis
  rotateZ: [0, -180, 180, 1], // spins the whole switch in its own plane before tipping
  perspective: [900, 200, 3000, 10], // lower is more dramatic
  tiltIn: [0.5, 0.05, 2, 0.05], // seconds from flat to tipped, from the first spin
  trackDepth: [4, 0, 16, 0.5], // thickness of the track in iOS points; grows in as it tips
  thumbDepth: [7, 0, 24, 0.5], // height of the thumb above the track, in iOS points
  edgeShade: [0.32, 0, 1, 0.01], // how dark the side walls get toward the bottom
  arriveTilted: false, // the new switch also comes in tipped, and flattens as it lands
  tiltOut: [0.6, 0.05, 2, 0.05], // seconds for the new switch to flatten, from when it starts up
};
// Cartoon swooshes around the rotor while it spins: a set of hand-drawn arcs nested in rings around
// the thumb, like the ripples in a comic-book spin. They boil (redraw with a new wobble a few times
// a second, like animation drawn on paper) and fade in with the spin.
const DOODLE = {
  on: true,
  rings: [3, 1, 6, 1], // concentric arcs in each set
  radius: [1.08, 0.7, 1.6, 0.01], // innermost ring, as a multiple of the blade's reach
  spacing: [0.16, 0.04, 0.5, 0.01], // gap between rings, as a multiple of the blade's reach
  stagger: [10, -45, 45, 1], // degrees each outer ring starts behind the one inside it
  length: [70, 15, 160, 1], // degrees each arc sweeps
  sets: [1, 1, 4, 1], // groups of rings spaced evenly round the switch
  stroke: [3.5, 1, 10, 0.25], // line width, px
  wobble: [0.5, 0, 2, 0.05], // how shaky the hand is
  boil: [10, 0, 24, 1], // redraws per second; 0 holds one drawing
  turn: [120, -720, 720, 5], // how fast they drift round with the spin, degrees per second
  ink: { type: "color", default: "#171717" },
};
// Freeze the whole sequence and drag through it. Pause, then Fly now, to inspect it from the start.
const PLAYBACK = {
  pause: false,
  scrub: [0, 0, 1, 0.001], // while paused: 0 is the first spin, 1 is the new switch settled
  launch: { type: "action", label: "Fly now" },
};
const PAGE = {
  theme: { type: "select", options: ["light", "dark"], default: "light" },
};

// DialKit hands back { type: "easing" | "spring", ... }; motion wants its own shape.
function toMotion(t, reduce) {
  if (reduce) return { duration: 0 };
  if (t?.type === "spring") {
    const { type, ...rest } = t;
    return { type: "spring", ...rest };
  }
  return t ? { duration: t.duration, ease: t.ease } : { duration: 0.4 };
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => {
  const t = clamp01((v - a) / Math.max(0.0001, b - a));
  return t * t * (3 - 2 * t);
};

// ---- App ------------------------------------------------------------------

export default function App() {
  const reduce = useReducedMotion();
  const mo = useDialKit("Motion", MOTION);
  const col = useDialKit("Colour", COLOUR);
  const shape = useDialKit("Shape", SHAPE);
  const thumb = useDialKit("Thumb", THUMB);
  const page = useDialKit("Page", PAGE);
  const launchRef = useRef(() => {});
  const heli = useDialKit("Helicopter", HELI);
  const tilt = useDialKit("3D", TILT);
  const doodle = useDialKit("Doodles", DOODLE);
  const playCtl = useDialKitController("Playback", PLAYBACK, { onAction: (path) => path === "launch" && launchRef.current() });
  const play = playCtl.values;

  const [on, setOn] = useState(false);
  const [showDials, setShowDials] = useState(false);
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "d" || e.key === "D") setShowDials((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = page.theme;
  }, [page.theme]);

  // Two values move together on one transition: the turn in degrees, and how "on" the switch is (0 to 1).
  const angle = useMotionValue(0);
  const p = useMotionValue(0);
  const target = useRef(0);
  const sign = (d) => (d === "clockwise" ? 1 : -1); // CSS rotate: negative is anticlockwise on screen

  // Each toggle adds half a turn in that toggle's direction, from wherever the last one was headed,
  // so toggling mid-turn carries on smoothly.
  const busy = useRef(false); // while a switch is flying off or the new one is arriving
  const clicks = useRef([]);
  const toggle = () => {
    if (busy.current) return;
    const nowS = performance.now() / 1000;
    clicks.current = [...clicks.current.filter((t) => nowS - t < heli.within), nowS];
    if (!reduce && clicks.current.length >= heli.clicks) {
      clicks.current = [];
      launch();
      return;
    }
    const next = !on;
    setOn(next);
    target.current += 180 * sign(next ? mo.turnOn : mo.turnOff);
    const t = toMotion(mo.turn, reduce);
    animate(angle, target.current, t);
    animate(p, next ? 1 : 0, t);
  };

  // Changing the reading or a direction snaps the track to where it should rest.
  useEffect(() => {
    target.current = on ? 180 * sign(mo.turnOn) : 0;
    angle.jump(target.current);
    p.jump(on ? 1 : 0);
  }, [mo.reading, mo.turnOn, mo.turnOff]);

  const S = shape.scale;
  const W = shape.length * S;
  const H = Math.min(shape.height, shape.length) * S;
  const inset = Math.min(shape.inset, shape.height / 2 - 4) * S;
  const D = H - inset * 2;
  const travel = W - H; // how far the thumb's centre sits from the track's other end cap

  // Paint straight onto the elements, outside React's render, on every frame of the turn and
  // whenever a dial changes. The latest dial values are read from a ref, so nothing goes stale.
  const trackRef = useRef(null);
  const onRef = useRef(null);
  const cfg = useRef();
  cfg.current = { reading: mo.reading, depth: mo.depth, travel, at: col.at, blend: col.blend };
  const paint = () => {
    const c = cfg.current, a = angle.get(), v = p.get();
    if (!trackRef.current) return;
    trackRef.current.style.transform =
      c.reading === "slide" ? `translateX(${-c.travel * v}px)`
      : c.reading === "flip" ? `perspective(${c.depth}px) rotateY(${-a}deg)`
      : `rotate(${a}deg)`;
    onRef.current.style.opacity = smoothstep(c.at - c.blend / 2, c.at + c.blend / 2, clamp01(v));
  };
  useLayoutEffect(paint);
  useEffect(() => {
    const offA = angle.on("change", paint);
    const offP = p.on("change", paint);
    return () => { offA(); offP(); };
  }, []);

  // The take-off runs on one clock, so it can be paused and scrubbed: the old switch spins up, tips
  // back and climbs away, while the new one comes up from below the screen and settles in place.
  const stageRef = useRef(null);
  const rigRef = useRef(null);
  const btnRef = useRef(null);
  const [flyer, setFlyer] = useState(null); // the switch on its way out
  const seq = useRef(null); // { t, total, ... } while a take-off runs
  const live = useRef();
  live.current = { heli, tilt, play, doodle };

  // Pausing grabs the current moment into the scrub slider, so nothing jumps.
  useEffect(() => {
    if (play.pause && seq.current) playCtl.setValue("scrub", Math.min(1, seq.current.t / seq.current.total));
  }, [play.pause]);

  const launch = () => {
    if (busy.current || reduce) return;
    busy.current = true;
    angle.stop(); p.stop();
    const h = live.current.heli;
    const top = stageRef.current.getBoundingClientRect().top;
    const below = window.innerHeight - top + 24; // where the new switch waits
    const arriveStart = h.spinUp * h.liftAt + h.fly * h.arriveAt;
    const flyEnd = h.spinUp * h.liftAt + h.fly;
    const arrive = arrivalCurve(h.arrive, below);
    seq.current = { t: 0, below, arriveStart, flyEnd, arrive, total: Math.max(flyEnd, arriveStart + arrive.duration) };
    // Hand the switch, as it looks right now, to a copy that does the flying...
    setFlyer({ id: performance.now(), angle: angle.get(), fill: onRef.current ? Number(onRef.current.style.opacity) || 0 : 0, dir: sign(mo.turnOn) });
    // ...and park the real one, reset to off, just below the bottom of the screen.
    setOn(false);
    target.current = 0;
    angle.jump(0); p.jump(0);
    rigRef.current.style.transform = `translateY(${below}px)`;

    let last = performance.now();
    const step = (now) => {
      const sq = seq.current, { tilt: tl, play: pl } = live.current;
      const dt = (now - last) / 1000;
      last = now;
      sq.t = pl.pause ? pl.scrub * sq.total : sq.t + dt;
      // The new switch: its own spring (or easing) from below the screen, starting at arriveStart.
      const at = sq.t - sq.arriveStart;
      const y = at <= 0 ? sq.below : sq.arrive.at(at);
      rigRef.current.style.transform = `translateY(${y}px)`;
      const k = tl.on && tl.arriveTilted ? 1 - smoothstep(0, 1, Math.max(0, at) / tl.tiltOut) : 0;
      btnRef.current.style.transform = k > 0.0005 ? tilt3d(tl, k) : "";
      if (!pl.pause && sq.t >= sq.total) {
        rigRef.current.style.transform = "";
        btnRef.current.style.transform = "";
        seq.current = null;
        setFlyer(null);
        busy.current = false;
        return;
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  launchRef.current = launch;

  return (
    <main
      className="page"
      style={{
        "--brand": col.brand,
        "--off": col.offFill,
        "--thumb-shadow": thumb.shadow,
        "--press": thumb.press,
      }}
    >
      <div className="stage" ref={stageRef} style={{ width: W * 2 - H, height: H }}>
      <div className="rig" ref={rigRef}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Switch"
        className="switch"
        ref={btnRef}
        onClick={toggle}
        style={{ width: W * 2 - H, height: H, transformOrigin: `${travel + H / 2}px 50%` }}
      >
        <span
          ref={trackRef}
          className="track"
          aria-hidden="true"
          style={{ width: W, height: H, left: travel, borderRadius: H / 2, transformOrigin: `${H / 2}px 50%` }}
        >
          <span ref={onRef} className="track-on" />
        </span>
        <span className="thumb" aria-hidden="true" style={{ width: D, height: D, left: travel + inset, top: inset, "--s": S }} />
      </button>
      </div>
      {flyer && (
        <Flyer
          key={flyer.id}
          {...flyer}
          geo={{ W, H, D, inset, travel, S }}
          seq={seq}
          live={live}
        />
      )}
      </div>
      {CLIP ? <FakeCursor /> : showDials && <DialRoot productionEnabled position="bottom-left" defaultOpen />}
    </main>
  );
}

// The 3D pose, k of the way from flat (0) to fully tipped (1). Origin is the thumb's centre.
function tilt3d(tl, k, withPerspective = true) {
  return `${withPerspective ? `perspective(${tl.perspective}px) ` : ""}rotateX(${tl.tiltX * k}deg) rotateY(${tl.tiltY * k}deg) rotateZ(${tl.rotateZ * k}deg)`;
}

// Solid depth is a stack of thin copies of the shape, each a little further along z and a little
// darker, so the side wall reads as a lit edge. One slice per ~1.2px of depth.
const SLICE = 1.2;

// A small seeded random, so each boil frame draws the same wobble when scrubbed back to it.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// One wobbly arc around (cx, cy): the radius drifts on a smooth random curve, the ends taper in a
// little and overshoot, like a quick pen stroke.
function doodleArc(rand, cx, cy, r, a0, sweep, wobble) {
  const n = 18;
  const k1 = rand() * 6.28, k2 = rand() * 6.28, amp = wobble * r * 0.06;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const a = ((a0 + sweep * u) * Math.PI) / 180;
    const rr = r + amp * (Math.sin(u * 5 + k1) + 0.6 * Math.sin(u * 11 + k2)) - r * 0.04 * u * u;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return "M" + pts.join(" L");
}
const slices = (depthPx) => {
  const n = Math.min(48, Math.ceil(depthPx / SLICE));
  return Array.from({ length: n }, (_, i) => ({ i, f: (i + 1) / n }));
};

// Where the new switch is, at seconds into its arrival: the Arrive dial as a spring or an easing,
// sampled directly so it can be scrubbed.
function arrivalCurve(t, from) {
  if (t?.type === "spring") {
    const { type, ...rest } = t;
    const gen = spring({ keyframes: [from, 0], ...rest });
    let d = 0;
    while (d < 10000 && !gen.next(d).done) d += 16;
    return { duration: d / 1000, at: (s) => (s * 1000 >= d ? 0 : gen.next(s * 1000).value) };
  }
  const dur = t?.duration ?? 0.6;
  const ease = t?.ease ? cubicBezier(...t.ease) : (v) => 1 - Math.pow(1 - v, 3);
  return { duration: dur, at: (s) => from * (1 - ease(clamp01(s / dur))) };
}

// How far the track has turned after t seconds, with the spin easing up to top speed over spinUp.
// Worked out in closed form (the integral of smoothstep), so any moment can be shown directly.
function spunBy(t, h) {
  const T = h.spinUp, w = h.speed * 360;
  if (t <= 0) return 0;
  if (t < T) { const u = t / T; return w * T * (u * u * u - (u * u * u * u) / 2); }
  return w * (T / 2 + (t - T));
}

// The switch on its way out: the track spins up around the thumb like a rotor while the switch
// tips back in 3D so the thumb faces up, then the whole thing climbs, drifts and leans off the top.
// It draws whatever moment the shared clock says, so pause and scrub work.
function Flyer({ angle: a0, fill, dir, geo, seq, live }) {
  const { W, H, D, inset, travel, S } = geo;
  const R = W - H / 2; // from the thumb's centre to the track's far tip
  const rig = useRef(null), pose = useRef(null), track = useRef(null), face = useRef(null), doodles = useRef(null);
  const reach = R * 1.7; // half-size of the doodle canvas; wider rings spill past it, which is fine
  const tl0 = live.current.tilt;
  // Slice counts are fixed for one flight; the depth they spread over follows the dials live.
  const [trackSl] = useState(() => slices(tl0.trackDepth * S));
  const [thumbSl] = useState(() => slices(tl0.thumbDepth * S));
  useLayoutEffect(() => {
    const top = rig.current.getBoundingClientRect().top;
    const climb = top + H / 2 + R + 80; // far enough that the tip of the blade clears the top
    // Doodles redraw only when the boil frame changes, so they hold still between drawings.
    let lastKey = "";
    const drawDoodles = (t, spin) => {
      const dd = live.current.doodle, svg = doodles.current;
      if (!dd.on || spin < 0.02) { svg.style.opacity = 0; return; }
      svg.style.opacity = smoothstep(0.15, 0.7, spin);
      const frameNo = dd.boil > 0 ? Math.floor(t * dd.boil) : 0;
      const drift = dir * dd.turn * t;
      const key = `${frameNo}|${Math.round(drift / 2)}|${dd.rings}|${dd.radius}|${dd.spacing}|${dd.stagger}|${dd.sets}|${dd.stroke}|${dd.wobble}|${dd.length}|${dd.ink}`;
      if (key === lastKey) return;
      lastKey = key;
      const rand = rng(frameNo * 7919 + 13);
      let d = "";
      for (let g = 0; g < dd.sets; g++) {
        const base = drift + (360 / dd.sets) * g + (rand() - 0.5) * 8;
        for (let j = 0; j < dd.rings; j++) {
          // Same centre as the track, each ring a step further out. A little jitter keeps the hand
          // feel, but stays well inside the gap so neighbouring rings never touch.
          const r = R * (dd.radius + dd.spacing * (j + (rand() - 0.5) * 0.2));
          const start = base - dir * dd.stagger * j + (rand() - 0.5) * 6;
          // Sweep against the spin, so each arc trails behind where the blade is heading.
          d += doodleArc(rand, reach, reach, r, start, -dir * dd.length * (0.9 + rand() * 0.2), dd.wobble) + " ";
        }
      }
      const path = svg.firstChild;
      path.setAttribute("d", d);
      path.setAttribute("stroke", dd.ink);
      path.setAttribute("stroke-width", dd.stroke);
    };
    const shadow0 = parseFloat(getComputedStyle(face.current).getPropertyValue("--thumb-shadow")) || 1;
    let raf;
    const draw = () => {
      const sq = seq.current;
      if (!sq) return;
      const { heli: h, tilt: tl } = live.current;
      const t = sq.t;
      const spin = smoothstep(0, 1, t / h.spinUp);
      const k = tl.on ? smoothstep(0, 1, t / tl.tiltIn) : 0;
      track.current.style.transform = `rotate(${a0 + dir * spunBy(t, h)}deg)`;
      const P = pose.current.style;
      P.setProperty("--fade", 1 - (1 - h.trackFade) * spin);
      P.setProperty("--track-z", (tl.trackDepth * S * k) / Math.max(1, trackSl.length));
      P.setProperty("--thumb-z", (tl.thumbDepth * S * k) / Math.max(1, thumbSl.length));
      P.setProperty("--shade", tl.edgeShade * 100 + "%");
      P.transform = tl.on ? tilt3d(tl, k, false) : "";
      // Its drop shadow belongs to the flat switch; it dissolves as the thumb gains real height.
      face.current.style.setProperty("--thumb-shadow", shadow0 * (1 - k));
      drawDoodles(t, spin);
      const lt = clamp01((t - h.spinUp * h.liftAt) / h.fly);
      const e = lt * lt; // lifts off gently, then accelerates away
      const r = rig.current.style;
      r.transform = `translate(${h.drift * e}px, ${-climb * e}px) rotate(${h.lean * Math.min(1, lt * 2.5)}deg)`;
      r.perspective = `${tl.perspective}px`;
      r.visibility = t >= sq.flyEnd ? "hidden" : "";
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);
  const origin = `${travel + H / 2}px 50%`;
  const trackBase = fill > 0.5 ? "var(--brand)" : "var(--off-solid)";
  return (
    <div className="rig flyer" ref={rig} aria-hidden="true" style={{ transformOrigin: origin, perspectiveOrigin: origin }}>
      <div className="pose" ref={pose} style={{ transformOrigin: origin }}>
        <div
          ref={track}
          className="solid"
          style={{ width: W, height: H, left: travel, top: 0, transformOrigin: `${H / 2}px 50%`, transform: `rotate(${a0}deg)` }}
        >
          {trackSl.map(({ i, f }) => (
            <span
              key={i}
              className="slab"
              style={{ borderRadius: H / 2, "--n": i + 1, "--base": trackBase, "--f": f }}
            />
          ))}
          <span className="slab top track-face" style={{ borderRadius: H / 2 }}>
            <span className="track-on" style={{ opacity: fill }} />
          </span>
        </div>
        <svg
          ref={doodles}
          className="doodles"
          width={reach * 2}
          height={reach * 2}
          viewBox={`0 0 ${reach * 2} ${reach * 2}`}
          style={{ left: travel + H / 2 - reach, top: H / 2 - reach, opacity: 0 }}
        >
          <path fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="solid thumb-solid" style={{ width: D, height: D, left: travel + inset, top: inset }}>
          {thumbSl.map(({ i, f }) => (
            <span key={i} className="slab rise" style={{ "--n": i + 0.5, "--base": "var(--thumb)", "--f": 1 - f }} />
          ))}
          <span ref={face} className="thumb face" style={{ "--n": thumbSl.length, "--s": S }} />
        </div>
      </div>
    </div>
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
