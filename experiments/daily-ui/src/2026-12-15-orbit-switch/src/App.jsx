import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate, useMotionValue, useReducedMotion } from "motion/react";
import { cubicBezier, spring } from "motion";
import { DialRoot, useDialKit, useDialKitController } from "dialkit";
import { createSound } from "./sound.js";

const CLIP = /clip/.test(location.hash + location.search);
const sound = createSound();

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
  clicks: [12, 3, 16, 1], // toggles that count as spamming...
  within: [3, 0.4, 4, 0.05], // ...inside this many seconds
  speed: [9, 1, 14, 0.5], // top rotor speed, turns per second
  spinUp: [0.2, 0.1, 3, 0.05], // seconds to reach top speed
  liftAt: [0.1, 0, 1, 0.01], // point in the spin-up where it leaves the ground
  fly: [1.5, 0.3, 3, 0.05], // seconds from lift-off to gone; it speeds up as it climbs
  drift: [152, -300, 300, 1], // sideways drift on the way up, px
  lean: [-8, -30, 30, 1], // degrees it leans into the drift, in the screen's plane
  trackFade: [1, 0, 1, 0.01], // how solid the track stays at full speed; 1 never fades
  arriveAt: [0.75, 0, 1, 0.01], // point in the climb where the new switch starts up from the bottom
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
  trackDepth: [1.5, 0, 16, 0.5], // thickness of the track in iOS points; grows in as it tips
  thumbDepth: [2, 0, 24, 0.5], // height of the thumb above the track, in iOS points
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
// Sound, all made in the browser. Nothing plays until the first tap or key press.
//   click: the switch itself, on and off
//   rotor: what the clicks turn into when you spam it; its chop follows the track's real spin
const SOUND = {
  on: true,
  volume: [0.6, 0, 1, 0.01],
  click: {
    pitch: [1800, 400, 5000, 10], // Hz of the tock under the snap
    body: [0.5, 0, 1, 0.01], // 0 all snap, 1 all tock
    decay: [40, 5, 200, 1], // ms
    off: [0.85, 0.5, 1.2, 0.01], // the off click's pitch, as a share of the on click's
    land: true, // a soft click when a switch settles back into its spot
  },
  rotor: {
    volume: [0.7, 0, 1, 0.01],
    chops: [2, 1, 6, 1], // blade passes per turn of the track (it has two ends)
    depth: [0.85, 0, 1, 0.01], // how hard each pass chops the air
    sharp: [3, 1, 8, 0.1], // how short each chop is
    tone: [900, 150, 4000, 10], // Hz; higher is brighter and more whooshy
    thump: [0.6, 0, 1, 0.01], // low beat under each pass
    whine: [0.3, 0, 1, 0.01], // turbine tone that rises with the spin
    crossfade: [0.35, 0, 2, 0.01], // seconds for the clicks to give way to the rotor
    fadeOut: [0.6, 0, 1, 0.01], // last share of the flight it fades over
    muffle: [0.7, 0, 1, 0.01], // how much duller it gets as it goes away
  },
};
const PAGE = {
  theme: { type: "select", options: ["light", "dark"], default: "light" },
};
// Words printed on the thumb. They sit on its face, so they ride along on the flying switch too.
const LABEL = {
  text: "do not spam",
  font: { type: "select", options: ["rounded", "sans", "serif", "mono", "hand"], default: "rounded" },
  size: [18, 6, 48, 0.5], // px
  weight: [700, 100, 900, 100],
  tracking: [0, -0.1, 0.3, 0.005], // letter spacing, em
  leading: [1, 0.7, 1.6, 0.01], // line height
  width: [0.8, 0.3, 1.5, 0.01], // how wide a line can run before it wraps, as a share of the thumb
  colour: { type: "color", default: "#171717" },
  x: [0, -80, 80, 0.5], // offset from the thumb's centre, px
  y: [0, -80, 80, 0.5],
  rotate: [0, -180, 180, 1], // degrees
  scale: [1, 0.2, 3, 0.01],
};
const FONTS = {
  rounded: 'ui-rounded, "SF Pro Rounded", "Nunito", system-ui, sans-serif',
  sans: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
  serif: 'ui-serif, "New York", Georgia, serif',
  mono: 'ui-monospace, "SF Mono", Menlo, monospace',
  hand: '"Marker Felt", "Chalkboard SE", "Comic Sans MS", cursive',
};

