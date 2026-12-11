import { html, useState, useEffect } from "../vendor/preact-htm.js";
import { useBoard } from "./ctx.js";
import { OPEN } from "../lib/model.js";
import { dueInfo, parseDue, ymd, pad2, WEEK } from "../lib/due.js";
import { stripMd } from "../lib/md.js";
import { namesOf } from "../lib/people.js";

// Week view, laid out like Apple Calendar (week from Sunday, as in the user's Calendar app): a big month title with ‹ 今天 ›,
// each day's date with the lunar date under it, and blocks on an hour grid with a red line and label at the current time.
// It shows only things with a clear time slot:
// - the timetable (课表, core/events.mjs): classes, group meetings, exams — weekly or on one day
// - dates (core/dates.mjs) that are waiting for an answer (striped, 待定) or agreed
// Tasks and deadlines stay on the cards and in the month view. Blocks are coloured by whose they are, filled with their colour
// and a bar down the left like Apple's events. Clicking a date finds it in its card; clicking a timetable entry edits it;
// clicking an empty slot starts a date request at that time.
const DAY_MIN = 24 * 60;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const sundayOf = (d) => addDays(new Date(d.getFullYear(), d.getMonth(), d.getDate()), -d.getDay());
const toMin = (s) => { const [h, m] = String(s).split(":").map(Number); return h * 60 + m; };
const hhmm = (min) => `${pad2(Math.floor(min / 60) % 24)}:${pad2(min % 60)}`;

// Lunar dates ("初五"; the first day of a lunar month shows the month, "冬月"), from the browser's Chinese calendar
const LUNAR_MONTH = { 一月: "正月", 十一月: "冬月", 十二月: "腊月" };
const NUM = "一二三四五六七八九十";
const lunarDay = (n) => (n <= 10 ? `初${NUM[n - 1]}` : n < 20 ? `十${NUM[n - 11]}` : n === 20 ? "二十" : n < 30 ? `廿${NUM[n - 21]}` : "三十");
let lunarFmt = null;
try { lunarFmt = new Intl.DateTimeFormat("zh-CN-u-ca-chinese", { month: "long", day: "numeric" }); } catch { lunarFmt = null; }
function lunarParts(d) {
  if (!lunarFmt) return null;
  try {
    const parts = lunarFmt.formatToParts(d);
    const day = Number(parts.find((p) => p.type === "day")?.value), month = parts.find((p) => p.type === "month")?.value ?? "";
    return day ? { day, month: LUNAR_MONTH[month] ?? month } : null;
  } catch { return null; }
}
const lunar = (d) => { const p = lunarParts(d); return !p ? "" : p.day === 1 ? p.month : lunarDay(p.day); };

// Times written the way Apple Calendar writes them in Chinese: 上午10:10, 中午12时, 下午2时, 晚上7时
const period = (h) => (h < 6 ? "凌晨" : h < 12 ? "上午" : h === 12 ? "中午" : h < 18 ? "下午" : "晚上");
const apTime = (min, withPeriod = true) => {
  const h = Math.floor(min / 60) % 24, m = min % 60, h12 = h > 12 ? h - 12 : h;
  return `${withPeriod ? period(h) : ""}${h12}${m ? `:${pad2(m)}` : "时"}`;
};
const apRange = (s, e) => `${apTime(s)} – ${apTime(e, period(Math.floor(s / 60)) !== period(Math.floor(e / 60) % 24))}`;
const hourLabel = (h) => (h === 0 ? "午夜" : h === 12 ? "正午" : apTime(h * 60));

