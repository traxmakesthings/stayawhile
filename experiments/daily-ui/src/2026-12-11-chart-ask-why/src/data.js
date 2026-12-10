// Sample data: 30 days of checkout conversion (%), with a dip on Oct 22-26.
const values = [
  3.38, 3.42, 3.35, 3.46, 3.41, 3.37, 3.44, 3.39, 3.47, 3.43,
  2.91, 2.43, 2.21, 2.29, 2.62,
  3.18, 3.36, 3.44, 3.4, 3.48, 3.45, 3.39, 3.5, 3.46, 3.42,
  3.49, 3.44, 3.51, 3.47, 3.53,
];

const start = new Date(2026, 9, 12); // Oct 12, 2026
const fmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });

export const data = values.map((value, i) => {
  const d = new Date(start);
  d.setDate(start.getDate() + i);
  return { i, date: fmt.format(d), month: d.getMonth(), day: d.getDate(), value };
});

export const DIP = { from: 10, to: 14 }; // Oct 22 to Oct 26

export function rangeLabel(a, b) {
  const A = data[a], B = data[b];
  if (a === b) return A.date;
  return A.month === B.month ? `${A.date}–${B.day}` : `${A.date} – ${B.date}`;
}

const avg = (arr) => arr.reduce((s, d) => s + d.value, 0) / arr.length;

export function rangeStats(a, b) {
  const inRange = data.slice(a, b + 1);
  const before = data.slice(Math.max(0, a - 7), a);
  const mean = avg(inRange);
  const base = before.length ? avg(before) : null;
  const low = inRange.reduce((m, d) => (d.value < m.value ? d : m));
  return {
    days: inRange.length,
    mean,
    base,
    change: base ? (mean - base) / base : null,
    low,
    overlapsDip: a <= DIP.to && b >= DIP.from,
  };
}
