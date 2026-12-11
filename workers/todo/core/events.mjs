// The timetable (课表): things with a clear time slot, like classes and group meetings, which the week view shows. Not tasks:
// nothing here is ever "done". Kept in doc.extras.events (stored with the board's other settings, so no table of its own):
//   { id, who: "a" | "b" | "both", kind: "class" | "research" | "other", title, place?, start: "10:10", end: "12:00",
//     days: [1, 3] (JS weekdays, 0 = Sunday) with optional from / until ("2026-09-01"), or date: "2026-12-12" for once }
import { invalid, notFound } from "./errors.mjs";
import { newId } from "./doc.mjs";

const WHO = ["a", "b", "both"];
// What kind of entry it is, which decides its colour in the week view: 上课, 科研 (group meetings and the like), 其他
export const KINDS = ["class", "research", "other"];
const ymdOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
function hm(s, what) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s ?? "").trim());
  if (!m || +m[1] > 23 || +m[2] > 59) throw invalid(`${what}要写成 14:00 这样`);
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

/** Applies the fields given in b to a copy of old and checks the result */
function apply(old, b) {
  const e = { ...old };
  if (b.title !== undefined) e.title = String(b.title).trim();
  if (b.who !== undefined) {
    if (!WHO.includes(b.who)) throw invalid("who 只能是 a / b / both");
    e.who = b.who;
  }
  if (b.kind !== undefined) {
    if (!KINDS.includes(b.kind)) throw invalid("类型只能是 class / research / other");
    e.kind = b.kind;
  }
  if (b.place !== undefined) { const p = String(b.place ?? "").trim(); if (p) e.place = p; else delete e.place; }
  if (b.start !== undefined) e.start = hm(b.start, "开始");
  if (b.end !== undefined) e.end = hm(b.end, "结束");
  if (b.days !== undefined) {
    const days = [...new Set((Array.isArray(b.days) ? b.days : []).map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
    if (days.length) { e.days = days; delete e.date; } else delete e.days;
  }
  if (b.date !== undefined) {
    if (b.date) {
      if (!ymdOk(b.date)) throw invalid("日期要写成 2026-12-12");
      e.date = b.date;
      delete e.days;
    } else delete e.date;
  }
  for (const k of ["from", "until"]) {
    if (b[k] === undefined) continue;
    if (!b[k]) { delete e[k]; continue; }
    if (!ymdOk(b[k])) throw invalid("日期要写成 2026-12-12");
    e[k] = b[k];
  }
  if (!e.title) throw invalid("要有名字");
  if (!e.start || !e.end) throw invalid("要有开始和结束时间");
  if (e.end <= e.start) throw invalid("结束要晚于开始");
  if (!e.days?.length && !e.date) throw invalid("要选每周几，或者某一天");
  return e;
}

const listOf = (doc) => (doc.extras ??= {}, doc.extras.events ?? []);

/** Adds an entry; whose it is defaults to the person adding it */
export function addEvent(doc, b = {}, who) {
  const e = { id: newId("e"), ...apply({ who: WHO.includes(who) ? who : "a", kind: "class" }, b) };
  doc.extras.events = [...listOf(doc), e];
  return { op: "add-event", id: e.id, title: e.title };
}

export function updateEvent(doc, id, b = {}) {
  const list = listOf(doc), k = list.findIndex((e) => e.id === id);
  if (k < 0) throw notFound(`没有这一条：${id}`);
  const next = apply(list[k], b);
  if (JSON.stringify(next) === JSON.stringify(list[k])) return null;
  doc.extras.events = list.map((e, j) => (j === k ? next : e));
  return { op: "update-event", id, title: next.title };
}

export function deleteEvent(doc, id) {
  const list = listOf(doc), e = list.find((x) => x.id === id);
  if (!e) throw notFound(`没有这一条：${id}`);
  doc.extras.events = list.filter((x) => x !== e);
  return { op: "delete-event", id, title: e.title };
}
