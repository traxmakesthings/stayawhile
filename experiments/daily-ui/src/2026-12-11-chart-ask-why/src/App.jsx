import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  usePlotArea,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DialRoot, useDialKit, useDialKitController } from "dialkit";
import { data, DIP, rangeLabel, rangeStats, SOURCE, TOTAL, weekAgo } from "./data.js";

const CLIP = /clip/.test(location.hash + location.search);
const MARGIN = { top: 16, right: 12, bottom: 0, left: 12 };
// Evenly spaced axis labels, every 5 days from the 1st to the 31st.
const TICKS = data.filter((d) => d.i % 5 === 0).map((d) => d.date);

// ---- DialKit panels -------------------------------------------------------

// One brand colour. The chart, send, focus and glow all come from it.
const BRAND = {
  color: { type: "color", default: "#2dd4bf" },
};
const CHART = {
  stroke: [2, 1, 4, 0.25],
  fillTop: [0.32, 0, 1, 0.01],
  fillBottom: [0.02, 0, 0.5, 0.01],
  curve: { type: "select", options: ["natural", "monotone", "linear", "step"] },
  grid: true,
  gridStyle: { type: "select", options: ["dots", "squares", "lines"] }, // dots = notebook, squares = graph paper
  dotGap: [16, 6, 40, 1], // space between dots
  dotSize: [1, 0.5, 3, 0.25], // dot radius
  squareLine: [0.5, 0.25, 2, 0.25], // graph-paper line width
  height: [260, 180, 380, 10],
};
// Light grey, so the brand stays on the data. The select button's pressed fill matches it.
// The drag tip: morphs from tooltip to chip where you let go, waits a beat, then drops into the input.
const TIP_MOTION = {
  morph: [0.28, 0.1, 0.8, 0.01], // tooltip to chip, seconds
  settle: [0.38, 0.1, 1.2, 0.01], // how long the chip sits on the chart before it drops
  drop: [0.6, 0.2, 1.2, 0.01], // the flight into the input
  bounce: [0.28, 0, 0.6, 0.01], // landing bounce
};
const SELECTION = {
  band: "#a3a3a3",
  opacity: [0.2, 0, 0.6, 0.01],
  edges: true,
};
const SURFACES = {
  cardRadius: [14, 0, 28, 1],
  chipRadius: [8, 0, 20, 1],
  tooltipRadius: [8, 0, 16, 1],
  shadow: [0.06, 0, 0.3, 0.01],
  totalSize: [32, 16, 48, 1],
};
// Eight takes on how the input sits against the card. Colour families live in CSS
// (.page[data-look]); picking one also moves the numeric dials below so you can tune from there.
const LOOKS = [
  { value: "current", label: "0 · Current" },
  { value: "lifted", label: "1 · Lifted" },
  { value: "well", label: "2 · Well" },
  { value: "dock", label: "3 · Dark dock" },
  { value: "tint", label: "4 · Teal tint" },
  { value: "docked", label: "5 · Docked tray" },
  { value: "glass", label: "6 · Glass" },
  { value: "stone", label: "7 · Stone outline" },
  { value: "glow", label: "8 · Glow" },
];
const LOOK = {
  variation: { type: "select", options: LOOKS, default: "current" },
  inputShadow: [0.06, 0, 0.4, 0.01],
  shadowY: [8, 0, 40, 1],
  shadowBlur: [24, 0, 80, 1],
  inputTint: [0, 0, 30, 1],
  glassBlur: [0, 0, 32, 1],
};
const BASE = { look: {}, surf: { shadow: 0.06, cardRadius: 14 }, inp: { gapAbove: 12, concentric: true, radius: 34 } };
const PRESETS = {
  current: { look: { inputShadow: 0.06, shadowY: 8, shadowBlur: 24, inputTint: 0, glassBlur: 0 } },
  lifted: { look: { inputShadow: 0.16, shadowY: 16, shadowBlur: 40, inputTint: 0, glassBlur: 0 }, surf: { shadow: 0 }, inp: { gapAbove: 16 } },
  well: { look: { inputShadow: 0, shadowY: 0, shadowBlur: 0, inputTint: 0, glassBlur: 0 } },
  dock: { look: { inputShadow: 0.22, shadowY: 14, shadowBlur: 32, inputTint: 0, glassBlur: 0 } },
  tint: { look: { inputShadow: 0, shadowY: 0, shadowBlur: 0, inputTint: 6, glassBlur: 0 } },
  docked: { look: { inputShadow: 0.06, shadowY: 8, shadowBlur: 24, inputTint: 0, glassBlur: 0 }, surf: { shadow: 0 }, inp: { gapAbove: 0, concentric: false, radius: 14 } },
  glass: { look: { inputShadow: 0.12, shadowY: 20, shadowBlur: 48, inputTint: 0, glassBlur: 16 }, surf: { shadow: 0.04 }, inp: { gapAbove: 20 } },
  stone: { look: { inputShadow: 0, shadowY: 0, shadowBlur: 0, inputTint: 0, glassBlur: 0 }, surf: { shadow: 0.1 }, inp: { gapAbove: 16 } },
  glow: { look: { inputShadow: 0.24, shadowY: 12, shadowBlur: 36, inputTint: 2, glassBlur: 0 }, inp: { gapAbove: 16 } },
};

