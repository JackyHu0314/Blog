// The board as an MCP server for AI agents (Codex and the like), at POST /mcp with Authorization: Bearer <agent key>.
// Built for agents on a small token budget: six tools with short descriptions, and every answer is a few lines of plain
// text, never the whole board. Streamable HTTP, answered as plain JSON (no event stream), no sessions.
// The tools change the board through the same edits the web page uses (core/edits.mjs), logged under the key's owner.
import { OPEN, sections as sectionsOf, groupsOf } from "../web/lib/model.js";
import { namesOf } from "../web/lib/people.js";
import { dueInfo, ymd, WEEK } from "../web/lib/due.js";

const VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const str = { type: "string" };
const TOOLS = [
  { name: "overview", description: "看板概况：我的待办、等我回复的约会、今天的安排", inputSchema: { type: "object", properties: {} } },
  {
    name: "add_todo", description: "加一条待办",
    inputSchema: { type: "object", properties: { title: str, owner: { type: "string", enum: ["me", "ta", "both"], description: "谁的，默认 me" } }, required: ["title"] },
  },
  { name: "complete_todo", description: "把待办标成做完，id 来自 overview", inputSchema: { type: "object", properties: { id: str }, required: ["id"] } },
  {
    name: "list_schedule", description: "列出一周的课表和已确认的约会",
    inputSchema: { type: "object", properties: { week: { type: "integer", description: "0 本周，1 下周，-1 上周" } } },
  },
  {
    name: "add_schedule", description: "加课表：每周固定的时间段，或某一天的一次",
    inputSchema: {
      type: "object",
      properties: {
        title: str,
        weekdays: { type: "array", items: { type: "integer" }, description: "每周几，1-7 是周一到周日" },
        date: { type: "string", description: "只有一次时填，如 2026-12-20" },
        start: { type: "string", description: "如 14:00" }, end: { type: "string", description: "如 15:50" },
        place: str, kind: { type: "string", enum: ["class", "research", "other"], description: "上课/科研/其他，默认 class" },
      },
      required: ["title", "start", "end"],
    },
  },
  { name: "remove_schedule", description: "删一条课表，id 来自 list_schedule", inputSchema: { type: "object", properties: { id: str }, required: ["id"] } },
];

const other = (w) => (w === "a" ? "b" : "a");
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const md = (d) => `${d.getMonth() + 1}/${d.getDate()} 周${WEEK[d.getDay()]}`;
// "Today" for the two of them is in China, whatever time zone the Worker runs in
const chinaNow = () => { const t = new Date(Date.now() + 8 * 3600e3); return new Date(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), t.getUTCHours(), t.getUTCMinutes()); };

/** The card a todo goes into: the section named after its owner (or 一起), else the first card */
function cardFor(doc, owner) {
  const s = sectionsOf(doc).find((x) => x.title === owner);
  return (s && groupsOf(doc, s.id)[0]) ?? doc.groups[0];
}

/** Timetable entries and agreed dates on a day: "10:10–12:00 体育 @西南运动场（Jacky）" */
function dayLines(doc, day, withIds = false) {
  const n = namesOf(doc), k = ymd(day), out = [];
  for (const ev of doc.extras?.events ?? []) {
    const on = ev.date ? ev.date === k : ev.days?.includes(day.getDay()) && (!ev.from || k >= ev.from) && (!ev.until || k <= ev.until);
    if (on) out.push([ev.start, `${ev.start}–${ev.end} ${ev.title}${ev.place ? ` @${ev.place}` : ""}（${n[ev.who] ?? ""}）${withIds ? ` [${ev.id}]` : ""}`]);
  }
  for (const i of doc.items) {
    if (i.ask?.state !== "accepted" || !OPEN.includes(i.status)) continue;
    const d = dueInfo(i.due);
    if (d?.key === k) out.push([i.due.slice(11), `${i.due.slice(11)}${i.ask.end ? `–${i.ask.end.slice(11)}` : ""} 约会`]);
  }
  return out.sort((a, b) => a[0].localeCompare(b[0])).map((x) => x[1]);
}

function overview(doc, who) {
  const n = namesOf(doc), today = chinaNow();
  const mine = doc.items.filter((i) => OPEN.includes(i.status) && !i.ask && (i.who === who || i.who === "both"));
  const asks = doc.items.filter((i) => i.ask?.state === "pending" && OPEN.includes(i.status) && i.ask.from !== who);
  const lines = [`我是${n[who]}。`, `待办（${mine.length}）：`, ...mine.map((i) => `- ${i.id} ${i.title}${i.who === "both" ? "（一起）" : ""}${i.repeat?.days?.length ? "（打卡）" : ""}`)];
  if (asks.length) lines.push("等我回复的约会（去网页上回）：", ...asks.map((i) => `- ${i.due}${i.ask.end ? `–${i.ask.end.slice(11)}` : ""}（${n[i.ask.from]}发起）`));
  const todayLines = dayLines(doc, today);
  lines.push(`今天 ${md(today)}：${todayLines.length ? "" : "没有安排"}`, ...todayLines.map((l) => `- ${l}`));
  return lines.join("\n");
}