// Five takes on the switch and the way it leaves when you spam it. Picking one also sets the
// Motion panel's reading and turn directions to suit it; tune them from there afterwards.
//   helicopter  swing; spins up like a rotor, tips back so the thumb faces up, climbs off the top
//   seed        swing that turns back; spins like a maple seed and sways down off the bottom
//   boomerang   swing that keeps going round; thrown out in a wide loop, comes back to its spot
//   coin        flip; tossed end over end off the top, falls back and wobbles flat
//   zip         slide; winds up, squashes, and dashes off sideways; a new one skids in
const VARIANTS = ["helicopter", "seed", "boomerang", "coin", "zip"];
const VARIANT_MOTION = {
  helicopter: { reading: "swing", turnOn: "anticlockwise", turnOff: "anticlockwise" },
  seed: { reading: "swing", turnOn: "anticlockwise", turnOff: "clockwise" },
  boomerang: { reading: "swing", turnOn: "clockwise", turnOff: "clockwise" },
  coin: { reading: "flip", turnOn: "anticlockwise", turnOff: "anticlockwise" },
  zip: { reading: "slide", turnOn: "anticlockwise", turnOff: "anticlockwise" },
};
const VARIATION = {
  pick: { type: "select", options: VARIANTS, default: "helicopter" },
  // Helicopter uses the Helicopter panel. The others have their own folder here.
  seed: {
    _collapsed: true,
    speed: [6, 1, 14, 0.5], // turns per second at full spin
    spinUp: [0.3, 0.1, 2, 0.05], // seconds to full spin
    liftAt: [0.4, 0, 1, 0.01], // point in the spin-up where it starts to fall
    fall: [1.8, 0.5, 4, 0.05], // seconds to fall off the bottom
    drag: [0.4, 0.05, 1.5, 0.05], // how long it takes to reach its falling speed
    sway: [90, 0, 300, 1], // side-to-side swing as it falls, px
    period: [1.2, 0.3, 3, 0.05], // seconds per swing
    lean: [16, 0, 45, 1], // degrees it banks into each swing
    arriveAt: [0.55, 0, 1, 0.01], // point in the fall where the new one drops in from the top
    arrive: { type: "spring", visualDuration: 0.65, bounce: 0.3 },
  },
  boomerang: {
    _collapsed: true,
    side: { type: "select", options: ["right", "left"], default: "right" },
    time: [2.4, 0.8, 5, 0.05], // seconds out and back
    reach: [1.15, 0.6, 2, 0.01], // how far out, as a multiple of the distance to the screen edge
    height: [0.3, 0, 0.6, 0.01], // how tall the loop is, as a share of the screen height
    slow: [0.55, 0, 0.95, 0.01], // how much it slows at the far end of the loop
    turns: [7, 1, 20, 1], // whole turns it spins on the trip, so it lands square
    shrink: [0.35, 0, 0.8, 0.01], // how much smaller it gets at the far end, as if further away
  },
  coin: {
    _collapsed: true,
    air: [1.5, 0.5, 4, 0.05], // seconds in the air
    height: [1.2, 0.8, 2.5, 0.05], // how high, as a multiple of the distance to the top
    flips: [6, 1, 20, 1], // whole flips in the air, so it lands face up
    drift: [0, -200, 200, 1], // sideways drift in the air, px
    wobble: [16, 0, 45, 1], // degrees it rocks when it lands
    wobbles: [2.5, 0.5, 6, 0.25], // rocks before it lies still
    settle: [0.7, 0.1, 2, 0.05], // seconds to lie still
  },
  zip: {
    _collapsed: true,
    side: { type: "select", options: ["right", "left"], default: "right" },
    windup: [0.28, 0.05, 1, 0.01], // seconds pulling back before the dash
    pull: [28, 0, 120, 1], // how far it pulls back, px
    squash: [0.12, 0, 0.4, 0.01], // how much it squashes while it pulls back
    dash: [0.42, 0.15, 1.5, 0.01], // seconds from the start of the dash to off screen
    stretch: [0.35, 0, 1, 0.01], // how much it stretches at speed
    arc: [24, -120, 120, 1], // how high it hops on the way out, px
    lines: true, // speed lines behind it
    arriveAt: [0.6, 0, 1, 0.01], // point in the dash where the new one zips in from the other side
    arrive: { type: "spring", visualDuration: 0.55, bounce: 0.25 },
  },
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
  // Every panel keeps its values, versions and thumbnails across reloads (Playback aside).
  const keep = (id) => ({ id: `orbit-switch-${id}`, persist: true });
  const varCtl = useDialKitController("Variation", VARIATION, keep("variation"));
  const variation = varCtl.values;
  const moCtl = useDialKitController("Motion", MOTION, keep("motion"));
  const mo = moCtl.values;
  const col = useDialKit("Colour", COLOUR, keep("colour"));
  const shape = useDialKit("Shape", SHAPE, keep("shape"));
  const thumb = useDialKit("Thumb", THUMB, keep("thumb"));
  const label = useDialKit("Label", LABEL, keep("label"));
  const page = useDialKit("Page", PAGE, keep("page"));
  const launchRef = useRef(() => {});
  const heli = useDialKit("Helicopter", HELI, keep("helicopter"));
  const tilt = useDialKit("3D", TILT, keep("3d"));
  const doodle = useDialKit("Doodles", DOODLE, keep("doodles"));
  const snd = useDialKit("Sound", SOUND, keep("sound"));
  // ?v=coin (or any variation's name) on the URL opens on that variation. The recorder uses it.
  useEffect(() => {
    const v = new URLSearchParams(location.search).get("v");
    if (VARIANTS.includes(v)) varCtl.setValue("pick", v);
  }, []);
  // Picking a variation sets the toggle to suit it. Skipped on load, so saved Motion values stay.
  const firstPick = useRef(true);
  useEffect(() => {
    if (firstPick.current) { firstPick.current = false; return; }
    moCtl.setValues(VARIANT_MOTION[variation.pick]);
  }, [variation.pick]);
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
    const next = !on;
    sound.click(snd, next);
    const nowS = performance.now() / 1000;
    clicks.current = [...clicks.current.filter((t) => nowS - t < heli.within), nowS];
    if (!reduce && clicks.current.length >= heli.clicks) {
      clicks.current = [];
      launch();
      return;
    }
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
  live.current = { heli, tilt, play, doodle, variation, label: label.text, snd };

  // Pausing grabs the current moment into the scrub slider, so nothing jumps.
  useEffect(() => {
    if (play.pause && seq.current) playCtl.setValue("scrub", Math.min(1, seq.current.t / seq.current.total));
  }, [play.pause]);

  const launch = () => {
    if (busy.current || reduce) return;
    busy.current = true;
    sound.unlock(); // Fly now in DialKit counts as the gesture too
    angle.stop(); p.stop();
    const L = live.current, kind = L.variation.pick;
    const box = stageRef.current.getBoundingClientRect();
    const g = { top: box.top, thumbX: box.left + travel + H / 2, vw: window.innerWidth, vh: window.innerHeight, W, H, R: W - H / 2 };
    const plan = planExit(kind, L, g);
    // Settled: a spring is still visibly moving for a while after its nominal end, so click a
    // touch before the sequence formally ends.
    const landAt = plan.arrive ? plan.arrive.start + plan.arrive.curve.duration * 0.8 : plan.total;
    seq.current = { t: 0, kind, g, ...plan, landAt };
    // Hand the switch, as it looks right now, to a copy that does the flying...
    setFlyer({ id: performance.now(), kind, angle: angle.get(), fill: onRef.current ? Number(onRef.current.style.opacity) || 0 : 0, dir: sign(mo.turnOn) });
    // ...and reset the real one to off. It either waits off screen to come in, or stays hidden
    // until the flyer lands back in its spot and hands over.
    setOn(false);
    target.current = 0;
    angle.jump(0); p.jump(0);
    const rs = rigRef.current.style;
    if (plan.arrive) rs.transform = `translate(${plan.arrive.x0}px, ${plan.arrive.y0}px)`;
    else rs.visibility = "hidden";

    let last = performance.now();
    const step = (now) => {
      const sq = seq.current, { tilt: tl, play: pl, variation: vr } = live.current;
      const dt = (now - last) / 1000;
      last = now;
      sq.t = pl.pause ? pl.scrub * sq.total : sq.t + dt;
      const ar = sq.arrive;
      if (ar) {
        // The new switch: its own spring (or easing) from off screen, starting at its moment.
        const at = sq.t - ar.start;
        const f = at <= 0 ? 1 : ar.curve.at(at);
        let extra = "";
        if (sq.kind === "zip" && at > 0) {
          // Stretches along its path with speed, so it reads as skidding to a stop.
          const v = Math.abs((f - ar.curve.at(Math.max(0, at - 1 / 60))) * ar.x0 * 60);
          const st = Math.min(vr.zip.stretch, (v / 3000) * vr.zip.stretch);
          extra = ` scale(${1 + st}, ${1 - st * 0.3})`;
        }
        rs.transform = `translate(${ar.x0 * f}px, ${ar.y0 * f}px)${extra}`;
        const tiltable = sq.kind === "helicopter" || sq.kind === "seed";
        const k = tiltable && tl.on && tl.arriveTilted ? 1 - smoothstep(0, 1, Math.max(0, at) / tl.tiltOut) : 0;
        btnRef.current.style.transform = k > 0.0005 ? tilt3d(tl, k) : "";
      }
      // The new switch (or the one that came back) clicks softly as it settles.
      if (!pl.pause && !sq.landed && sq.t >= sq.landAt) {
        sq.landed = true;
        if (live.current.snd.click.land) sound.click(live.current.snd, false, 0.5);
      }
      if (!pl.pause && sq.t >= sq.total) {
        rs.transform = "";
        rs.visibility = "";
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
        "--label-font": FONTS[label.font],
        "--label-size": `${label.size}px`,
        "--label-weight": label.weight,
        "--label-tracking": `${label.tracking}em`,
        "--label-leading": label.leading,
        "--label-width": `${label.width * 100}%`,
        "--label-colour": label.colour,
        "--label-transform": `translate(${label.x}px, ${label.y}px) rotate(${label.rotate}deg) scale(${label.scale})`,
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
        <span className="thumb" aria-hidden="true" style={{ width: D, height: D, left: travel + inset, top: inset, "--s": S }}>
          <span className="thumb-label">{label.text}</span>
        </span>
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
// One wobbly straight stroke from (x, y), len long (negative goes left), tapering off at its end.
function doodleLine(rand, x, y, len, wobble) {
  const n = 10, k = rand() * 6.28, amp = wobble * 3;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    pts.push(`${(x + len * u).toFixed(1)} ${(y + amp * Math.sin(u * 7 + k) * (0.4 + u)).toFixed(1)}`);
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

// ---- Exits ----------------------------------------------------------------
// Each variation's exit is a pure function of time, so the shared clock can pause and scrub it.
// g is the geometry at launch: the stage's top, the thumb's x on screen, the viewport, and the
// switch's size (R is from the thumb's centre to the track's far tip).

// How far round the boomerang's loop it is at x (0 to 1 of the trip time). Its speed depends on
// where it is: quick at the throw, slowest at the far end (by slow), quick again on the way back,
// then easing right down for the catch. Time per step is 1 / speed; invert that to get position.
function loopProgress(x, slow) {
  const n = 96, speed = (u) => (1 + slow * Math.cos(2 * Math.PI * u)) * (0.12 + 0.88 * Math.sqrt(1 - u));
  const T = [0];
  for (let i = 0; i < n; i++) T.push(T[i] + 1 / speed((i + 0.5) / n));
  const tx = x * T[n];
  let i = 0;
  while (i < n - 1 && T[i + 1] < tx) i++;
  return Math.min(1, (i + (tx - T[i]) / (T[i + 1] - T[i])) / n);
}
const sideOf = (s) => (s === "left" ? -1 : 1);
const easeOutCubic = (v) => 1 - Math.pow(1 - v, 3);

// When the flyer leaves and, if a new switch comes in, where from and when.
function planExit(kind, L, g) {
  const V = L.variation;
  let flyEnd, arrive = null;
  if (kind === "helicopter") {
    const h = L.heli, lift = h.spinUp * h.liftAt;
    flyEnd = lift + h.fly;
    arrive = { x0: 0, y0: g.vh - g.top + 24, start: lift + h.fly * h.arriveAt, spec: h.arrive };
  } else if (kind === "seed") {
    const v = V.seed, lift = v.spinUp * v.liftAt;
    flyEnd = lift + v.fall;
    arrive = { x0: 0, y0: -(g.top + g.H + 40), start: lift + v.fall * v.arriveAt, spec: v.arrive };
  } else if (kind === "boomerang") {
    flyEnd = V.boomerang.time;
  } else if (kind === "coin") {
    flyEnd = V.coin.air + V.coin.settle;
  } else {
    const v = V.zip, side = sideOf(v.side);
    flyEnd = v.windup + v.dash;
    // The new one comes in from the side opposite the dash.
    const x0 = side > 0 ? -(g.thumbX + g.W + 40) : g.vw - g.thumbX + g.W + 40;
    arrive = { x0, y0: 0, start: v.windup + v.dash * v.arriveAt, spec: v.arrive };
  }
  if (arrive) arrive.curve = arrivalCurve(arrive.spec, 1);
  const total = arrive ? Math.max(flyEnd, arrive.start + arrive.curve.duration) : flyEnd;
  return { flyEnd, arrive, total };
}

// What the flyer looks like t seconds in. f holds the switch as it was at launch: a0 (track
// angle), fill (how on it was) and dir (which way it turns).
function exitFrame(kind, t, L, g, f) {
  const fr = { rig: "", pose: "", k: 0, track: f.a0, fill: f.fill, fade: 1, rings: 0, counter: 0, lines: 0, side: 1, hidden: false };
  // The switches that come back turn themselves off on the way, so they land matching the real one.
  const goOff = (m) => {
    const off = Math.round(f.a0 / 360) * 360;
    fr.track = f.a0 + (off - f.a0) * m;
    fr.fill = f.fill * (1 - m);
  };
  const tl = L.tilt, V = L.variation;
  if (kind === "helicopter") {
    const h = L.heli;
    const spin = smoothstep(0, 1, t / h.spinUp);
    fr.k = tl.on ? smoothstep(0, 1, t / tl.tiltIn) : 0;
    fr.track = f.a0 + f.dir * spunBy(t, h);
    fr.fade = 1 - (1 - h.trackFade) * spin;
    fr.pose = tl.on ? tilt3d(tl, fr.k, false) : "";
    fr.rings = spin;
    const lt = clamp01((t - h.spinUp * h.liftAt) / h.fly);
    const e = lt * lt; // lifts off gently, then accelerates away
    const climb = g.top + g.H / 2 + g.R + 80; // far enough that the tip of the blade clears the top
    fr.rig = `translate(${h.drift * e}px, ${-climb * e}px) rotate(${h.lean * Math.min(1, lt * 2.5)}deg)`;
    fr.hidden = t >= h.spinUp * h.liftAt + h.fly;
  } else if (kind === "seed") {
    // A maple seed: spins up, then falls, speeding up to a steady drop while it swings side to
    // side and banks into each swing.
    const v = V.seed;
    const spin = smoothstep(0, 1, t / v.spinUp);
    fr.k = tl.on ? smoothstep(0, 1, t / tl.tiltIn) : 0;
    fr.track = f.a0 + f.dir * spunBy(t, v);
    fr.pose = tl.on ? tilt3d(tl, fr.k, false) : "";
    fr.rings = spin;
    const ft = Math.max(0, t - v.spinUp * v.liftAt);
    const tau = v.drag, dist = g.vh - g.top + g.R + 60;
    const vt = dist / Math.max(0.01, v.fall - tau * (1 - Math.exp(-v.fall / tau)));
    const y = vt * (ft - tau * (1 - Math.exp(-ft / tau)));
    const ramp = smoothstep(0, 0.6, ft), ph = (2 * Math.PI * ft) / v.period;
    fr.rig = `translate(${v.sway * Math.sin(ph) * ramp}px, ${y}px) rotate(${v.lean * Math.cos(ph) * ramp}deg)`;
    fr.hidden = ft >= v.fall;
  } else if (kind === "boomerang") {
    // Thrown out in a loop and back. It leaves fast, slows at the far end, picks up speed on the
    // way back and eases into its spot, spinning a whole number of turns so it lands square.
    const v = V.boomerang, side = sideOf(v.side);
    const x = clamp01(t / v.time);
    const s = 1 - (1 - x) * (1 - x); // spin: fastest at the throw, winding down to the catch
    const u = loopProgress(x, v.slow);
    const edge = side > 0 ? g.vw - g.thumbX : g.thumbX;
    const rx = ((edge + g.R * 1.6) * v.reach) / 2, ry = g.vh * v.height;
    const px = side * rx * (1 - Math.cos(2 * Math.PI * u)), py = -ry * Math.sin(2 * Math.PI * u);
    const sc = 1 - v.shrink * Math.pow(Math.sin(Math.PI * u), 2);
    const rot = side * v.turns * 360 * s;
    fr.rig = `translate(${px}px, ${py}px) rotate(${rot}deg) scale(${sc})`;
    goOff(smoothstep(0.1, 0.6, x));
    fr.rings = smoothstep(0, 0.12, x) * (1 - smoothstep(0.7, 0.95, x));
    fr.counter = -rot; // the swooshes stay put while the switch spins inside them
  } else if (kind === "coin") {
    // Tossed straight up end over end, falls back under gravity, lands, rocks and lies flat.
    const v = V.coin, s = clamp01(t / v.air);
    const apex = (g.top + g.H / 2 + g.R + 40) * v.height;
    const y = -4 * apex * s * (1 - s);
    let flip = v.flips * 360 * s;
    const after = Math.max(0, t - v.air);
    if (after > 0) flip += v.wobble * Math.exp((-4 * after) / v.settle) * Math.sin((2 * Math.PI * v.wobbles * after) / v.settle);
    // Solid in the air; flattens back to the plain switch as it settles, so the hand-over is clean.
    fr.k = smoothstep(0, 0.12, s) * (1 - smoothstep(0, v.settle, after));
    fr.pose = `rotateX(${flip}deg)`;
    fr.rig = `translate(${v.drift * Math.sin(Math.PI * s)}px, ${y}px)`;
    goOff(smoothstep(0.15, 0.7, s));
  } else {
    // Winds up backwards and squashes, then dashes off on a low hop, stretched with speed.
    const v = V.zip, side = sideOf(v.side);
    fr.side = side;
    const edge = side > 0 ? g.vw - g.thumbX : g.thumbX;
    let x, y = 0, sx, sy;
    if (t < v.windup) {
      const q = easeOutCubic(t / v.windup);
      x = -side * v.pull * q;
      sx = 1 - v.squash * q;
      sy = 1 + v.squash * 0.6 * q;
    } else {
      const q = clamp01((t - v.windup) / v.dash), m = smoothstep(0, 0.3, q);
      x = -side * v.pull + side * (edge + g.W * 2 + v.pull) * Math.pow(q, 2.4);
      y = -v.arc * 4 * q * (1 - q);
      sx = 1 - v.squash + (v.squash + v.stretch) * m;
      sy = 1 + v.squash * 0.6 - (v.squash * 0.6 + v.stretch * 0.3) * m;
      fr.lines = v.lines ? m : 0;
    }
    fr.rig = `translate(${x}px, ${y}px) scale(${sx}, ${sy})`;
    fr.hidden = t >= v.windup + v.dash;
  }
  return fr;
}

// What the take-off sounds like t seconds in: { vol 0..1, rate turns/s, chop 0..1, bright }.
// The clicks give way to a rotor whose chop follows the track's spin, and it goes quieter and
// duller as the switch gets further away. click names a one-off hit (the coin landing).
function exitSound(kind, t, L, g, sq) {
  const r = L.snd.rotor, V = L.variation;
  const xf = r.crossfade > 0 ? smoothstep(0, r.crossfade, t) : 1;
  const away = (x) => ({ fade: 1 - smoothstep(1 - r.fadeOut, 1, x), dull: 1 - r.muffle * x });
  if (kind === "helicopter" || kind === "seed") {
    const h = kind === "helicopter" ? L.heli : V.seed;
    const dur = kind === "helicopter" ? h.fly : h.fall;
    const x = clamp01((t - h.spinUp * h.liftAt) / dur), a = away(x * x);
    return { vol: xf * a.fade, rate: h.speed * smoothstep(0, 1, t / h.spinUp), chop: 1, bright: a.dull };
  }
  if (kind === "boomerang") {
    // It spins fastest at the throw and is furthest away halfway round.
    const v = V.boomerang, x = clamp01(t / v.time), far = Math.sin(Math.PI * loopProgress(x, v.slow));
    const rate = (v.turns * 2 * (1 - x)) / v.time;
    return { vol: xf * (1 - smoothstep(0.75, 1, x)) * (1 - 0.5 * r.muffle * far), rate, chop: 0.8, bright: 1 - r.muffle * 0.8 * far };
  }
  if (kind === "coin") {
    // A flutter while it tumbles, then a click as it lands.
    const v = V.coin, s = clamp01(t / v.air);
    const vol = xf * (1 - smoothstep(0.85, 1, s)) * (1 - 0.4 * r.muffle * Math.sin(Math.PI * s));
    return { vol, rate: v.flips / v.air, chop: 0.6, bright: 1.2, click: t >= v.air ? "land" : null };
  }
  // Zip: no rotor, just a whoosh that sweeps down as it dashes off.
  const v = V.zip, q = clamp01((t - v.windup) / v.dash);
  const vol = t < v.windup ? 0 : Math.sin(Math.PI * Math.min(1, q * 1.4));
  return { vol: vol * 0.8, rate: 1, chop: 0, bright: 2.4 - 1.8 * q * (0.5 + 0.5 * r.muffle) };
}

// The switch on its way out. It draws whatever moment the shared clock says, so pause and scrub
// work; the variation's exit says where it is and how it's posed.
function Flyer({ kind, angle: a0, fill, dir, geo, seq, live }) {
  const { W, H, D, inset, travel, S } = geo;
  const R = W - H / 2; // from the thumb's centre to the track's far tip
  const rig = useRef(null), pose = useRef(null), track = useRef(null), face = useRef(null), doodles = useRef(null), onFill = useRef(null);
  const reach = R * 1.7; // half-size of the doodle canvas; wider rings spill past it, which is fine
  const tl0 = live.current.tilt;
  // Slice counts are fixed for one flight; the depth they spread over follows the dials live.
  const [trackSl] = useState(() => slices(tl0.trackDepth * S));
  const [thumbSl] = useState(() => slices(tl0.thumbDepth * S));
  useLayoutEffect(() => {
    // Doodles redraw only when the boil frame changes, so they hold still between drawings.
    let lastKey = "";
    const drawDoodles = (t, fr) => {
      const dd = live.current.doodle, svg = doodles.current;
      const amount = fr.lines || fr.rings;
      if (!dd.on || amount < 0.02) { svg.style.opacity = 0; return; }
      svg.style.opacity = fr.lines ? fr.lines : smoothstep(0.15, 0.7, amount);
      svg.style.transform = `translateZ(1px) rotate(${fr.counter}deg)`;
      const frameNo = dd.boil > 0 ? Math.floor(t * dd.boil) : 0;
      const drift = dir * dd.turn * t;
      const mode = fr.lines ? "lines" : "rings";
      const trackA = (fr.track * Math.PI) / 180;
      const key = `${mode}|${frameNo}|${Math.round(drift / 2)}|${dd.rings}|${dd.radius}|${dd.spacing}|${dd.stagger}|${dd.sets}|${dd.stroke}|${dd.wobble}|${dd.length}|${dd.ink}`;
      if (key === lastKey) return;
      lastKey = key;
      const rand = rng(frameNo * 7919 + 13);
      let d = "";
      if (mode === "lines") {
        // Speed lines trailing the switch, starting just behind its back edge.
        const tip = Math.cos(trackA) * R, side = fr.side;
        const back = (side > 0 ? Math.min(0, tip) - H / 2 : Math.max(0, tip) + H / 2) - side * H * 0.25;
        [-0.3, 0.06, 0.36].forEach((oy, j) => {
          const len = R * (0.9 + rand() * 0.5) * (j === 1 ? 1.25 : 1);
          d += doodleLine(rand, reach + back, reach + oy * H, -side * len, dd.wobble) + " ";
        });
      } else {
        for (let gi = 0; gi < dd.sets; gi++) {
          const base = drift + (360 / dd.sets) * gi + (rand() - 0.5) * 8;
          for (let j = 0; j < dd.rings; j++) {
            // Same centre as the track, each ring a step further out. A little jitter keeps the
            // hand feel, but stays well inside the gap so neighbouring rings never touch.
            const r = R * (dd.radius + dd.spacing * (j + (rand() - 0.5) * 0.2));
            const start = base - dir * dd.stagger * j + (rand() - 0.5) * 6;
            // Sweep against the spin, so each arc trails behind where the blade is heading.
            d += doodleArc(rand, reach, reach, r, start, -dir * dd.length * (0.9 + rand() * 0.2), dd.wobble) + " ";
          }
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
      const L = live.current, tl = L.tilt, t = sq.t;
      const fr = exitFrame(kind, t, L, sq.g, { a0, fill, dir });
      track.current.style.transform = `rotate(${fr.track}deg)`;
      onFill.current.style.opacity = fr.fill;
      const P = pose.current.style;
      P.setProperty("--fade", fr.fade);
      P.setProperty("--track-z", (tl.trackDepth * S * fr.k) / Math.max(1, trackSl.length));
      P.setProperty("--thumb-z", (tl.thumbDepth * S * fr.k) / Math.max(1, thumbSl.length));
      P.setProperty("--shade", tl.edgeShade * 100 + "%");
      P.transform = fr.pose;
      // Its drop shadow belongs to the flat switch; it dissolves as the thumb gains real height.
      face.current.style.setProperty("--thumb-shadow", shadow0 * (1 - fr.k));
      drawDoodles(t, fr);
      const S2 = L.snd, au = L.play.pause ? null : exitSound(kind, t, L, sq.g, sq);
      sound.rotor(S2, au ? { ...au, vol: au.vol * S2.rotor.volume } : { vol: 0, rate: 0, chop: 0, bright: 0 });
      if (au?.click && !clicked.has(au.click)) { clicked.add(au.click); sound.click(S2, true, 0.8); }
      const r = rig.current.style;
      r.transform = fr.rig;
      r.perspective = `${tl.perspective}px`;
      r.visibility = fr.hidden ? "hidden" : "";
      raf = requestAnimationFrame(draw);
    };
    const clicked = new Set();
    draw();
    return () => {
      cancelAnimationFrame(raf);
      sound.rotor(live.current.snd, { vol: 0, rate: 0, chop: 0, bright: 0 });
    };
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
            <span ref={onFill} className="track-on" style={{ opacity: fill }} />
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
          <span ref={face} className="thumb face" style={{ "--n": thumbSl.length, "--s": S }}>
            <span className="thumb-label">{live.current.label}</span>
          </span>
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