// Every spacing value in the input box.
const INPUT = {
  gapAbove: [12, 0, 48, 1],
  padTop: [16, 0, 40, 1],
  padRight: [16, 0, 40, 1],
  padBottom: [16, 0, 40, 1],
  padLeft: [16, 0, 40, 1],
  rowGap: [12, 0, 40, 1],
  chipGap: [8, 0, 24, 1],
  buttonGap: [8, 0, 24, 1], // between the plus, the text and send
  buttonSize: [36, 24, 48, 1],
  buttonRadius: [18, 0, 24, 1],
  // On: outer radius = button radius + bottom padding, so the corners stay concentric.
  concentric: true,
  radius: [34, 0, 64, 1],
  chipPadLeft: [8, 0, 20, 1],
  chipPadRight: [4, 0, 20, 1],
};
// A slow glow that drifts around the input while it's in use: a thin edge that shifts
// between tints and shades of the brand, and a soft bloom spilling past it.
// With followBrand on, the three colours come from the brand; turn it off to pick your own.
const GLOW = {
  on: true,
  alwaysOn: false,
  followBrand: true,
  color: { type: "color", default: "#2dd4bf" },
  color2: { type: "color", default: "#99f6e4" },
  color3: { type: "color", default: "#0f9f8f" },
  speed: [4, 0, 30, 0.5], // laps of the box per minute
  randomness: [0.5, 0, 1, 0.01],
  intensity: [0.55, 0, 1, 0.01], // bloom strength
  edge: [1.5, 0, 4, 0.5], // width of the bright edge, 0 for none
  reach: [22, 0, 80, 1], // how far past the edge it spills
  blur: [13, 0, 120, 1], // how much the glow softens toward the outside
  edgeReact: [0.8, 0, 1, 0.01], // how much the border lights up where the glow passes
  size: [640, 40, 960, 5], // blob width; big enough that the bloom covers the whole bar
};

// Hex mix: t of the way from a to b.
function mixHex(a, b, t) {
  const p = (h) => {
    h = h.replace("#", "");
    if (h.length === 3) h = h.replace(/./g, "$&$&");
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  };
  const x = p(a), y = p(b);
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("");
}
const brandTones = (hex) => ({
  base: hex,
  tint: mixHex(hex, "#ffffff", 0.55),
  shade: mixHex(hex, "#000000", 0.28),
  ink: mixHex(hex, "#000000", 0.8), // icon on a brand fill
});
const PANEL = {
  width: [400, 320, 520, 10],
  slide: { type: "easing", duration: 0.32, ease: [0.23, 1, 0.32, 1] },
  thinking: [1.1, 0, 3, 0.1],
  stagger: [0.06, 0, 0.2, 0.01],
  replay: { type: "action", label: "Replay answer" },
};

// DialKit hands back { type: "easing" | "spring", ... }; motion wants its own shape.
function toMotion(t, reduce) {
  if (reduce) return { duration: 0 };
  if (!t) return { duration: 0.3 };
  if (t.type === "spring") {
    const { type, ...rest } = t;
    return { type: "spring", ...rest };
  }
  return { duration: t.duration, ease: t.ease };
}

// ---- Small pieces ---------------------------------------------------------