function schedule(doc, week = 0) {
  const today = chinaNow(), start = addDays(today, -today.getDay() + 7 * (Number(week) || 0));
  return Array.from({ length: 7 }, (_, k) => addDays(start, k))
    .map((d) => { const ls = dayLines(doc, d, true); return ls.length ? `${md(d)}\n${ls.map((l) => `- ${l}`).join("\n")}` : `${md(d)}：无`; })
    .join("\n");
}

/** Runs one tool. edit(method, path, body) applies a change as the key's owner and returns { status, body } */
async function call(name, args, { doc, who, edit }) {
  const n = namesOf(doc), fail = (r) => { throw new Error(r.body?.error ?? "出错了"); };
  switch (name) {
    case "overview": return overview(doc, who);
    case "list_schedule": return schedule(doc, args.week);
    case "add_todo": {
      const owner = args.owner === "ta" ? other(who) : args.owner === "both" ? "both" : who;
      const g = cardFor(doc, owner === "both" ? "一起" : n[owner]);
      const r = await edit("POST", "/api/items", { group: g.id, title: args.title, who: owner });
      if (r.status !== 200) fail(r);
      const it = r.body.items.filter((i) => i.title === String(args.title).trim()).at(-1);
      return `已加：${it?.id ?? ""} ${args.title}（${owner === "both" ? "一起" : n[owner]}）`;
    }
    case "complete_todo": {
      const r = await edit("PATCH", `/api/items/${encodeURIComponent(args.id)}`, { status: "done" });
      if (r.status !== 200) fail(r);
      const it = r.body.items.find((i) => i.id === args.id);
      return it?.repeat?.days?.length ? `今天打卡了：${it.title}` : `做完了：${it?.title ?? args.id}`;
    }
    case "add_schedule": {
      const body = { title: args.title, start: args.start, end: args.end, place: args.place ?? "", kind: args.kind ?? "class" };
      if (args.date) body.date = args.date;
      else body.days = (args.weekdays ?? []).map((d) => Number(d) % 7);
      const r = await edit("POST", "/api/events", body);
      if (r.status !== 200) fail(r);
      const ev = r.body.extras.events.at(-1);
      const when = ev.date ?? `每周${ev.days.map((d) => WEEK[d]).join("、")}`;
      return `已加课表：${ev.id} ${when} ${ev.start}–${ev.end} ${ev.title}`;
    }
    case "remove_schedule": {
      const r = await edit("DELETE", `/api/events/${encodeURIComponent(args.id)}`, {});
      if (r.status !== 200) fail(r);
      return `删了：${args.id}`;
    }
    default: throw new Error(`没有这个工具：${name}`);
  }
}

const reply = (id, result) => ({ jsonrpc: "2.0", id, result });
const error = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });

/** One JSON-RPC message → its answer, or null for a notification */
async function handle(m, ctx) {
  if (m?.id === undefined || m.id === null) return null; // notifications (initialized, cancelled) need no answer
  switch (m.method) {
    case "initialize": {
      const v = VERSIONS.includes(m.params?.protocolVersion) ? m.params.protocolVersion : VERSIONS[0];
      return reply(m.id, { protocolVersion: v, capabilities: { tools: {} }, serverInfo: { name: "couple-todo", version: "1.0.0" },
        instructions: "两个人共用的待办看板。先用 overview 看概况；时间都是北京时间。" });
    }
    case "ping": return reply(m.id, {});
    case "tools/list": return reply(m.id, { tools: TOOLS });
    case "tools/call": {
      try {
        const doc = await ctx.getDoc();
        const text = await call(m.params?.name, m.params?.arguments ?? {}, { ...ctx, doc });
        return reply(m.id, { content: [{ type: "text", text }] });
      } catch (err) {
        return reply(m.id, { content: [{ type: "text", text: err.message }], isError: true });
      }
    }
    default: return error(m.id, -32601, `Method not found: ${m.method}`);
  }
}

/** POST /mcp. ctx = { who, getDoc(), edit(method, path, body) } */
export async function handleMcp(req, ctx) {
  let msg;
  try { msg = JSON.parse(await req.text()); } catch {
    return Response.json(error(null, -32700, "Parse error"), { status: 400 });
  }
  const answers = (await Promise.all([msg].flat().map((m) => handle(m, ctx)))).filter(Boolean);
  if (!answers.length) return new Response(null, { status: 202 });
  return Response.json(Array.isArray(msg) ? answers : answers[0]);
}
