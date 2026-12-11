// First-run onboarding tour: trigger rules, choreographed multi-beat step definitions, temporary in-memory preview data,
// and pure in-memory action handlers so the tour can trigger real board effects (agent check/complete, check-in confetti,
// adding items/sections, switching heroes, popovers) without ever writing to the database.
import { ymd } from "./due.js";
import { repeatDay } from "./repeat.js";

const STORAGE_KEY = "todo.tour.v1";

export function hasSeenTour() {
  try { return localStorage.getItem(STORAGE_KEY) === "1"; } catch { return false; }
}

export function markTourSeen() {
  try { localStorage.setItem(STORAGE_KEY, "1"); } catch {}
}

export function isEmptyBoard(doc) {
  return !!doc && !doc.sections?.length && !doc.groups?.length && !doc.items?.length;
}

/** Auto-start once on a brand-new empty board or on the first visit to the demo site */
export function shouldAutoTour(doc) {
  if (!doc || hasSeenTour()) return false;
  return !!doc.demo || isEmptyBoard(doc);
}

// Element helpers used by step spotlights and beat sub-highlights
const el = (sel) => () => document.querySelector(sel);
const byId = (id) => () => document.getElementById(id);
const calChipFor = (title) => () =>
  [...document.querySelectorAll("#b-calendar .calchip, #b-calendar .ag-item")].find((n) => n.textContent.includes(title)) ?? null;
const todayRepeatDot = () =>
  document.querySelector("#b-repeat .hab .c.today .dot:not(.done):not(.off):not(.future)")
  ?? document.querySelector("#b-repeat .hab .c.today .dot:not(.off)");

/** Ordered tour steps. Each step holds 2-3 timed caption beats; each beat can optionally override the main spotlight
 *  target, highlight a sub-element (sub), or trigger a live choreographed demo (demo) on the isolated preview board */
