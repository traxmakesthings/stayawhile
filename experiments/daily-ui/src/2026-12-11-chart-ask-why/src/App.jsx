import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { DialRoot, useDialKit } from "dialkit";
import { data, rangeLabel, rangeStats } from "./data.js";

const CLIP = /clip/.test(location.hash + location.search);
const MARGIN = { top: 16, right: 12, bottom: 0, left: 12 };

// ---- DialKit panels -------------------------------------------------------

const CHART = {
  line: "#2563eb",
  stroke: [2, 1, 4, 0.25],
  fillTop: [0.32, 0, 1, 0.01],
  fillBottom: [0.02, 0, 0.5, 0.01],
  curve: { type: "select", options: ["natural", "monotone", "linear", "step"] },
  grid: true,
  height: [260, 180, 380, 10],
};
const SELECTION = {
  band: "#2563eb",
  opacity: [0.12, 0, 0.5, 0.01],
  edges: true,
};
const SURFACES = {
  cardRadius: [14, 0, 28, 1],
  chipRadius: [8, 0, 20, 1],
  tooltipRadius: [8, 0, 16, 1],
  shadow: [0.06, 0, 0.3, 0.01],
};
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

const pct = (v) => `${v.toFixed(2)}%`;
const signed = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(Math.round(v * 100))}%`;

function ChartTip({ active, payload, color, radius }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="tip" style={{ borderRadius: radius }}>
      <div className="tip-date">{p.date}, 2026</div>
      <div className="tip-row">
        <span className="tip-dot" style={{ background: color }} />
        <span className="tip-name">Conversion</span>
        <span className="tip-val">{pct(p.value)}</span>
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
  if (stats.overlapsDip) {
    return {
      title: "An iOS release hid the Apple Pay button",
      body: `Conversion fell from about 3.4% to a low of ${pct(stats.low.value)} on ${stats.low.date}. Nearly all of the drop is on iOS: version 4.12 went out on Oct 22, and in that build the Apple Pay button didn't show on carts with a promo code.`,
      rowsLabel: "Change in conversion against the week before",
      rows: [
        { name: "iOS app", v: -0.41, hot: true },
        { name: "Android app", v: -0.03 },
        { name: "Web", v: -0.02 },
      ],
      note: "Conversion was back to normal on Oct 27, the day 4.12.1 reached most iOS users. That's roughly 1,180 orders missed over five days.",
      follow: ["Compare iOS app versions", "Show carts with a promo code"],
    };
  }
  return {
    title: "Nothing unusual in these days",
    body: `Conversion averaged ${pct(stats.mean)} across ${stats.days} days${
      stats.change != null ? `, ${signed(stats.change)} against the week before` : ""
    }. No platform, release or campaign moved it more than a point or two.`,
    rowsLabel: "Change in conversion against the week before",
    rows: [
      { name: "iOS app", v: 0.01 },
      { name: "Android app", v: 0.0 },
      { name: "Web", v: -0.01 },
    ],
    note: "Try selecting the dip around Oct 22 to see what changed there.",
    follow: ["Break this down by country", "Compare with last month"],
  };
}

// ---- App ------------------------------------------------------------------

