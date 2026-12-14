import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate, useMotionValue, useReducedMotion } from "motion/react";
import { DialRoot, useDialKit } from "dialkit";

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
  const toggle = () => {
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
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Switch"
        className="switch"
        onClick={toggle}
        style={{ width: W * 2 - H, height: H }}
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
