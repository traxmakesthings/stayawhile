// Real data: babies born in the US each day of December 2014.
// Source: US Social Security Administration, via FiveThirtyEight's "births" dataset
// (US_births_2000-2014_SSA.csv, github.com/fivethirtyeight/data/tree/master/births).
const values = [
  12584, 13083, 12427, 12384, 11964, 8280, 7196, 11773, 12419, 12203,
  12042, 12001, 8596, 7291, 12013, 12748, 12684, 12816, 12714, 8465,
  7382, 12799, 12604, 9308, 6749, 10386, 8656, 7724, 12811, 13634, 11990,
];

export const SOURCE = {
  label: "US Social Security Administration, via FiveThirtyEight",
  href: "https://github.com/fivethirtyeight/data/tree/master/births",
};

const fmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const wk = new Intl.DateTimeFormat("en-US", { weekday: "short" });

export const data = values.map((value, i) => {
  const d = new Date(2014, 11, 1 + i);
  return {
    i,
    date: fmt.format(d),
    weekday: wk.format(d),
    weekend: d.getDay() === 0 || d.getDay() === 6,
    month: d.getMonth(),
    day: d.getDate(),
    value,
  };
});

export const TOTAL = values.reduce((s, v) => s + v, 0);
export const DIP = { from: 23, to: 25 }; // Dec 24 to Dec 26

export function rangeLabel(a, b) {
  const A = data[a], B = data[b];
  if (a === b) return A.date;
  return A.month === B.month ? `${A.date}–${B.day}` : `${A.date} – ${B.date}`;
}

const avg = (arr) => arr.reduce((s, d) => s + d.value, 0) / arr.length;

// Births follow a weekly rhythm, so compare each range with the same weekdays a week earlier.
export function weekAgo(i) {
  return i >= 7 ? data[i].value / data[i - 7].value - 1 : null;
}

export function rangeStats(a, b) {
  const inRange = data.slice(a, b + 1);
  const base = a >= 7 ? avg(data.slice(a - 7, b - 6)) : null;
  const mean = avg(inRange);
  const low = inRange.reduce((m, d) => (d.value < m.value ? d : m));
  return {
    days: inRange.length,
    mean,
    base,
    change: base ? mean / base - 1 : null,
    low,
    weekends: inRange.filter((d) => d.weekend).length,
    overlapsDip: a <= DIP.to && b >= DIP.from,
  };
}