export const TOUR_STEPS = [
  {
    id: "welcome",
    title: "欢迎使用 ToDo",
    target: () => document.querySelector(".hero") ?? document.querySelector("header .bar"),
    pad: 8,
    radius: 14,
    beats: [
      {
        text: "这是一个给自己和 AI Agent 共用的看板，数据保存在本地单文件数据库里。",
        ms: 3400,
      },
      {
        text: "接下来会用临时示例实时演示各项交互和联动，退出后不会改动你的真实数据。",
        emptyText: "接下来会用临时示例实时演示各项交互和联动，退出后会回到干净的空白看板。",
        ms: 3800,
      },
    ],
  },
  {
    id: "overview",
    title: "顶部概览",
    target: () => document.querySelector("#b-overview .stats") ?? byId("b-overview")(),
    pad: 8,
    radius: 14,
    beats: [
      {
        text: "四张计数卡按状态汇总当前任务：我在做、Agent 在做、等别人和还没做。",
        ms: 3200,
      },
      {
        text: "下方任何状态切换、打卡或交接给 Agent，这里的数字都会实时联动更新。",
        sub: () => document.querySelectorAll("#b-overview .stat")[1] ?? null,
        ms: 3400,
      },
    ],
  },
  {
    id: "agent",
    title: "Agent 任务置顶",
    target: () => document.querySelector("#b-agent .agent-grid") ?? byId("b-agent")(),
    pad: 10,
    radius: 14,
    beats: [
      {
        text: "交给 Agent 的事会按「上次看」从久到近排在顶部，超过阈值会标黄提醒。",
        sub: el('[data-agent-card="tour-i1"] .stale'),
        ms: 3200,
      },
      {
        text: "双击卡片记下「看过了」，播放水波反馈并自动浮到队尾，超时提醒随之消除。",
        demo: "agent-seen",
        ms: 3600,
      },
      {
        text: "拖动底部滑块即可标记完成并触发退场动效，右上角还能定位、收回或编辑。",
        sub: el('[data-agent-card="tour-i2"] .ag-done'),
        demo: "agent-done",
        ms: 4200,
      },
    ],
  },
  {
    id: "items",
    title: "分区、卡片与状态",
    target: el('main section.block[id="b-s-tour-s-dev"] .card'),
    pad: 8,
    radius: 14,
    preferSide: "left",
    beats: [
      {
        text: "点左侧状态框切换进度、挂给 Agent、设截止日期或重复，菜单会从按钮里展开。",
        sub: el('.item[data-id="tour-i3"] .pill'),
        demo: "open-status",
        ms: 3400,
      },
      {
        text: "点底部「＋ 添加」直接回车就能快速新建任务，标题和备注支持行内 Markdown。",
        sub: el('main section.block[id="b-s-tour-s-dev"] .card .add'),
        demo: "add-item",
        ms: 3800,
      },
      {
        text: "点截止日期调出小日历，支持时刻与 AoE，设置后会自动同步到上方月历。",
        sub: el('.item[data-id="tour-i3"] .due'),
        demo: "open-picker",
        ms: 3600,
      },
    ],
  },
  {
    id: "repeat",
    title: "每日打卡",
    target: el("#b-repeat .card"),
    pad: 8,
    radius: 14,
    beats: [
      {
        text: "设为重复的任务会自动汇成周表，支持按星期排期和自定义每天几点刷新。",
        sub: el("#b-repeat .hab .nm"),
        ms: 3000,
      },
      {
        text: "点圆点直接打卡或补卡，触发庆祝动效，连击天数和本周完成数即时递增。",
        sub: todayRepeatDot,
        demo: "check-in",
        ms: 3600,
      },
    ],
  },
  {
    id: "calendar",
    title: "月历与卡片联动",
    target: el("#b-calendar .card"),
    pad: 8,
    radius: 14,
    preferSide: "left",
    beats: [
      {
        text: "卡片里设了截止日期的任务都会自动标在月历上，AoE 会自动换算成本地日期。",
        sub: calChipFor("梳理看板分类"),
        ms: 3400,
      },
      {
        text: "点月历上的任意一条，页面会直接滚动定位回原卡片，并短暂高亮那一行。",
        target: el('.item[data-id="tour-i3"]'),
        sub: el('.item[data-id="tour-i3"] .due'),
        demo: "locate-item",
        pad: 10,
        radius: 12,
        preferSide: "bottom",
        ms: 3600,
      },
    ],
  },
  {
    id: "done",
    title: "最近做完",
    target: el("#b-done .card"),
    pad: 8,
    radius: 14,
    preferSide: "left",
    beats: [
      {
        text: "完成的任务按天归档在这里，提供两周柱状图和热力图两种视图，点柱子跳到那天。",
        sub: el("#b-done .dn-bars"),
        ms: 3200,
      },
      {
        text: "图表右上角还藏着一个小彩蛋按钮，点一下会触发多米诺骨牌（热力图里是贪吃蛇）。",
        sub: el("#b-done .egg"),
        demo: "play-egg",
        ms: 4800,
      },
    ],
  },
  {
    id: "edit",
    title: "编辑布局",
    ui: { editMode: true, settings: false },
    target: () => document.querySelector("header .tbtn.edit-btn") ?? document.querySelector(".addblock"),
    pad: 6,
    radius: 10,
    beats: [
      {
        text: "点顶栏「编辑布局」进入排版模式，可以增删排序分区与卡片，也能改年度目标。",
        ms: 3200,
      },
      {
        text: "头图下方会出现样式滑块，内置 11 种交互式 Canvas 动画，点两侧名称就能切换。",
        target: () => [document.querySelector(".hero"), document.querySelector(".hero-picker")].filter(Boolean),
        sub: el(".hero-picker"),
        demo: "switch-hero",
        pad: 8,
        radius: 14,
        ms: 3600,
      },
      {
        text: "页面最底部可以直接新增分区，新分区会自动带一张卡片，马上就能往里加任务。",
        target: el(".addblock"),
        sub: el(".addblock"),
        demo: "add-section",
        pad: 8,
        radius: 14,
        ms: 3800,
      },
    ],
  },
  {
    id: "settings",
    title: "外观与更多设置",
    ui: { editMode: false, settings: true },
    target: el(".drawer"),
    pad: 4,
    radius: 20,
    preferSide: "left",
    beats: [
      {
        text: "明暗主题、字体字号、页面宽度、Agent 卡片交互方式和完成动效都能在这里实时调节。",
        demo: "drawer-top",
        ms: 3400,
      },
      {
        text: "往下翻还能配置 Canvas 作业同步、自定义 CSS，以及随时从底部重新打开本引导。",
        sub: () => [...document.querySelectorAll(".drawer button")].find((b) => b.textContent.includes("重新查看新手引导")) ?? null,
        demo: "drawer-bottom",
        ms: 3600,
      },
    ],
  },
];

// ---- Temporary preview data & pure in-memory edits for the tour sandbox ----

const MIN = 60e3, H = 60 * MIN, D = 24 * H;