const PinIcon = () => html`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5a4.5 4.5 0 0 0-4.5 4.5c0 3.2 4.5 8.5 4.5 8.5s4.5-5.3 4.5-8.5A4.5 4.5 0 0 0 8 1.5Z" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="6" r="1.6" fill="currentColor"/></svg>`;
const ClockIcon = () => html`<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 4.6V8l2.4 1.6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;
const RepeatIcon = () => html`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 7V6a2.5 2.5 0 0 1 2.5-2.5H12M10 1.5l2 2-2 2M13 9v1a2.5 2.5 0 0 1-2.5 2.5H4M6 14.5l-2-2 2-2" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** Overlapping blocks in a day share the width: each gets a lane and the number of lanes in its cluster */
function layout(evts) {
  const out = [];
  let cluster = [], end = -1;
  const flush = () => {
    const lanes = [];
    for (const e of cluster) {
      let k = lanes.findIndex((x) => x <= e.s);
      if (k < 0) { k = lanes.length; lanes.push(0); }
      lanes[k] = e.e;
      e.lane = k;
    }
    for (const e of cluster) e.lanes = lanes.length;
    out.push(...cluster);
    cluster = [];
  };
  for (const e of [...evts].sort((a, b) => a.s - b.s || b.e - a.e)) {
    if (cluster.length && e.s >= end) flush();
    cluster.push(e);
    end = Math.max(end, e.e);
  }
  if (cluster.length) flush();
  return out;
}

/** The blocks of the week, by day: { "2026-12-14": [{ s, e, who, title, place?, weekly?, ev? | i? }] } */
function blocksOf(doc, days) {
  const keys = new Set(days.map(ymd)), out = {};
  const push = (k, x) => { if (keys.has(k)) (out[k] ??= []).push(x); };
  for (const ev of doc.extras?.events ?? []) {
    for (const d of days) {
      const k = ymd(d);
      const on = ev.date ? ev.date === k : ev.days?.includes(d.getDay()) && (!ev.from || k >= ev.from) && (!ev.until || k <= ev.until);
      if (on) push(k, { ev, who: ev.who, kind: ev.kind || "class", title: ev.title, place: ev.place, weekly: !ev.date, s: toMin(ev.start), e: toMin(ev.end) });
    }
  }
  for (const i of doc.items) {
    if (!i.ask || !OPEN.includes(i.status) || !["pending", "accepted"].includes(i.ask.state)) continue;
    const d = dueInfo(i.due);
    if (!d || d.p.hh == null) continue;
    const s = d.p.hh * 60 + d.p.mm, end = parseDue(i.ask.end);
    // an end on a later day is cut at midnight
    const e = end?.hh != null ? (end.d === d.p.d && end.mo === d.p.mo ? end.hh * 60 + end.mm : DAY_MIN) : s + 120;
    push(d.key, { i, who: "both", title: i.title || "约会", pending: i.ask.state === "pending", s, e: Math.min(DAY_MIN, Math.max(e, s + 30)) });
  }
  return out;
}