export default function App() {
  const reduce = useReducedMotion();
  const chart = useDialKit("Chart", CHART);
  const sel = useDialKit("Selection", SELECTION);
  const surf = useDialKit("Surfaces", SURFACES);
  const [replayKey, setReplayKey] = useState(0);
  const panel = useDialKit("Answer panel", PANEL, {
    onAction: (path) => path === "replay" && setReplayKey((k) => k + 1),
  });

  const [drag, setDrag] = useState(null); // { a, b } while dragging
  const [range, setRange] = useState(null); // { a, b } once attached
  const [text, setText] = useState("");
  const [asked, setAsked] = useState(null); // { q, range }
  const [phase, setPhase] = useState("idle"); // thinking | answered
  const plotRef = useRef(null);
  const inputRef = useRef(null);
  const mainRef = useRef(null);
  const vw = useViewport();

  const shown = drag || range;
  const band = shown ? { a: Math.min(shown.a, shown.b), b: Math.max(shown.a, shown.b) } : null;

  // Index under the pointer. With no Y axis and a point scale, data spans the plot edge to edge.
  const indexAt = (clientX) => {
    const r = plotRef.current.getBoundingClientRect();
    const w = r.width - MARGIN.left - MARGIN.right;
    const t = (clientX - r.left - MARGIN.left) / w;
    return Math.max(0, Math.min(data.length - 1, Math.round(t * (data.length - 1))));
  };

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    const i = indexAt(e.clientX);
    setDrag({ a: i, b: i });
    const move = (ev) => setDrag((d) => d && { ...d, b: indexAt(ev.clientX) });
    const up = (ev) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const b = indexAt(ev.clientX);
      setDrag(null);
      const lo = Math.min(i, b), hi = Math.max(i, b);
      if (hi - lo >= 1) {
        setRange({ a: lo, b: hi });
        requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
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

  const stats = range ? rangeStats(range.a, range.b) : null;
  const answer = asked ? answerFor(asked.range, asked.stats) : null;
  const gradId = "fill-grad";

  return (
    <div
      className="page"
      style={{
        "--card-r": `${surf.cardRadius}px`,
        "--chip-r": `${surf.chipRadius}px`,
        "--shadow-a": surf.shadow,
        "--accent": chart.line,
      }}
    >
      <motion.main ref={mainRef} className="main" animate={{ x: -shift }} transition={tr}>
        <section className="card" aria-labelledby="chart-title">
          <header className="card-head">
            <div>
              <h1 id="chart-title">Checkout conversion</h1>
              <p className="muted">Share of sessions that ended in an order, last 30 days</p>
            </div>
            <div className="now">
              <span className="now-val">{pct(data[data.length - 1].value)}</span>
              <span className="muted">today</span>
            </div>
          </header>

          <div
            ref={plotRef}
            className={`plot${drag ? " is-dragging" : ""}`}
            style={{ height: chart.height }}
            onPointerDown={onPointerDown}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={MARGIN}>
                <defs>
                  <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={chart.line} stopOpacity={chart.fillTop} />
                    <stop offset="95%" stopColor={chart.line} stopOpacity={chart.fillBottom} />
                  </linearGradient>
                </defs>
                {chart.grid && <CartesianGrid vertical={false} stroke="var(--border)" />}
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={10}
                  minTickGap={28}
                  tick={{ fill: "var(--muted)", fontSize: 12 }}
                />
                <YAxis hide domain={[1.8, 3.8]} />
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
                  content={<ChartTip color={chart.line} radius={surf.tooltipRadius} />}
                />
                <Area
                  dataKey="value"
                  type={chart.curve}
                  stroke={chart.line}
                  strokeWidth={chart.stroke}
                  fill={`url(#${gradId})`}
                  isAnimationActive={false}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }}
                />
              </AreaChart>
            </ResponsiveContainer>
            {drag && Math.abs(drag.b - drag.a) >= 1 && (
              <div className="readout" aria-live="polite">
                {rangeLabel(band.a, band.b)}
              </div>
            )}
          </div>

          <form className="composer" onSubmit={send}>
            <AnimatePresence initial={false}>
              {range && (
                <motion.div
                  key={`${range.a}-${range.b}`}
                  className="chip"
                  initial={reduce ? false : { opacity: 0, scale: 0.95, y: 4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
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
            <div className="field">
              <input
                ref={inputRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={range ? `Ask about ${rangeLabel(range.a, range.b)}` : "Drag across the chart to pick days, then ask"}
                aria-label="Ask about the selected range"
                autoComplete="off"
              />
              <button className="send" type="submit" aria-label="Ask" disabled={!text.trim() || !range}>
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          </form>
        </section>
        <p className="foot muted">Sample data</p>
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
                  <span className="shimmer">Reading {asked.stats.days} days of checkout data</span>
                  <div className="skel" style={{ width: "92%" }} />
                  <div className="skel" style={{ width: "78%" }} />
                  <div className="skel" style={{ width: "85%" }} />
                </div>
              ) : (
                <div className="answer" key={replayKey} aria-live="polite">
                  {[
                    <h2 key="t">{answer.title}</h2>,
                    <p key="b">{answer.body}</p>,
                    <div key="r" className="rows">
                      <div className="rows-label muted">{answer.rowsLabel}</div>
                      {answer.rows.map((r) => (
                        <div className="row" key={r.name}>
                          <span className="row-name">{r.name}</span>
                          <span className="row-track">
                            <span
                              className={`row-bar${r.hot ? " hot" : ""}`}
                              style={{ width: `${Math.max(2, Math.abs(r.v) / 0.45 * 100)}%` }}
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
                  <p className="foot muted">Sample data, written as an example answer.</p>
                </div>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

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