/** Builds a compact, realistic in-memory board for the tour. Keeps the user's current light/dark mode, title and font
 *  while turning on the main blocks so every choreographed step has concrete targets */
export function tourSampleDoc(base = {}, now = new Date()) {
  const t0 = now.getTime(), iso = (ms) => new Date(ms).toISOString(), ago = (ms) => iso(t0 - ms);
  const y = now.getFullYear(), mo = now.getMonth(), d = now.getDate();
  const due = (days, time = "") => `${ymd(new Date(y, mo, d + days))}${time ? ` ${time}` : ""}`;
  const doneAt = (back, k) => {
    if (back === 0) {
      const day0 = new Date(y, mo, d).getTime();
      return iso(day0 + Math.max(MIN, (t0 - day0) * (0.45 + 0.2 * (k % 2))));
    }
    return iso(new Date(y, mo, d - back, 11 + ((k * 4) % 9), (k * 13) % 60).getTime());
  };
  const checkins = (repeat, streak) => {
    const t = repeatDay(repeat, now), baseDay = new Date(t.getFullYear(), t.getMonth(), t.getDate()), out = [];
    for (let k = 1; k <= 14 && out.length < streak; k++) {
      const day = new Date(baseDay.getFullYear(), baseDay.getMonth(), baseDay.getDate() - k);
      if (repeat.days.includes(day.getDay())) out.push(ymd(day));
    }
    return out.sort();
  };

  const sections = [
    { id: "tour-s-dev", title: "项目", sub: "示例分区，退出引导后恢复原状", note: "", order: 10, hidden: false },
    { id: "tour-s-life", title: "日常", sub: "", note: "", order: 20, hidden: false },
  ];
  const groups = [
    { id: "tour-g-main", section: "tour-s-dev", title: "核心迭代", note: "", order: 10 },
    { id: "tour-g-ops", section: "tour-s-dev", title: "文档与发布", note: "", order: 20 },
    { id: "tour-g-daily", section: "tour-s-life", title: "日常", note: "", order: 10, plain: true },
  ];

  const daily = { days: [0, 1, 2, 3, 4, 5, 6] };
  const weekday = { days: [1, 2, 3, 4, 5], time: "09:00" };
  const items = [
    {
      id: "tour-i1", group: "tour-g-main", title: "补齐接口异常的回归测试", status: "agent", note: "",
      order: 10, createdAt: ago(2 * D), updatedAt: ago(6 * H),
      agent: { where: "Claude Code", note: "跑完后把失败用例整理成列表", since: ago(16 * H), lastSeen: ago(6 * H) },
    },
    {
      id: "tour-i2", group: "tour-g-ops", title: "整理部署说明与配置项清单", status: "agent", note: "",
      order: 10, createdAt: ago(1 * D), updatedAt: ago(35 * MIN),
      agent: { where: "Codex", note: "核对环境变量默认值", since: ago(3 * H), lastSeen: ago(35 * MIN) },
    },
    {
      id: "tour-i3", group: "tour-g-main", title: "梳理看板分类和常用标签", status: "doing", note: "把最常用的几条线拆成独立卡片",
      order: 20, createdAt: ago(3 * D), updatedAt: ago(2 * H), due: due(2, "20:00"),
    },
    {
      id: "tour-i4", group: "tour-g-main", title: "确认下周联调接口字段", status: "waiting", note: "", waitingOn: "前端同事反馈",
      order: 30, createdAt: ago(4 * D), updatedAt: ago(5 * H), due: due(5),
    },
    {
      id: "tour-i5", group: "tour-g-ops", title: "发布前核对备份脚本", status: "todo", note: "",
      order: 20, createdAt: ago(5 * D), updatedAt: ago(1 * D), due: due(9, "23:59 AoE"),
    },
    {
      id: "tour-i6", group: "tour-g-daily", title: "阅读技术文章 30 分钟", status: "todo", note: "",
      order: 10, createdAt: ago(20 * D), updatedAt: ago(1 * D), repeat: weekday, doneDates: checkins(weekday, 4),
    },
    {
      id: "tour-i7", group: "tour-g-daily", title: "运动拉伸 20 分钟", status: "todo", note: "",
      order: 20, createdAt: ago(15 * D), updatedAt: ago(1 * D), repeat: daily, doneDates: checkins(daily, 5),
    },
    // Recent completions so the "recently done" chart has visible bars and dominoes
    ...[
      ["tour-d1", "tour-g-main", "完成数据库初始化与本地启动", 0, 0],
      ["tour-d2", "tour-g-ops", "配置反代与 HTTPS 证书", 1, 1],
      ["tour-d3", "tour-g-main", "整理本周待办清单", 2, 2],
      ["tour-d4", "tour-g-daily", "归档上个月的笔记", 4, 3],
      ["tour-d5", "tour-g-ops", "检查自动备份定时任务", 6, 4],
      ["tour-d6", "tour-g-main", "补充启动脚本健康检查", 8, 5],
      ["tour-d7", "tour-g-daily", "整理常用快捷键清单", 10, 6],
    ].map(([id, group, title, back, k]) => {
      const at = doneAt(back, k);
      return { id, group, title, status: "done", note: "", order: 50 + k * 10, createdAt: iso(Date.parse(at) - 2 * D), updatedAt: at, doneAt: at };
    }),
  ];

  const theme = {
    ...(base.theme ?? {}),
    showStats: true,
    showRepeat: true,
    showCalendar: true,
    showDone: true,
    hero: true,
    heroStyle: base.theme?.heroStyle || "landscape",
    agentCols: 2,
    agentCard: "gesture",
    agentDone: "slide",
    agentFx: "shatter",
    checkFx: "confetti",
    seenFx: "ripple",
    agentMove: "lift",
    closedMode: "recent",
    recentDays: 3,
    doneChart: "bars",
  };
  return {
    version: 2,
    rev: base.rev ?? 0,
    updatedAt: ago(3 * MIN),
    sections,
    groups,
    items,
    places: [
      { name: "Claude Code", lastUsed: ago(16 * H), uses: 5 },
      { name: "Codex", lastUsed: ago(3 * H), uses: 3 },
    ],
    extras: { yearGoalsTitle: "", yearGoals: ["建立稳定的日常节奏", "把重复流程交给自动化工具"] },
    theme,
    settings: { ...(base.settings ?? {}), staleHours: 3 },
    demo: base.demo,
  };
}