export function WeekView({ toggle }) {
  const { doc, me, locate, setUi } = useBoard();
  const names = namesOf(doc);
  const [anchor, setAnchor] = useState(null); // null = this week
  const [editing, setEditing] = useState(null); // null | "list" | an entry being edited
  // Whose timetable to show: the other person's by default (to see when they are free), mine, or both. Dates always show
  const [whose, setWhose] = useState(() => { try { return localStorage.getItem("todo.weekWho") || "other"; } catch { return "other"; } });
  const pickWhose = (v) => { setWhose(v); try { localStorage.setItem("todo.weekWho", v); } catch { /* not remembered */ } };
  const showWho = !me || whose === "both" ? null : whose === "me" ? me : me === "a" ? "b" : "a";
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 60_000); return () => clearInterval(t); }, []); // the red line moves
  const now = new Date(), start = anchor ?? sundayOf(now), days = Array.from({ length: 7 }, (_, k) => addDays(start, k));
  const todayKey = ymd(now);
  const blocks = blocksOf(doc, days);
  if (showWho) for (const k of Object.keys(blocks)) blocks[k] = blocks[k].filter((x) => !x.ev || x.who === showWho || x.who === "both");
  // Hours shown: always 8:00 to midnight; anything earlier is drawn from the 8:00 line
  const earliest = 8;
  const hours = Array.from({ length: 24 - earliest }, (_, k) => earliest + k);
  for (const k of Object.keys(blocks)) {
    blocks[k] = blocks[k].filter((x) => x.e > earliest * 60);
    for (const x of blocks[k]) { x.s0 = x.s; x.e0 = x.e; x.s = Math.max(x.s, earliest * 60); }
  }
  const pct = (min) => ((min - earliest * 60) / 60) * 100 / hours.length;
  const mid = days[3], title = `${mid.getFullYear()}年${mid.getMonth() + 1}月`;
  // Clicking an empty slot: a date request starting at that half hour, in the form at the top of the 约会 block
  const propose = (day, e) => {
    if (e.target.closest(".wk-ev")) return;
    const r = e.currentTarget.getBoundingClientRect();
    const min = Math.floor(((e.clientY - r.top) / r.height) * hours.length * 2) * 30 + earliest * 60;
    setUi({ adding: "date", editing: null, dateWhen: `${ymd(day)}T${hhmm(Math.min(min, DAY_MIN - 30))}` });
    setTimeout(() => document.getElementById("b-dates")?.scrollIntoView({ behavior: "smooth", block: "start" }), 30);
  };
  const nowMin = now.getHours() * 60 + now.getMinutes(), showNow = days.some((d) => ymd(d) === todayKey) && nowMin >= earliest * 60;
  return html`<div class="wk" style=${{ "--hours": hours.length }}>
    <div class="wk-top">
      <h2 class="wk-title">${title}</h2>
      <div class="wk-nav">
        ${me ? html`<span class="seg wk-whose-seg">${[["other", names[me === "a" ? "b" : "a"]], ["me", "我"], ["both", "都看"]].map(([v, l]) => html`<button key=${v} class=${whose === v ? "on" : ""} onClick=${() => pickWhose(v)}>${l}</button>`)}</span>` : null}
        <button class=${`wk-pill ${editing ? "on" : ""}`} onClick=${() => setEditing(editing ? null : "list")}>课表</button>
        ${toggle}
        <span class="wk-gap"></span>
        <button class="wk-pill round" title="上一周" onClick=${() => setAnchor(addDays(start, -7))}>‹</button>
        <button class="wk-pill" onClick=${() => setAnchor(null)}>今天</button>
        <button class="wk-pill round" title="下一周" onClick=${() => setAnchor(addDays(start, 7))}>›</button>
      </div>
    </div>
    ${editing ? html`<${Timetable} editing=${editing} setEditing=${setEditing} />` : null}
    <div class="wk-grid wk-head">
      <div class="wk-gutter wk-lm">${lunarParts(days[0])?.month ?? ""}</div>
      ${days.map((d) => html`<div key=${ymd(d)} class=${`wk-day ${ymd(d) === todayKey ? "today" : ""} ${d.getDay() % 6 === 0 ? "weekend" : ""}`}>
        <div class="dl"><span class="dn">${d.getDate()}</span><span class="dw">周${WEEK[d.getDay()]}</span></div>
        <div class="lu">${lunar(d)}</div>
      </div>`)}
    </div>
    <div class="wk-grid wk-body">
      <div class="wk-gutter wk-hours">
        ${hours.map((h) => html`<div key=${h} class=${`hl ${showNow && Math.abs(nowMin - h * 60) < 20 ? "near-now" : ""}`}><span class="lg">${hourLabel(h)}</span><span class="sm">${h}</span></div>`)}
        ${showNow ? html`<div class="wk-now-label" style=${{ top: `${pct(nowMin)}%` }}><span class="lg">${apTime(nowMin)}</span><span class="sm">${hhmm(nowMin)}</span></div>` : null}
      </div>
      ${days.map((d) => {
        const k = ymd(d);
        return html`<div key=${k} class=${`wk-col ${k === todayKey ? "today" : ""}`} title="点空白处发起约会" onClick=${(e) => propose(d, e)}>
          ${layout(blocks[k] ?? []).map((x) => {
            const open = () => (x.i ? locate(x.i.id) : setEditing(x.ev));
            const short = x.e - x.s <= 45;
            // timetable entries are coloured by kind (上课 green, 科研 blue, 其他 orange); dates are purple
            const colour = x.ev ? `kind-${x.kind}` : "who-both";
            // an entry that is not mine says whose it is
            const whose = x.ev && me && x.who !== me ? (x.who === "both" ? "一起" : names[x.who]) : "";
            return html`<button key=${x.ev?.id ?? x.i.id} class=${`wk-ev ${colour} ${x.pending ? "pending" : ""} ${x.i ? "date" : ""} ${short ? "short" : ""}`}
              style=${{ top: `${pct(x.s)}%`, height: `${pct(x.e) - pct(x.s)}%`, left: `${(x.lane / x.lanes) * 100}%`, width: `${100 / x.lanes}%` }}
              title=${`${x.pending ? "待定 · " : ""}${stripMd(x.title)} · ${apRange(x.s0, x.e0)}${x.place ? ` · ${x.place}` : ""}`} onClick=${open}>
              <span class="et">${x.pending ? "待定 · " : ""}${stripMd(x.title)}</span>
              ${x.weekly ? html`<span class="rp"><${RepeatIcon} /></span>` : null}
              ${whose ? html`<span class="ed wk-whose">${whose}</span>` : null}
              ${x.place ? html`<span class="ed"><${PinIcon} />${x.place}</span>` : null}
              <span class="ed"><${ClockIcon} />${apRange(x.s0, x.e0)}</span>
            </button>`;
          })}
          ${k === todayKey && showNow ? html`<div class="wk-now" style=${{ top: `${pct(nowMin)}%` }}></div>` : null}
        </div>`;
      })}
    </div>
  </div>`;
}

