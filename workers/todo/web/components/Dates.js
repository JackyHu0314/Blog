import { html, useState, useEffect } from "../vendor/preact-htm.js";
import { useBoard } from "./ctx.js";
import { Block, Md } from "./ui.js";
import { OPEN } from "../lib/model.js";
import { dueInfo, parseDue, pad2 } from "../lib/due.js";
import { namesOf } from "../lib/people.js";
import { yearlyDays } from "../lib/days.js";

// Date requests (core/dates.mjs). A date is just a time: when it roughly starts and ends. Either person proposes one; the
// other says 答应, suggests another time (which hands it back), or 拒绝. This block is the inbox: requests waiting for me,
// then mine waiting for the other, then dates both agreed to that are still ahead.
const other = (who) => (who === "a" ? "b" : "a");
const pending = (i) => i.ask?.state === "pending" && OPEN.includes(i.status);
// An agreed date stays listed until it has ended
const endAt = (i) => (parseDue(i.ask?.end) ? dueInfo(i.ask.end).at : new Date((dueInfo(i.due)?.at ?? new Date(0)).getTime() + 2 * 3600e3));
const ahead = (i) => i.ask?.state === "accepted" && OPEN.includes(i.status) && endAt(i) > new Date();
const byTime = (a, b) => (dueInfo(a.due)?.at ?? 0) - (dueInfo(b.due)?.at ?? 0);
// datetime-local wants 2026-12-11T14:30; the board stores 2026-12-11 14:30
const toInput = (s) => String(s ?? "").replace(" ", "T");
const hm = (s) => String(s ?? "").slice(11, 16);
const plus = (local, minutes) => {
  const d = new Date(local);
  if (Number.isNaN(d.getTime())) return "";
  d.setMinutes(d.getMinutes() + minutes);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

/** "12月11日 周五 14:30–17:00", with 次日 when it ends after midnight */
export function timeRange(i) {
  const d = dueInfo(i.due);
  if (!d) return i.due ?? "";
  const e = parseDue(i.ask?.end);
  if (!e || e.hh == null) return d.date;
  const nextDay = e.d !== d.p.d || e.mo !== d.p.mo;
  return `${d.date}–${nextDay ? "次日 " : ""}${pad2(e.hh)}:${pad2(e.mm)}`;
}

export function DatesBlock() {
  const { doc, me, ui, setUi } = useBoard();
  const reqs = doc.items.filter(pending).sort(byTime);
  const forMe = reqs.filter((i) => me && i.ask.from !== me), mine = reqs.filter((i) => me && i.ask.from === me);
  const fixed = doc.items.filter(ahead).sort(byTime);
  // The tab title shows how many requests wait for my answer
  useEffect(() => {
    const t = doc.theme?.title || "ToDo";
    document.title = forMe.length ? `(${forMe.length}) ${t}` : t;
  }, [forMe.length, doc.theme?.title]);
  const adding = ui.adding === "date";
  const side = html`<h2>约会</h2>${me ? html`<button class="btn dark date-new" onClick=${() => setUi({ adding: adding ? null : "date", editing: null, dateWhen: null })}>＋ 新约会</button>` : null}`;
  const empty = !forMe.length && !mine.length && !fixed.length && !adding;
  const days = yearlyDays(doc);
  return html`<${Block} id="b-dates" toc="约会" side=${side}>
    ${days.length ? html`<div class="yearly">${days.map((d) => html`<div key=${d.key} class=${`card yday ${d.days === 0 ? "today" : ""}`}>
      <div class="yt">${d.title}</div>
      <div class="yn">${d.days === 0 ? "就是今天" : html`还有 <b>${d.days}</b> 天`}</div>
      <div class="yd">${d.label}${d.extra ? ` · ${d.extra}` : ""}</div>
    </div>`)}</div>` : null}
    ${adding ? html`<div class="card"><${DateForm} key=${ui.dateWhen ?? "new"} /></div>` : null}
    ${forMe.map((i) => html`<${Request} key=${i.id} item=${i} mode="answer" />`)}
    ${mine.map((i) => html`<${Request} key=${i.id} item=${i} mode="wait" />`)}
    ${fixed.length ? html`<div class="card date-fixed"><h3>已确认</h3>${fixed.map((i) => html`<${Fixed} key=${i.id} item=${i} />`)}</div>` : null}
    ${empty ? html`<div class="card"><div class="none" style="padding:0">还没有约会。谁都可以发起，对方确认后才算定下来。</div></div>` : null}
  <//>`;
}

/** The time, large; how long until it starts; the title only when it is not just 约会 */
function When({ item: i }) {
  const d = dueInfo(i.due);
  return html`<div class="date-time">${timeRange(i)}</div>
    <div class="date-when">
      ${d && !d.over ? html`<span class=${d.soon ? "soon" : "rel"}>${d.rel}</span>` : null}
      ${i.title && i.title !== "约会" ? html`<span class="rel"><${Md} text=${i.title} /></span>` : null}
    </div>`;
}

// One pending request. mode answer: it waits for me (答应 / 换个时间 / 拒绝); mode wait: I sent it (撤回)
function Request({ item: i, mode }) {
  const { doc, act } = useBoard();
  const names = namesOf(doc), from = names[i.ask.from], to = names[other(i.ask.from)];
  const [another, setAnother] = useState(false);
  const it = act.date(i.id);
  const head = mode === "answer" ? html`<b class=${`who who-${i.ask.from}`}>${from}</b> 想约你` : html`等 <b class=${`who who-${other(i.ask.from)}`}>${to}</b> 确认`;
  return html`<div class=${`card date-req ${mode}`}>
    <div class="date-head">${head}${i.ask.reply ? html`<span class="date-reply">「${i.ask.reply}」</span>` : null}</div>
    <${When} item=${i} />
    ${another ? html`<${TimeForm} start=${toInput(i.due)} end=${hm(i.ask.end)} label="发回去" onCancel=${() => setAnother(false)}
        onSend=${async (when, end) => { if (await it.answer({ answer: "another", when, end }, "发回去了")) setAnother(false); }} />`
      : mode === "answer" ? html`<div class="row">
          <button class="btn dark" onClick=${() => it.answer({ answer: "yes" }, "答应了")}>答应</button>
          <button class="btn" onClick=${() => setAnother(true)}>换个时间</button>
          <button class="btn" onClick=${() => confirm("拒绝这个约会？") && it.answer({ answer: "no" }, "拒绝了")}>拒绝</button>
        </div>`
      : html`<div class="row"><button class="btn" onClick=${() => confirm("撤回这个约会？") && it.withdraw()}>撤回</button></div>`}
  </div>`;
}

// A date both agreed to: add it to the phone's calendar (the server answers with an .ics file), or call it off
function Fixed({ item: i }) {
  const { act, locate } = useBoard();
  return html`<div class="date-row">
    <div class="body" onClick=${() => locate(i.id)}><${When} item=${i} /></div>
    <div class="tools-row">
      <a class="btn" href=${`/api/dates/${encodeURIComponent(i.id)}/ics`}>加到手机日历</a>
      <button class="btn" onClick=${() => confirm("取消这个约会？") && act.date(i.id).cancel("")}>取消</button>
    </div>
  </div>`;
}

/** Start (date and time) and roughly when it ends (a time; earlier than the start means the next day) */
function TimeForm({ start: s0 = "", end: e0 = "", label, onSend, onCancel }) {
  const [start, setStart] = useState(s0), [end, setEnd] = useState(e0 || (s0 ? plus(s0, 120) : ""));
  const onStart = (v) => { setStart(v); if (!e0 || !end) setEnd(plus(v, 120)); };
  return html`<div class="form date-form">
    <div class="date-fields">
      <label><span>开始</span><input class="input" type="datetime-local" value=${start} onInput=${(e) => onStart(e.target.value)} /></label>
      <label><span>结束</span><input class="input" type="time" value=${end} onInput=${(e) => setEnd(e.target.value)} /></label>
    </div>
    <div class="row"><button class="btn" onClick=${onCancel}>取消</button><button class="btn dark" disabled=${!start} onClick=${() => start && onSend(start, end)}>${label}</button></div>
  </div>`;
}

// Proposing a date: only the time. A click on an empty slot in the week view fills in the start (ui.dateWhen)
function DateForm() {
  const { doc, me, ui, act, setUi } = useBoard();
  const name = namesOf(doc)[other(me)];
  const close = () => setUi({ adding: null, dateWhen: null });
  return html`<${TimeForm} start=${ui.dateWhen ?? ""} label=${`发给${name}`} onCancel=${close}
    onSend=${async (when, end) => { if (await act.date().propose({ when, end }, `发给${name}了`)) close(); }} />`;
}
