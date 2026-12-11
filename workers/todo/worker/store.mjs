// Storage: the board and its log in the SQLite database built into the Durable Object (ctx.storage.sql).
// Ported from upstream core/store.mjs (node:sqlite). The business rules never see the database: they change a plain document
// (see core/doc.mjs), and this file maps the document to tables and back. Every change goes through mutate(): in one
// transaction it reads the board, lets fn change the document, and writes back only the rows that changed, with the log
// entries fn returns.
//
// Differences from upstream:
// - a Durable Object runs one request at a time, so there is no WAL, busy_timeout or BEGIN IMMEDIATE: transactions are
//   ctx.storage.transactionSync, and the schema version lives in its own table instead of PRAGMA user_version
// - items have a who column: whose item it is ("a", "b" or "both"; NULL = nobody in particular), and an ask column (JSON):
//   the state of a date request (core/dates.mjs)
import { nowIso } from "../core/doc.mjs";
import { normalize } from "../core/schema.mjs";

// The schema: step n takes the database from version n to n + 1, so a change to the schema is a step added at the end
const MIGRATIONS = [`
  CREATE TABLE sections (id TEXT PRIMARY KEY, title TEXT NOT NULL, sub TEXT, note TEXT, hidden INTEGER, position REAL NOT NULL);
  CREATE TABLE cards (id TEXT PRIMARY KEY, section_id TEXT NOT NULL REFERENCES sections(id), title TEXT NOT NULL, note TEXT,
    plain INTEGER, position REAL NOT NULL);
  CREATE TABLE items (id TEXT PRIMARY KEY, card_id TEXT NOT NULL REFERENCES cards(id), title TEXT NOT NULL, note TEXT,
    status TEXT NOT NULL CHECK (status IN ('todo', 'doing', 'agent', 'waiting', 'done', 'dropped')), position REAL NOT NULL,
    created_at TEXT, updated_at TEXT, done_at TEXT, due TEXT, reason TEXT, waiting_on TEXT,
    repeat_days TEXT, repeat_time TEXT,
    agent_where TEXT, agent_note TEXT, agent_since TEXT, agent_last_seen TEXT,
    source TEXT, who TEXT);
  CREATE TABLE check_ins (item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE, day TEXT NOT NULL, PRIMARY KEY (item_id, day));
  CREATE TABLE places (name TEXT PRIMARY KEY, last_used TEXT, uses INTEGER NOT NULL, added_at TEXT);
  CREATE TABLE log (id INTEGER PRIMARY KEY, ts TEXT NOT NULL, actor TEXT NOT NULL, op TEXT NOT NULL, entry TEXT NOT NULL);
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE INDEX cards_by_section ON cards (section_id);
  CREATE INDEX items_by_card ON items (card_id);
`,
  // v2: date requests (core/dates.mjs): item.ask as JSON
  `ALTER TABLE items ADD COLUMN ask TEXT;`,
];

// The tables that hold the document, parents before children, each with the columns of its primary key
const KEYS = { sections: ["id"], cards: ["id"], items: ["id"], check_ins: ["item_id", "day"], places: ["name"], meta: ["key"] };
const DOC_META = ["rev", "updatedAt", "theme", "settings", "extras"];
const NONE = Object.fromEntries(Object.keys(KEYS).map((t) => [t, []]));

const bit = (b) => (b == null ? null : b ? 1 : 0);
const flag = (n) => (n === null || n === undefined ? null : !!n);
const json = (v) => (v == null ? null : JSON.stringify(v));
const row = (r) => { for (const k in r) r[k] ??= null; return r; };
const present = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null));

/** A normalized document → its rows, table by table */
function rowsOf(doc) {
  return {
    sections: doc.sections.map((s) => row({ id: s.id, title: s.title, sub: s.sub, note: s.note, hidden: bit(s.hidden), position: s.order })),
    cards: doc.groups.map((g) => row({ id: g.id, section_id: g.section, title: g.title, note: g.note, plain: bit(g.plain), position: g.order })),
    items: doc.items.map((i) => row({
      id: i.id, card_id: i.group, title: i.title, note: i.note, status: i.status, position: i.order,
      created_at: i.createdAt, updated_at: i.updatedAt, done_at: i.doneAt, due: i.due, reason: i.reason, waiting_on: i.waitingOn,
      repeat_days: json(i.repeat?.days), repeat_time: i.repeat?.time,
      agent_where: i.agent?.where, agent_note: i.agent?.note, agent_since: i.agent?.since, agent_last_seen: i.agent?.lastSeen,
      source: json(i.source), who: i.who, ask: json(i.ask),
    })),
    check_ins: doc.items.flatMap((i) => (i.doneDates ?? []).map((day) => ({ item_id: i.id, day }))),
    places: doc.places.map((p) => row({ name: p.name, last_used: p.lastUsed, uses: p.uses, added_at: p.addedAt })),
    meta: DOC_META.map((key) => ({ key, value: JSON.stringify(doc[key]) })),
  };
}