// ---- The timetable: a list of entries, and a form to add or change one ----

const WEEKDAYS = [[1, "一"], [2, "二"], [3, "三"], [4, "四"], [5, "五"], [6, "六"], [0, "日"]];
const KIND_LABEL = { class: "上课", research: "科研", other: "其他" };
const whenText = (ev) => (ev.date ? `${Number(ev.date.slice(5, 7))}月${Number(ev.date.slice(8))}日` : `每周${ev.days.map((d) => WEEK[d]).join("、")}`) + ` ${ev.start}–${ev.end}`;

function Timetable({ editing, setEditing }) {
  const { doc, act } = useBoard();
  const n = namesOf(doc), list = doc.extras?.events ?? [];
  const order = (e) => (e.date ? `1${e.date}` : `0${(((e.days?.[0] ?? 0) + 6) % 7)}`) + e.start;
  return html`<div class="wk-tt">
    ${["a", "b", "both"].map((w) => {
      const xs = list.filter((e) => e.who === w).sort((a, b) => order(a).localeCompare(order(b)));
      return xs.length ? html`<div key=${w} class="wk-tt-group"><span class=${`who who-${w}`}>${n[w]}</span>
        ${xs.map((e) => html`<button key=${e.id} class=${`wk-tt-row ${editing?.id === e.id ? "on" : ""}`} onClick=${() => setEditing(e)}>
          <span class=${`kdot kind-${e.kind || "class"}`}></span><span class="t">${e.title}</span><span class="m">${KIND_LABEL[e.kind || "class"]} · ${whenText(e)}${e.place ? ` · ${e.place}` : ""}</span></button>`)}
      </div>` : null;
    })}
    ${list.length ? null : html`<div class="none" style="padding:0 0 6px">课表还是空的。加上课、组会这种有固定时间的安排，周视图里就能看到。</div>`}
    <${EntryForm} key=${editing?.id ?? "new"} entry=${editing?.id ? editing : null} done=${() => setEditing("list")} />
  </div>`;
}