/** Pure in-memory handler for the few API calls triggered by real components during the choreographed tour */
export function applyTourCall(doc, method, path, body = {}) {
  const next = structuredClone(doc);
  const now = new Date().toISOString();
  if (method === "PATCH" && path === "/api/theme") {
    next.theme = { ...next.theme, ...body };
  } else if (method === "POST" && path === "/api/items") {
    const id = `tour-new-${Date.now().toString(36)}`;
    const maxOrder = Math.max(0, ...next.items.filter((i) => i.group === body.group).map((i) => i.order ?? 0));
    next.items.push({ id, group: body.group, title: body.title, status: "todo", note: "", order: maxOrder + 10, createdAt: now, updatedAt: now });
  } else if (method === "POST" && path === "/api/sections") {
    const sid = `tour-s-new-${Date.now().toString(36)}`, gid = `tour-g-new-${Date.now().toString(36)}`;
    const maxOrder = Math.max(0, ...next.sections.map((s) => s.order ?? 0));
    next.sections.push({ id: sid, title: body.title, sub: "", note: "", order: maxOrder + 10, hidden: false });
    next.groups.push({ id: gid, section: sid, title: body.title, note: "", order: 10, plain: true });
  } else if (method === "PATCH" && path.startsWith("/api/items/")) {
    const id = decodeURIComponent(path.slice("/api/items/".length));
    const it = next.items.find((x) => x.id === id);
    if (it) {
      if (body.seen && it.agent) {
        const latest = Math.max(Date.now(), ...next.items.map((x) => (Date.parse(x.agent?.lastSeen ?? "") || 0) + 1));
        it.agent.lastSeen = new Date(latest).toISOString();
      }
      if (body.status) {
        it.status = body.status;
        if (body.status === "done") it.doneAt = now;
      }
      if (body.due !== undefined) it.due = body.due;
      it.updatedAt = now;
    }
  } else if (method === "POST" && path.endsWith("/check") && path.startsWith("/api/items/")) {
    const id = decodeURIComponent(path.slice("/api/items/".length, -"/check".length));
    const it = next.items.find((x) => x.id === id);
    if (it && body.date) {
      const set = new Set(it.doneDates ?? []);
      if (body.done === false) set.delete(body.date);
      else set.add(body.date);
      it.doneDates = [...set].sort();
      it.updatedAt = now;
    }
  }
  next.rev = (next.rev ?? 0) + 1;
  next.updatedAt = now;
  return next;
}
