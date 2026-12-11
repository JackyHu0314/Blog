// Days that come back every year (the anniversary, birthdays), kept in the board's settings as "06-01" or "2025-06-01".
// With a year, the anniversary also counts the days together.
import { pad2, WEEK } from "./due.js";
import { namesOf } from "./people.js";

/** "06-01", "6/1", "2025-06-01" → { y?, mo, d } or null */
export function parseDay(s) {
  const m = /^(?:(\d{4})[-/.])?(\d{1,2})[-/.](\d{1,2})$/.exec(String(s ?? "").trim());
  if (!m) return null;
  const mo = +m[2], d = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return { y: m[1] ? +m[1] : null, mo, d };
}

const startOfDay = (t) => new Date(t.getFullYear(), t.getMonth(), t.getDate());

/** The next time the day comes round (today counts): { at, days, label } */
export function nextYearly(p, now = new Date()) {
  const today = startOfDay(now);
  let at = new Date(today.getFullYear(), p.mo - 1, p.d);
  if (at < today) at = new Date(today.getFullYear() + 1, p.mo - 1, p.d);
  const days = Math.round((at - today) / 86400000);
  return { at, days, label: `${p.mo}月${p.d}日 周${WEEK[at.getDay()]}` };
}

/** The days shown at the top of the date block, soonest first */
export function yearlyDays(doc, now = new Date()) {
  const s = doc.settings ?? {}, n = namesOf(doc), out = [];
  const add = (key, icon, title, raw) => {
    const p = parseDay(raw);
    if (!p) return;
    const next = nextYearly(p, now);
    let extra = "";
    if (key === "anniversary" && p.y) {
      const since = Math.round((startOfDay(now) - new Date(p.y, p.mo - 1, p.d)) / 86400000) + 1;
      if (since > 0) extra = `第 ${since} 天`;
    }
    out.push({ key, icon, title, ...next, extra });
  };
  add("anniversary", "", "纪念日", s.anniversary);
  add("birthdayA", "", `${n.a}生日`, s.birthdayA);
  add("birthdayB", "", `${n.b}生日`, s.birthdayB);
  return out.sort((a, b) => a.days - b.days);
}

export const ymdOf = (p) => `${p.y ?? ""}${p.y ? "-" : ""}${pad2(p.mo)}-${pad2(p.d)}`;
