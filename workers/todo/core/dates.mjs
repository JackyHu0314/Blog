// Date requests (约会申请) on a couple board: either person proposes a date (what, when, where); the other answers yes, no, or
// "how about another time", which hands the request back the other way. Nothing is fixed until the other person says yes.
//
// A request is just a time: when it starts and roughly when it ends. It is an item in the date card, titled 约会 unless
// given another title, owned by both (who: "both"), with its start as the due date and
//   item.ask = { from: "a" | "b", state: "pending" | "accepted" | "declined" | "cancelled", end?, place?, reply?, at }
// end: "2026-12-11 17:00" (an end at or before the start time means the next day)
// from: who is asking now (after "another time" it is the one who suggested it); reply: the last answer's words; at: when the
// request was last made or answered.
// - pending: waiting for the person who is not `from`; only they can answer, only `from` can withdraw (withdrawn = deleted)
// - accepted: fixed; it is an ordinary item from then on (done once it has happened), and either can call it off
// - declined / cancelled: the item is dropped, with the reply as its reason
import { fail, invalid } from "./errors.mjs";
import { nowIso, newId, nextOrder, getItem } from "./doc.mjs";
import { addSection } from "./board.mjs";
import { itemsOf, sectionOf } from "../web/lib/model.js";
import { parseDue } from "../web/lib/due.js";

const PEOPLE = ["a", "b"];
const needPerson = (who) => { if (!PEOPLE.includes(who)) throw fail(403, "要先登录"); };
const other = (who) => (who === "a" ? "b" : "a");

/** "2026-12-11T14:30" or "2026-12-11 14:30" → "2026-12-11 14:30"; a date request needs a day and a time */
export function normalizeWhen(when) {
  const s = String(when ?? "").trim().replace("T", " ");
  const p = parseDue(s);
  if (!p || p.hh == null || !/^\d{4}-/.test(s)) throw invalid("时间要写成 2026-12-11 14:30 这样，要有日期和几点");
  return `${p.y}-${String(p.mo).padStart(2, "0")}-${String(p.d).padStart(2, "0")} ${String(p.hh).padStart(2, "0")}:${String(p.mm).padStart(2, "0")}`;
}

/** The card date requests go into: settings.dateGroup, else a card (or a section's own card) called 约会, else a new section */
export function dateCard(doc) {
  const named = (g) => g.title === "约会" || (g.plain && sectionOf(doc, g.section)?.title === "约会");
  const g = doc.groups.find((x) => x.id === doc.settings?.dateGroup) ?? doc.groups.find(named);
  if (g) return g;
  addSection(doc, { title: "约会" });
  return doc.groups.at(-1);
}

const clean = (s) => String(s ?? "").trim();

/** The end of a date: "17:00" (same day as the start, or the next day if not after it), or a full date and time */
export function normalizeEnd(start, end) {
  const e = clean(end).replace("T", " ");
  if (!e) return undefined;
  const hm = /^(\d{1,2}):(\d{2})$/.exec(e);
  const full = hm ? `${start.slice(0, 10)} ${hm[1].padStart(2, "0")}:${hm[2]}` : normalizeWhen(e);
  const at = (s) => new Date(s.replace(" ", "T") + ":00Z").getTime(); // only compared with each other
  if (at(full) > at(start)) return full;
  if (!hm) throw invalid("结束要晚于开始");
  const next = new Date(at(full) + 86400000).toISOString();
  return `${next.slice(0, 10)} ${next.slice(11, 16)}`;
}

/** Proposes a date: { title, when, place?, note? } from who */
export function proposeDate(doc, { title, when, end, place, note } = {}, who) {
  needPerson(who);
  const due = normalizeWhen(when), until = normalizeEnd(due, end), g = dateCard(doc), t = nowIso();
  const item = {
    id: newId(), group: g.id, title: clean(title) || "约会", status: "todo", note: clean(note), order: nextOrder(itemsOf(doc, g.id)),
    createdAt: t, updatedAt: t, due, who: "both",
    ask: { from: who, state: "pending", at: t, ...(until ? { end: until } : {}), ...(clean(place) ? { place: clean(place) } : {}) },
  };
  doc.items.push(item);
  return { op: "propose-date", id: item.id, title: item.title, when: due, from: who };
}

/** Answers a request: { answer: "yes" | "no" | "another", when?, end?, reply?, place?, title? } — only the person asked can
 *  answer. "another" proposes a new time back (end defaults to the same length as before) */
export function answerDate(doc, id, { answer, reply, when, end, place, title } = {}, who) {
  needPerson(who);
  const item = getItem(doc, id), ask = item.ask;
  if (!ask) throw invalid("这一条不是约会申请");
  if (ask.state !== "pending") throw fail(409, "这个约会已经回复过了");
  if (ask.from === who) throw fail(403, "自己发起的要等对方回复");
  const t = nowIso(), r = clean(reply);
  item.updatedAt = t;
  if (answer === "yes") {
    item.ask = { ...ask, state: "accepted", at: t, ...(r ? { reply: r } : {}) };
    return { op: "accept-date", id, title: item.title, when: item.due };
  }
  if (answer === "no") {
    item.ask = { ...ask, state: "declined", at: t, ...(r ? { reply: r } : {}) };
    item.status = "dropped";
    item.reason = r || "拒绝了";
    return { op: "decline-date", id, title: item.title };
  }
  if (answer === "another") {
    const due = normalizeWhen(when ?? item.due);
    const next = { from: who, state: "pending", at: t };
    const until = end !== undefined ? normalizeEnd(due, end) : shiftEnd(item.due, ask.end, due);
    if (until) next.end = until;
    const p = place === undefined ? ask.place : clean(place);
    if (p) next.place = p;
    if (r) next.reply = r;
    item.ask = next;
    item.due = due;
    if (clean(title)) item.title = clean(title);
    return { op: "counter-date", id, title: item.title, when: due, from: who };
  }
  throw invalid("answer 只能是 yes / no / another");
}

/** Takes back a request that has not been answered (only the person who sent it) */
export function withdrawDate(doc, id, who) {
  needPerson(who);
  const item = getItem(doc, id);
  if (item.ask?.state !== "pending") throw fail(409, "已经回复过了，撤不回来了；定好的可以取消");
  if (item.ask.from !== who) throw fail(403, "只能撤回自己发起的");
  doc.items = doc.items.filter((i) => i !== item);
  return { op: "withdraw-date", id, title: item.title };
}

/** Calls off a date both agreed to: { reason? } (either person) */
export function cancelDate(doc, id, { reason } = {}, who) {
  needPerson(who);
  const item = getItem(doc, id);
  if (item.ask?.state !== "accepted") throw fail(409, "只有定好的约会才能取消");
  const t = nowIso(), r = clean(reason);
  item.ask = { ...item.ask, state: "cancelled", at: t, by: who, ...(r ? { reply: r } : {}) };
  item.status = "dropped";
  item.reason = r || "取消了";
  item.updatedAt = t;
  return { op: "cancel-date", id, title: item.title, by: who };
}

/** Keeps a date's length when only its start moves */
function shiftEnd(oldStart, oldEnd, newStart) {
  if (!oldEnd) return undefined;
  const at = (s) => new Date(s.replace(" ", "T") + ":00Z").getTime();
  const e = new Date(at(newStart) + (at(oldEnd) - at(oldStart))).toISOString();
  return `${e.slice(0, 10)} ${e.slice(11, 16)}`;
}

export { other as otherPerson };