const num = (v) => Math.round(v).toLocaleString("en-US");
const signed = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(Math.round(v * 100))}%`;

function ChartTip({ active, payload, color, radius }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="tip" style={{ borderRadius: radius }}>
      <div className="tip-date">{p.weekday}, {p.date}, 2014</div>
      <div className="tip-row">
        <span className="tip-dot" style={{ background: color }} />
        <span className="tip-name">Births</span>
        <span className="tip-val">{num(p.value)}</span>
      </div>
    </div>
  );
}

function RangeIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M1.5 12.5 5 7l3 3 3.5-6 3 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 2.5v11M11.5 2.5v11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity=".45" />
    </svg>
  );
}

function answerFor(range, stats) {
  const dayRows = (from, to) =>
    data.slice(from, to + 1).slice(0, 4).map((d) => ({ name: `${d.weekday}, ${d.date}`, v: weekAgo(d.i), hot: d.i === 24 })).filter((r) => r.v != null);
  if (stats.overlapsDip) {
    const xmas = data[24];
    return {
      title: "Christmas was the quietest day of the month for births",
      body: `${num(xmas.value)} babies were born in the US on Christmas Day, ${Math.round(-weekAgo(24) * 100)}% fewer than on the Thursday before. Fewer C-sections and inductions get scheduled on holidays, so many of those births happen on the days around them instead.`,
      rowsLabel: "Change against the same weekday a week earlier",
      rows: dayRows(DIP.from, DIP.to),
      note: "A 2020 NBER study of US births counted 18% fewer births on and just after major holidays, with C-sections about half of that drop. The births moved to the days before and after rather than disappearing.",
      follow: ["Compare with New Year's Day", "Why do weekends dip too?"],
    };
  }
  if (stats.weekends) {
    return {
      title: "That's the weekend rhythm",
      body: `December's Saturdays and Sundays averaged about ${num(avgOf((d) => d.weekend))} births a day, against ${num(avgOf((d) => !d.weekend))} on weekdays. Very few C-sections or inductions are scheduled on weekends, so births bunch up Monday to Friday.`,
      rowsLabel: "Change against the same weekday a week earlier",
      rows: dayRows(range.a, range.b),
      note: "Every week of December 2014 shows the same dip. Try selecting Christmas to see a much deeper one.",
      follow: ["Show weekdays only", "Compare with December 2013"],
    };
  }
  return {
    title: "Nothing unusual in these days",
    body: `These ${stats.days} weekdays averaged ${num(stats.mean)} births a day${
      stats.change != null ? `, ${signed(stats.change)} against the same days a week earlier` : ""
    }. That's a normal December weekday in the US.`,
    rowsLabel: "Change against the same weekday a week earlier",
    rows: dayRows(range.a, range.b),
    note: "Try selecting Christmas, Dec 24 to 26, to see the biggest dip of the month.",
    follow: ["Compare with December 2013", "Show the busiest day"],
  };
}

function avgOf(pred) {
  const xs = data.filter(pred);
  return xs.reduce((s, d) => s + d.value, 0) / xs.length;
}

// First and last labels hug the plot edges so they stay inside the card's padding.
function AxisTick({ x, y, payload, index }) {
  const anchor = index === 0 ? "start" : index === TICKS.length - 1 ? "end" : "middle";
  return (
    <text x={x} y={y} dy={12} textAnchor={anchor} fill="var(--muted)" fontSize={12}>
      {payload.value}
    </text>
  );
}

// ---- App ------------------------------------------------------------------