/** Rows → the normalized document */
function docOf(rows) {
  const meta = Object.fromEntries(rows.meta.map((r) => [r.key, JSON.parse(r.value)]));
  const days = Map.groupBy(rows.check_ins, (r) => r.item_id);
  return normalize({
    version: 2, rev: meta.rev, updatedAt: meta.updatedAt,
    sections: rows.sections.map((r) => present({ id: r.id, title: r.title, sub: r.sub, note: r.note, hidden: flag(r.hidden), order: r.position })),
    groups: rows.cards.map((r) => present({ id: r.id, section: r.section_id, title: r.title, note: r.note, plain: flag(r.plain), order: r.position })),
    items: rows.items.map((r) => {
      const agent = present({ where: r.agent_where, note: r.agent_note, since: r.agent_since, lastSeen: r.agent_last_seen });
      return present({
        id: r.id, group: r.card_id, title: r.title, status: r.status, note: r.note, order: r.position,
        createdAt: r.created_at, updatedAt: r.updated_at, doneAt: r.done_at, due: r.due, reason: r.reason, waitingOn: r.waiting_on,
        repeat: r.repeat_days && present({ days: JSON.parse(r.repeat_days), time: r.repeat_time }),
        agent: Object.keys(agent).length ? agent : null,
        doneDates: days.get(r.id)?.map((c) => c.day),
        source: r.source && JSON.parse(r.source),
        who: r.who,
        ask: r.ask && JSON.parse(r.ask),
      });
    }),
    places: rows.places.map((r) => ({ name: r.name, lastUsed: r.last_used, uses: r.uses, ...present({ addedAt: r.added_at }) })),
    extras: meta.extras, theme: meta.theme, settings: meta.settings,
  });
}

/** The store over a Durable Object's storage: load, mutate, replaceAll, readLog */
export function openStore(storage) {
  const sql = storage.sql;
  const all = (text, ...args) => sql.exec(text, ...args).toArray();
  const run = (text, ...args) => { sql.exec(text, ...args); };

  sql.exec("CREATE TABLE IF NOT EXISTS schema_version (v INTEGER NOT NULL)");
  const version = () => all("SELECT v FROM schema_version")[0]?.v ?? 0;
  if (version() < MIGRATIONS.length) storage.transactionSync(() => {
    for (let v = version(); v < MIGRATIONS.length; v++) sql.exec(MIGRATIONS[v]);
    run("DELETE FROM schema_version");
    run("INSERT INTO schema_version (v) VALUES (?)", MIGRATIONS.length);
  });

  // The rows of the document, in the order they were added (rowid), which is the order of the document's arrays
  const readRows = () => ({
    sections: all("SELECT * FROM sections ORDER BY rowid"),
    cards: all("SELECT * FROM cards ORDER BY rowid"),
    items: all("SELECT * FROM items ORDER BY rowid"),
    check_ins: all("SELECT * FROM check_ins ORDER BY day"),
    places: all("SELECT * FROM places ORDER BY rowid"),
    meta: all(`SELECT * FROM meta WHERE key IN (${DOC_META.map(() => "?").join(", ")})`, ...DOC_META),
  });

  /** Writes what differs between the rows in the database and the rows wanted */
  function write(before, after) {
    const id = (t, r) => JSON.stringify(KEYS[t].map((k) => r[k]));
    const where = (t) => KEYS[t].map((k) => `${k} = ?`).join(" AND ");
    for (const t of Object.keys(KEYS)) {
      const old = new Map(before[t].map((r) => [id(t, r), r]));
      for (const r of after[t]) {
        const cols = Object.keys(r), was = old.get(id(t, r));
        if (!was) run(`INSERT INTO ${t} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, ...Object.values(r));
        else if (cols.some((c) => r[c] !== was[c])) {
          const set = cols.filter((c) => !KEYS[t].includes(c));
          run(`UPDATE ${t} SET ${set.map((c) => `${c} = ?`).join(", ")} WHERE ${where(t)}`, ...set.map((c) => r[c]), ...KEYS[t].map((k) => r[k]));
        }
      }
    }
    for (const t of Object.keys(KEYS).reverse()) {
      const kept = new Set(after[t].map((r) => id(t, r)));
      for (const r of before[t]) if (!kept.has(id(t, r))) run(`DELETE FROM ${t} WHERE ${where(t)}`, ...KEYS[t].map((k) => r[k]));
    }
  }
  const addLog = (ts, actor, op, rest) => run("INSERT INTO log (ts, actor, op, entry) VALUES (?, ?, ?, ?)", ts, actor, op, JSON.stringify(rest));

  /** The normalized document; an empty board (rev 0) when the database is new */
  const load = () => docOf(readRows());

  /** Reads the latest board and lets fn change it. fn returns the log entries (one, several, or null when nothing changed);
   *  they are written with the rows that changed, in one transaction. fn must be synchronous */
  function mutate(fn, actor = "unknown") {
    return storage.transactionSync(() => {
      const before = readRows(), doc = docOf(before);
      const out = fn(doc);
      if (out instanceof Promise) throw new Error("mutate: fn returned a promise; it must change the document synchronously");
      const logs = [out].flat().filter(Boolean);
      if (!logs.length) return docOf(before); // nothing changed: nothing is written, and rev stays the same
      doc.rev += 1;
      doc.updatedAt = nowIso();
      const after = rowsOf(normalize(doc));
      write(before, after);
      for (const { op, ...rest } of logs) addLog(doc.updatedAt, actor, op, rest);
      return docOf(after);
    });
  }

  /** Replaces the whole board (for importing a backup) */
  function replaceAll(doc, actor = "import") {
    return storage.transactionSync(() => {
      const before = readRows(), curRev = docOf(before).rev ?? 0;
      write(before, NONE);
      const next = normalize(structuredClone(doc));
      // rev only moves forward: open tabs ignore a board older than the one they have
      next.rev = Math.max(curRev, next.rev ?? 0) + 1;
      next.updatedAt = nowIso();
      write(NONE, rowsOf(next));
      addLog(next.updatedAt, actor, "import", { items: next.items.length });
      return docOf(readRows());
    });
  }

  /** The last n log entries, newest first: { ts, actor, op, ... } */
  const readLog = (n = 200) => all("SELECT * FROM log ORDER BY id DESC LIMIT ?", n)
    .map((r) => ({ ts: r.ts, actor: r.actor, op: r.op, ...JSON.parse(r.entry) }));

  return { load, mutate, replaceAll, readLog };
}