function EntryForm({ entry, done }) {
  const { doc, me, act } = useBoard();
  const n = namesOf(doc);
  const [f, setF] = useState(() => ({
    who: entry?.who ?? me ?? "a", kind: entry?.kind ?? "class", title: entry?.title ?? "", place: entry?.place ?? "",
    once: !!entry?.date, days: entry?.days ?? [], date: entry?.date ?? "", start: entry?.start ?? "", end: entry?.end ?? "",
  }));
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const toggleDay = (d) => set("days", f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d]);
  const body = () => ({ who: f.who, kind: f.kind, title: f.title, place: f.place, start: f.start, end: f.end, ...(f.once ? { date: f.date, days: [] } : { days: f.days, date: "" }) });
  const save = async () => { if (await (entry ? act.event(entry.id).patch(body()) : act.addEvent(body()))) done(); };
  const del = async () => { if (confirm(`删掉“${entry.title}”？`) && (await act.event(entry.id).remove())) done(); };
  return html`<div class="form wk-tt-form">
    <div class="who-pick"><span class="lbl">谁的</span>${["a", "b"].map((k) => html`<button key=${k} type="button" class=${`chip who-${k} ${f.who === k ? "on" : ""}`} onClick=${() => set("who", k)}>${n[k]}</button>`)}</div>
    <div class="who-pick"><span class="lbl">类型</span>${Object.entries(KIND_LABEL).map(([k, l]) => html`<button key=${k} type="button" class=${`chip kind-chip kind-${k} ${f.kind === k ? "on" : ""}`} onClick=${() => set("kind", k)}>${l}</button>`)}</div>
    <input class="input" value=${f.title} placeholder="名字，比如「数分」「组会」" onInput=${(e) => set("title", e.target.value)} />
    <div class="who-pick"><span class="lbl">什么时候</span>
      <button type="button" class=${`chip ${!f.once ? "on" : ""}`} onClick=${() => set("once", false)}>每周</button>
      <button type="button" class=${`chip ${f.once ? "on" : ""}`} onClick=${() => set("once", true)}>某一天</button>
    </div>
    ${f.once ? html`<input class="input" type="date" value=${f.date} onInput=${(e) => set("date", e.target.value)} />`
      : html`<div class="who-pick wk-days">${WEEKDAYS.map(([d, l]) => html`<button key=${d} type="button" class=${`chip ${f.days.includes(d) ? "on" : ""}`} onClick=${() => toggleDay(d)}>${l}</button>`)}</div>`}
    <div class="date-fields wk-times">
      <label><span>开始</span><input class="input" type="time" value=${f.start} onInput=${(e) => set("start", e.target.value)} /></label>
      <label><span>结束</span><input class="input" type="time" value=${f.end} onInput=${(e) => set("end", e.target.value)} /></label>
    </div>
    <input class="input" value=${f.place} placeholder="地点（可以不写）" onInput=${(e) => set("place", e.target.value)} />
    <div class="row">
      ${entry ? html`<button class="btn danger" onClick=${del}>删除</button><span class="grow"></span><button class="btn" onClick=${done}>取消</button>` : null}
      <button class="btn dark" onClick=${save}>${entry ? "保存" : "加到课表"}</button>
    </div>
  </div>`;
}

/** 周 / 月, remembered per browser */
export function useCalendarView() {
  const read = () => { try { return localStorage.getItem("todo.calendarView") || "week"; } catch { return "week"; } };
  const [view, setView] = useState(read);
  const set = (v) => { setView(v); try { localStorage.setItem("todo.calendarView", v); } catch { /* private mode: not remembered */ } };
  const toggle = html`<span class="seg wk-toggle">${[["week", "周"], ["month", "月"]].map(([v, l]) => html`<button key=${v} class=${view === v ? "on" : ""} onClick=${() => set(v)}>${l}</button>`)}</span>`;
  return [view, toggle];
}