export default function App() {
  const reduce = useReducedMotion();
  const brand = useDialKit("Brand", BRAND);
  const tones = brandTones(brand.color);
  const lookCtl = useDialKitController("Look", LOOK);
  const glowDials = useDialKit("Glow", GLOW);
  const glow = glowDials.followBrand
    ? { ...glowDials, color: tones.base, color2: tones.tint, color3: tones.shade }
    : glowDials;
  const look = lookCtl.values;
  const chart = useDialKit("Chart", CHART);
  const tipMotion = useDialKit("Drop", TIP_MOTION);
  const sel = useDialKit("Selection", SELECTION);
  const surfCtl = useDialKitController("Surfaces", SURFACES);
  const surf = surfCtl.values;
  const inpCtl = useDialKitController("Input", INPUT);
  const inp = inpCtl.values;

  // Picking a variation moves the dials it cares about; anything you tune after that sticks.
  const lastLook = useRef(look.variation);
  const pickLook = (v) => lookCtl.setValue("variation", v);
  useEffect(() => {
    const v = look.variation;
    if (v === lastLook.current) return;
    lastLook.current = v;
    const p = PRESETS[v] || PRESETS.current;
    lookCtl.setValues({ ...BASE.look, ...p.look });
    surfCtl.setValues({ ...BASE.surf, ...p.surf });
    inpCtl.setValues({ ...BASE.inp, ...p.inp });
  }, [look.variation]);
  const inputRadius = inp.concentric ? Math.min(inp.buttonRadius, inp.buttonSize / 2) + inp.padBottom : inp.radius;
  const [replayKey, setReplayKey] = useState(0);
  const panel = useDialKit("Answer panel", PANEL, {
    onAction: (path) => path === "replay" && setReplayKey((k) => k + 1),
  });

  const [picking, setPicking] = useState(false); // hand button on: drags select a range
  const [drag, setDrag] = useState(null); // { a, b } while dragging
  const [range, setRange] = useState(null); // { a, b } once attached
  const [landing, setLanding] = useState(null); // { a, b, px } the chip, settling on the chart before it flies
  const flewIn = useRef(null); // key of the chip that arrived by flying, so it skips its own fade-in
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const [asked, setAsked] = useState(null); // { q, range }
  const [phase, setPhase] = useState("idle"); // thinking | answered
  const plotRef = useRef(null);
  const inputRef = useRef(null);
  const mainRef = useRef(null);
  const vw = useViewport();

  const shown = drag || range;
  const band = shown ? { a: Math.min(shown.a, shown.b), b: Math.max(shown.a, shown.b) } : null;

  // Where the pointer is across the plot, kept clear of the edges so the floating tip stays inside.
  const pxAt = (clientX) => {
    const r = plotRef.current.getBoundingClientRect();
    return Math.max(96, Math.min(r.width - 96, clientX - r.left));
  };

  // Index under the pointer. With no Y axis and a point scale, data spans the plot edge to edge.
  const indexAt = (clientX) => {
    const r = plotRef.current.getBoundingClientRect();
    const w = r.width - MARGIN.left - MARGIN.right;
    const t = (clientX - r.left - MARGIN.left) / w;
    return Math.max(0, Math.min(data.length - 1, Math.round(t * (data.length - 1))));
  };

  // Escape puts the hand away.
  useEffect(() => {
    if (!picking) return;
    const onKey = (e) => e.key === "Escape" && setPicking(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picking]);

  const onPointerDown = (e) => {
    if (!picking || e.button !== 0) return;
    const i = indexAt(e.clientX);
    setDrag({ a: i, b: i, px: pxAt(e.clientX) });
    const move = (ev) => setDrag((d) => d && { ...d, b: indexAt(ev.clientX), px: pxAt(ev.clientX) });
    const up = (ev) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const b = indexAt(ev.clientX);
      setDrag(null);
      const lo = Math.min(i, b), hi = Math.max(i, b);
      if (hi - lo >= 1) {
        // The tip settles into a chip where you let go, then drops into the input.
        setRange(null);
        setLanding({ a: lo, b: hi, px: pxAt(ev.clientX) });
        setPicking(false);
        setTimeout(() => {
          flewIn.current = `${lo}-${hi}`;
          setLanding(null);
          setRange({ a: lo, b: hi });
          requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
        }, reduce ? 0 : tipMotion.settle * 1000);
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const send = (e) => {
    e?.preventDefault();
    const q = text.trim();
    if (!q || !range) return;
    setAsked({ q, range, stats: rangeStats(range.a, range.b) });
    setText("");
  };

  // Thinking, then the answer. Replays when DialKit asks.
  useEffect(() => {
    if (!asked) return;
    setPhase("thinking");
    const t = setTimeout(() => setPhase("answered"), reduce ? 0 : panel.thinking * 1000);
    return () => clearTimeout(t);
  }, [asked, replayKey, panel.thinking, reduce]);

  const panelW = Math.min(panel.width, vw.w);
  const contentW = Math.min(760, vw.w - 32);
  // Slide the content left when there is room for it beside the panel; otherwise the panel overlays.
  const need = (vw.w + contentW) / 2 - (vw.w - panelW - 24);
  const canShift = (vw.w - contentW) / 2 - need >= 24;
  const shift = asked && canShift ? Math.max(0, need) : 0;
  const tr = toMotion(panel.slide, reduce);

  const glowing = glow.on && (glow.alwaysOn || focused || !!range || !!text);
  const stats = range ? rangeStats(range.a, range.b) : null;
  const answer = asked ? answerFor(asked.range, asked.stats) : null;
  const gradId = "fill-grad";

  return (
    <div
      className="page"
      data-look={look.variation}
      style={{
        "--card-r": `${surf.cardRadius}px`,
        "--chip-r": `${surf.chipRadius}px`,
        "--input-r": `${inputRadius}px`,
        "--input-gap": `${inp.gapAbove}px`,
        "--in-sa": look.inputShadow,
        "--in-sy": `${look.shadowY}px`,
        "--in-sb": `${look.shadowBlur}px`,
        "--in-tint": `${look.inputTint}%`,
        "--in-blur": `${look.glassBlur}px`,
        "--in-pad": `${inp.padTop}px ${inp.padRight}px ${inp.padBottom}px ${inp.padLeft}px`,
        "--in-row": `${inp.rowGap}px`,
        "--in-chip-gap": `${inp.chipGap}px`,
        "--in-btn-gap": `${inp.buttonGap}px`,
        "--in-btn": `${inp.buttonSize}px`,
        "--in-btn-r": `${inp.buttonRadius}px`,
        "--chip-pad": `0 ${inp.chipPadRight}px 0 ${inp.chipPadLeft}px`,
        "--total-size": `${surf.totalSize}px`,
        "--shadow-a": surf.shadow,
        "--brand": brand.color,
        "--brand-ink": tones.ink,
        "--accent": brand.color,
        "--sel": sel.band,
        "--sel-a": `${Math.round(sel.opacity * 100)}%`,
      }}
    >
      <motion.main ref={mainRef} className="main" animate={{ x: -shift }} transition={tr}>
        <section className="card" aria-labelledby="chart-title">
          <header className="card-head">
            <div>
              <h1 id="chart-title">Babies born in the US each day</h1>
              <p className="muted">December 2014</p>
            </div>
            <div className="now">
              <span className="now-val">{num(TOTAL)}</span>
            </div>
          </header>

          <div
            ref={plotRef}
            className={`plot${picking ? " is-picking" : ""}${drag ? " is-dragging" : ""}`}
            style={{ height: chart.height }}
            onPointerDown={onPointerDown}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={MARGIN}>
                <defs>
                  <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={brand.color} stopOpacity={chart.fillTop} />
                    <stop offset="95%" stopColor={brand.color} stopOpacity={chart.fillBottom} />
                  </linearGradient>
                </defs>
                {chart.grid && chart.gridStyle === "lines" && <CartesianGrid vertical={false} stroke="var(--border)" />}
                {chart.grid && chart.gridStyle !== "lines" && <DotGrid gap={chart.dotGap} r={chart.dotSize} squares={chart.gridStyle === "squares"} line={chart.squareLine} />}
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={10}
                  ticks={TICKS}
                  interval={0}
                  tick={<AxisTick />}
                />
                <YAxis hide domain={[5000, 14000]} />
                {band && (
                  <ReferenceArea
                    x1={data[band.a].date}
                    x2={data[band.b].date}
                    fill={sel.band}
                    fillOpacity={sel.opacity}
                    stroke="none"
                    ifOverflow="visible"
                  />
                )}
                {band && sel.edges &&
                  [band.a, band.b].map((i) => (
                    <ReferenceLine key={i} x={data[i].date} stroke={sel.band} strokeOpacity={0.55} strokeDasharray="3 3" />
                  ))}
                <Tooltip
                  active={drag ? false : undefined}
                  cursor={{ stroke: "var(--border-strong)", strokeWidth: 1 }}
                  isAnimationActive={false}
                  content={<ChartTip color={brand.color} radius={surf.tooltipRadius} />}
                />
                <Area
                  dataKey="value"
                  type={chart.curve}
                  stroke={brand.color}
                  strokeWidth={chart.stroke}
                  fill={`url(#${gradId})`}
                  isAnimationActive={false}
                  activeDot={{ r: 4, strokeWidth: 0, fill: brand.color }}
                />
              </AreaChart>
            </ResponsiveContainer>
            {((drag && Math.abs(drag.b - drag.a) >= 1) || landing) && (() => {
              const t = landing || { a: band.a, b: band.b, px: drag.px };
              const st = rangeStats(t.a, t.b);
              return (
                <div className="drag-tip-anchor" style={{ left: t.px }}>
                  <motion.div
                    layoutId={landing && !reduce ? `range-${t.a}-${t.b}` : undefined}
                    layout={!reduce}
                    className={`drag-tip${landing ? " is-chip" : ""}`}
                    aria-live="polite"
                    transition={{ layout: { duration: tipMotion.morph, ease: [0.23, 1, 0.32, 1] } }}
                    style={{ borderRadius: landing ? surf.chipRadius : surf.tooltipRadius }}
                  >
                    <motion.span layout={!reduce ? "position" : false} className="drag-tip-head">
                      <span className="chip-icon"><RangeIcon /></span>
                      <span className="chip-name">{rangeLabel(t.a, t.b)}</span>
                    </motion.span>
                    <motion.span layout={!reduce ? "position" : false} className="chip-meta">
                      {st.days} days{st.change != null ? `, ${signed(st.change)}` : ""}
                    </motion.span>
                  </motion.div>
                </div>
              );
            })()}
          </div>
        </section>

        <div className={`composer-wrap${glowing ? " is-glowing" : ""}`}>
          <InputGlow active={glowing} settings={glow} reduce={reduce} />
          <motion.form
            layout={!reduce}
            transition={{ layout: { duration: 0.25, ease: [0.23, 1, 0.32, 1] } }}
            className={`composer${range ? " is-stacked" : ""}`}
            onSubmit={send}
            onFocus={() => setFocused(true)}
            onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setFocused(false)}
          >
            <AnimatePresence initial={false}>
              {range && (
                <motion.div
                  key={`${range.a}-${range.b}`}
                  layoutId={reduce ? undefined : `range-${range.a}-${range.b}`}
                  className="chip composer-chip"
                  initial={reduce || flewIn.current === `${range.a}-${range.b}` ? false : { opacity: 0, scale: 0.95, y: 4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
                  style={{ borderRadius: surf.chipRadius }}
                  transition={{
                    duration: 0.2,
                    ease: [0.23, 1, 0.32, 1],
                    // the drop into the input: a spring with a little bounce for the landing
                    layout: { type: "spring", duration: tipMotion.drop, bounce: tipMotion.bounce },
                  }}
                >
                  <span className="chip-icon"><RangeIcon /></span>
                  <span className="chip-name">{rangeLabel(range.a, range.b)}</span>
                  <span className="chip-meta">
                    {stats.days} days{stats.change != null ? `, ${signed(stats.change)}` : ""}
                  </span>
                  <button
                    type="button"
                    className="chip-x"
                    aria-label="Remove range"
                    onClick={() => setRange(null)}
                  >
                    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                      <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
            <motion.input
              layout={reduce ? false : "position"}
              ref={inputRef}
              className="composer-input"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                range
                  ? `Ask about ${rangeLabel(range.a, range.b)}`
                  : picking
                    ? "Drag across the chart to pick days"
                    : "Ask about the chart"
              }
              aria-label="Ask about the selected range"
              autoComplete="off"
            />
            <motion.div className="composer-plus" layout={reduce ? false : "position"}>
              <PlusMenu
                picking={picking}
                onPick={() => setPicking(true)}
                onStopPicking={() => setPicking(false)}
                reduce={reduce}
              />
            </motion.div>
            <motion.button
              layout={reduce ? false : "position"}
              className="send"
              type="submit"
              aria-label="Ask"
              disabled={!text.trim() || !range}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </motion.button>
          </motion.form>
        </div>
      </motion.main>

      <AnimatePresence>
        {asked && (
          <motion.aside
            className="panel"
            style={{ width: panelW }}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={tr}
            aria-label="Answer"
          >
            <div className="panel-head">
              <span className="panel-title">Analysis</span>
              <button className="icon-btn" aria-label="Close" onClick={() => { setAsked(null); setPhase("idle"); }}>
                <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <div className="panel-body">
              <div className="ask">
                <span className="chip chip-static">
                  <span className="chip-icon"><RangeIcon /></span>
                  <span className="chip-name">{rangeLabel(asked.range.a, asked.range.b)}</span>
                </span>
                <p className="ask-q">{asked.q}</p>
              </div>

              {phase === "thinking" ? (
                <div className="thinking" aria-live="polite">
                  <span className="shimmer">Reading {asked.stats.days} days of birth records</span>
                  <div className="skel" style={{ width: "92%" }} />
                  <div className="skel" style={{ width: "78%" }} />
                  <div className="skel" style={{ width: "85%" }} />
                </div>
              ) : (
                <div className="answer" key={replayKey} aria-live="polite">
                  {[
                    <h2 key="t">{answer.title}</h2>,
                    <p key="b">{answer.body}</p>,
                    answer.rows.length > 0 && <div key="r" className="rows">
                      <div className="rows-label muted">{answer.rowsLabel}</div>
                      {answer.rows.map((r) => (
                        <div className="row" key={r.name}>
                          <span className="row-name">{r.name}</span>
                          <span className="row-track">
                            <span
                              className={`row-bar${r.hot ? " hot" : ""}`}
                              style={{ width: `${Math.max(2, Math.abs(r.v) / 0.5 * 100)}%` }}
                            />
                          </span>
                          <span className={`row-val${r.hot ? " hot" : ""}`}>{signed(r.v)}</span>
                        </div>
                      ))}
                    </div>,
                    <p key="n" className="note">{answer.note}</p>,
                    <div key="f" className="follow">
                      {answer.follow.map((f) => (
                        <button key={f} type="button" className="follow-btn" onClick={() => { setText(f); inputRef.current?.focus(); }}>
                          {f}
                        </button>
                      ))}
                    </div>,
                  ].map((el, i) => (
                    <motion.div
                      key={i}
                      initial={reduce ? false : { opacity: 0, y: 6, filter: "blur(2px)" }}
                      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                      transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1], delay: i * panel.stagger }}
                    >
                      {el}
                    </motion.div>
                  ))}
                  <p className="foot muted">
                    Sources: daily births from the {SOURCE.label}; the holiday finding is from NBER working paper 27326 (Jacobson, Kogelnik and Royer, 2020).
                  </p>
                </div>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {!CLIP && (
        <nav className="looks" aria-label="Card and input variations">
          {LOOKS.map((l, n) => (
            <button
              key={l.value}
              type="button"
              aria-pressed={look.variation === l.value}
              aria-label={l.label.split(" · ")[1]}
              title={l.label.split(" · ")[1]}
              onClick={() => pickLook(l.value)}
            >
              {n}
            </button>
          ))}
        </nav>
      )}
      {CLIP ? <FakeCursor /> : <DialRoot productionEnabled position="bottom-left" defaultOpen={vw.w > 900} />}
    </div>
  );
}

function useViewport() {
  const [s, set] = useState({ w: window.innerWidth });
  useLayoutEffect(() => {
    const on = () => set({ w: window.innerWidth });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return s;
}

// Notebook dots fitted to the plot: the step is stretched a hair so a dot lands exactly on
// every corner and edge of the plot area, whatever its size. Gap is the target spacing.
// With squares on it draws graph paper instead: lines through the same fitted points,
// so the outer lines sit exactly on the plot's edges.
function DotGrid({ gap, r, squares, line }) {
  const area = usePlotArea();
  if (!area || area.width <= 0 || area.height <= 0) return null;
  const { x, y, width, height } = area;
  const cols = Math.max(1, Math.round(width / gap));
  const rows = Math.max(1, Math.round(height / gap));
  const sx = width / cols, sy = height / rows;
  if (squares) {
    const lines = [];
    for (let i = 0; i <= cols; i++) lines.push(<line key={`v${i}`} x1={x + i * sx} x2={x + i * sx} y1={y} y2={y + height} />);
    for (let j = 0; j <= rows; j++) lines.push(<line key={`h${j}`} x1={x} x2={x + width} y1={y + j * sy} y2={y + j * sy} />);
    return (
      <g className="square-grid" stroke="var(--grid-dot)" strokeWidth={line} shapeRendering="crispEdges" aria-hidden="true" pointerEvents="none">
        {lines}
      </g>
    );
  }
  const dots = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++)
      dots.push(<circle key={`${i}-${j}`} cx={x + i * sx} cy={y + j * sy} r={r} />);
  return (
    <g className="dot-grid" fill="var(--grid-dot)" aria-hidden="true" pointerEvents="none">
      {dots}
    </g>
  );
}

// Soft blobs riding the input's edge. The box itself covers their middles, so only the spill shows.
// A thin ring on top carries the bright edge; its gradient turns with the blobs.
// Randomness adds wander to each blob's pace, position, size and brightness so it never loops.
function InputGlow({ active, settings, reduce }) {
  const wrap = useRef(null);
  const edge = useRef(null);
  const blobs = useRef([]);
  const live = useRef(settings);
  live.current = settings;
  const N = 4;
  const seeds = useRef(Array.from({ length: N }, () => [Math.random(), Math.random(), Math.random(), Math.random()]));
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (active) setVisible(true);
    else {
      const t = setTimeout(() => setVisible(false), 700); // let the fade finish before stopping
      return () => clearTimeout(t);
    }
  }, [active]);

  useEffect(() => {
    if (!visible) return;
    let raf;
    let pos = seeds.current.map((_, i) => i / N);
    let last = performance.now();
    const t0 = last;
    let angle = seeds.current[0][0] * 360;
    const frame = (now) => {
      const g = live.current;
      const el = wrap.current;
      if (!el) return;
      const w = el.offsetWidth, h = el.offsetHeight;
      const per = 2 * (w + h);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = (now - t0) / 1000;
      const r = g.randomness;
      if (!reduce) angle = (angle + (g.speed / 60) * 360 * (1 + r * 0.5 * Math.sin(t * 0.27)) * dt) % 360;
      edge.current?.style.setProperty("--edge-a", `${angle.toFixed(1)}deg`);
      const palette = [g.color, g.color2, g.color3, g.color2];
      const hits = [];
      blobs.current.forEach((b, i) => {
        if (!b) return;
        const [a, c, d, e] = seeds.current[i];
        const pace = 1 + r * (a - 0.5) * 1.4 + r * 0.6 * Math.sin(t * (0.21 + c * 0.3) + e * 6.28);
        if (!reduce) pos[i] = (pos[i] + (g.speed / 60) * pace * dt + 1) % 1;
        const along = (pos[i] + r * 0.06 * Math.sin(t * (0.5 + d * 0.5) + a * 6.28) + 1) % 1;
        // walk the perimeter: top, right, bottom, left
        let x, y, p = along * per;
        if (p < w) { x = p; y = 0; }
        else if ((p -= w) < h) { x = w; y = p; }
        else if ((p -= h) < w) { x = w - p; y = h; }
        else { p -= w; x = 0; y = h - p; }
        const scale = 1 + r * 0.45 * Math.sin(t * (0.37 + e * 0.4) + c * 6.28);
        const glowA = 1 - r * 0.55 * (0.5 + 0.5 * Math.sin(t * (0.3 + a * 0.5) + d * 6.28));
        const sz = g.size * Math.max(0.3, scale);
        b.style.width = b.style.height = `${sz}px`;
        b.style.transform = `translate(${x - sz / 2}px, ${y - sz / 2}px)`;
        b.style.opacity = glowA;
        b.style.background = `radial-gradient(closest-side, ${palette[i % palette.length]}, transparent)`;
        // where this blob sits around the box, as an angle from the centre
        const ang = (Math.atan2(y - h / 2, x - w / 2) * 180) / Math.PI + 90;
        hits.push({ ang: (ang + 360) % 360, col: palette[i % palette.length], a: glowA, sz });
      });
      // The border reacts: it brightens and takes each blob's colour where that blob passes
      const ed = edge.current;
      if (ed) {
        const k = g.edgeReact;
        if (k > 0) {
          hits.sort((p, q) => p.ang - q.ang);
          const spread = Math.min(70, 12 + (hits[0]?.sz ?? 180) / 12); // degrees each blob lights
          const dim = `color-mix(in srgb, ${g.color} ${Math.round((1 - k * 0.75) * 100)}%, transparent)`;
          const stops = [];
          hits.forEach(({ ang, col, a }) => {
            const lit = `color-mix(in srgb, ${col} ${Math.round(40 + 60 * a)}%, white ${Math.round(k * a * 25)}%)`;
            stops.push(`${dim} ${(ang - spread).toFixed(1)}deg`, `${lit} ${ang.toFixed(1)}deg`, `${dim} ${(ang + spread).toFixed(1)}deg`);
          });
          ed.style.background = `conic-gradient(from 0deg, ${dim} 0deg, ${stops.join(", ")}, ${dim} 360deg)`;
          const avg = hits.reduce((m, hh) => m + hh.a, 0) / Math.max(1, hits.length);
          ed.style.filter = `brightness(${(1 + k * 0.35 * avg).toFixed(3)})`;
        } else {
          ed.style.background = "";
          ed.style.filter = "";
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [visible, reduce]);

  return (
    <>
      <div
        ref={wrap}
        className="glow"
        aria-hidden="true"
        style={{ opacity: active ? settings.intensity : 0, "--glow-reach": `${settings.reach}px`, "--glow-blur": `${settings.blur}px` }}
      >
        <div className="glow-clip">
          {visible && Array.from({ length: N }, (_, i) => <span key={i} ref={(n) => (blobs.current[i] = n)} />)}
        </div>
      </div>
      {settings.edge > 0 && (
        <div
          ref={edge}
          className="glow-edge"
          aria-hidden="true"
          style={{
            opacity: active ? 1 : 0,
            "--edge-w": `${settings.edge}px`,
            "--g1": settings.color,
            "--g2": settings.color2,
            "--g3": settings.color3,
          }}
        />
      )}
    </>
  );
}

// The plus opens the usual attach menu; picking days on the chart lives here too.
// While picking, the plus turns into the hand so you can see the mode and tap to leave it.
const MENU = [
  { id: "pick", label: "Select", icon: <HandIcon size={16} /> },
  { id: "file", label: "Upload a file", icon: <ClipIcon /> },
  { id: "photo", label: "Add photos", icon: <ImageIcon /> },
  { id: "shot", label: "Take a screenshot", icon: <CameraIcon /> },
];
function PlusMenu({ picking, onPick, onStopPicking, reduce }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const btn = useRef(null);
  const menu = useRef(null);
  const items = () => [...(menu.current?.querySelectorAll('[role="menuitem"]') ?? [])];

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => items()[0]?.focus());
    const down = (e) => !box.current?.contains(e.target) && setOpen(false);
    const key = (e) => {
      if (e.key === "Escape") { setOpen(false); btn.current?.focus(); }
    };
    window.addEventListener("pointerdown", down);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("keydown", key);
    };
  }, [open]);

  const onMenuKey = (e) => {
    const list = items();
    const i = list.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); list[(i + 1) % list.length]?.focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus(); }
    if (e.key === "Tab") setOpen(false);
  };
  const choose = (id) => {
    setOpen(false);
    if (id === "pick") onPick();
  };

  return (
    <div className="plus" ref={box}>
      <button
        ref={btn}
        type="button"
        className="tool-btn"
        aria-label={picking ? "Stop selecting days" : "Add"}
        aria-haspopup={picking ? undefined : "menu"}
        aria-expanded={picking ? undefined : open}
        aria-pressed={picking || undefined}
        title={picking ? "Stop selecting days" : "Add"}
        onClick={() => (picking ? onStopPicking() : setOpen((o) => !o))}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={picking ? "hand" : "plus"}
            className="tool-icon"
            initial={reduce ? false : { opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1, rotate: open ? 45 : 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
          >
            {picking ? <HandIcon /> : <PlusIcon />}
          </motion.span>
        </AnimatePresence>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            ref={menu}
            role="menu"
            aria-label="Add to your question"
            className="menu"
            onKeyDown={onMenuKey}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 4, transition: { duration: 0.1 } }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
          >
            {MENU.map((m, i) =>
              m === "divider" ? (
                <div key={i} className="menu-sep" role="separator" />
              ) : (
                <button key={m.id} type="button" role="menuitem" data-action={m.id} className="menu-item" onClick={() => choose(m.id)}>
                  <span className="menu-icon">{m.icon}</span>
                  {m.label}
                </button>
              ),
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const ico = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
function ClipIcon() {
  return <svg {...ico}><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>;
}
function ImageIcon() {
  return <svg {...ico}><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21" /></svg>;
}
function CameraIcon() {
  return <svg {...ico}><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" /><circle cx="12" cy="13" r="3" /></svg>;
}

function PlusIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

// Pointing hand, index finger up.
function HandIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 14a8 8 0 0 1-8 8" />
      <path d="M18 11v-1a2 2 0 0 0-2-2a2 2 0 0 0-2 2" />
      <path d="M14 10V9a2 2 0 0 0-2-2a2 2 0 0 0-2 2v1" />
      <path d="M10 9.5V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v10" />
      <path d="M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
    </svg>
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
