// The couple's ToDo board on Cloudflare: a Worker in front (login, static files, security headers) and one Durable Object
// (Board) that holds the board in its built-in SQLite and applies every change in order.
// Ported from upstream server.mjs (Node + node:sqlite behind nginx). A request passes these stages in order:
// robots / health → fonts and icons (open) → passwords set? → Origin check on changes → login pages → signed in? → frontend
// files (web/) → API (the Board object).
import { DurableObject } from "cloudflare:workers";
import { openStore } from "./store.mjs";
import { EDITS, match } from "../core/edits.mjs";
import { normalize } from "../core/schema.mjs";
import * as auth from "./auth.mjs";
import { icsFor } from "./ics.mjs";
import { handleMcp } from "./mcp.mjs";
import { namesOf } from "../web/lib/people.js";

// The same headers upstream sets in nginx: no indexing, no framing, only our own scripts
const SECURITY = {
  "x-robots-tag": "noindex, nofollow",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "same-origin",
  "strict-transport-security": "max-age=31536000",
  "content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
};
// Open without signing in: the login page needs the fonts and the icons
const ICONS = new Set(["/favicon.svg", "/favicon.ico", "/apple-touch-icon.png"]);
const MAX_BODY = 512 * 1024;

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
});
const page = (status, body, headers = {}) => new Response(body, {
  status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", ...headers },
});
const redirect = (to, headers = {}) => new Response(null, { status: 303, headers: { location: to, "cache-control": "no-store", ...headers } });
/** Adds Set-Cookie headers (one per cookie) to a response */
const withCookies = (res, list) => { for (const c of list) res.headers.append("set-cookie", c); return res; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function readJson(req) {
  const text = await req.text();
  if (text.length > MAX_BODY) throw Object.assign(new Error("请求太大"), { code: 413 });
  if (!text.trim()) return {};
  try { return JSON.parse(text); } catch { throw Object.assign(new Error("请求不是合法的 JSON"), { code: 400 }); }
}

export default {
  async fetch(req, env) {
    let res;
    try { res = await handle(req, env); } catch (err) {
      res = json(typeof err.code === "number" ? err.code : 500, { error: err.message });
    }
    res = new Response(res.body, res);
    for (const [k, v] of Object.entries(SECURITY)) res.headers.set(k, v);
    return res;
  },
};

async function handle(req, env) {
  const url = new URL(req.url), path = url.pathname, method = req.method;
  if (path === "/robots.txt") return new Response("User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain" } });
  if (path === "/api/health") return json(200, { ok: true });
  if (method === "GET" && (path.startsWith("/fonts/") || ICONS.has(path))) return env.ASSETS.fetch(req);

  const open = auth.openMode(env);
  const pw = auth.passwordsOf(env) ?? (open ? { a: "", b: "", shared: "" } : null);
  if (!pw) return path.startsWith("/api/") ? json(503, { error: "还没设置密码" }) : page(503, auth.notReadyPage);
  // Other web pages cannot use a signed-in browser to change the board
  if (method !== "GET" && method !== "HEAD") {
    const origin = req.headers.get("origin");
    if (origin && origin !== url.origin) return json(403, { error: "不接受别的网页发来的修改" });
  }

  const board = env.BOARD.get(env.BOARD.idFromName("main"));
  const secure = url.protocol === "https:";

  // ---- Signing in and out ----
  // No passwords: there is nothing to sign in to, only "who are you?"
  if (open && (path === "/login" || path === "/api/login")) return redirect(`/who?next=${encodeURIComponent(url.searchParams.get("next") ?? "/")}`);
  if (path === "/login" && method === "GET") {
    const title = await board.title();
    return page(200, auth.loginPage({ next: url.searchParams.get("next") ?? "/", error: auth.LOGIN_ERRORS[url.searchParams.get("err")] ?? "", title }));
  }
  if (path === "/api/login" && method === "POST") {
    const form = new URLSearchParams(await req.text());
    const next = auth.safeNext(form.get("next")), ip = req.headers.get("cf-connecting-ip") ?? "local";
    const back = (err) => redirect(`/login?err=${err}&next=${encodeURIComponent(next)}`);
    if (!(await board.loginAllowed(ip))) return back(2);
    const whose = await auth.checkPassword(pw, form.get("password") ?? "");
    if (!whose) { await board.loginFailed(ip); await sleep(500); return back(1); }
    await board.loginSucceeded(ip);
    // the shared password goes on to "who are you?"; an own password already says who
    const set = [await auth.sessionCookie(env, pw, secure)];
    if (whose !== "shared") set.push(auth.whoCookie(whose, secure));
    return withCookies(redirect(whose === "shared" ? `/who?next=${encodeURIComponent(next)}` : next), set);
  }
  if (path === "/logout") return withCookies(redirect(open ? "/who" : "/login"), auth.clearCookies(secure));

  let session = await auth.sessionOf(env, pw, req, (w) => board.keyVersion(w));
  if (!session && open) session = { who: auth.claimedWho(req), browser: true };
  if (!session) {
    if (method === "GET" && !path.startsWith("/api/")) return redirect(`/login?next=${encodeURIComponent(path + url.search)}`);
    return json(401, { error: "要先登录" });
  }

  // ---- Who you are (browsers): picked after signing in, switchable from the header ----
  if (path === "/who" && method === "GET") {
    const [title, names] = await Promise.all([board.title(), board.names()]);
    return page(200, auth.whoPage({ next: url.searchParams.get("next") ?? "/", names, current: session.who, title }));
  }
  if (path === "/api/who" && method === "POST") {
    const isForm = (req.headers.get("content-type") ?? "").startsWith("application/x-www-form-urlencoded");
    const body = isForm ? Object.fromEntries(new URLSearchParams(await req.text())) : await readJson(req);
    if (body.as !== "a" && body.as !== "b") return json(400, { error: "as 只能是 a 或 b" });
    const set = [auth.whoCookie(body.as, secure)];
    return withCookies(isForm ? redirect(auth.safeNext(body.next)) : json(200, { who: body.as }), set);
  }
  if (!session.who) {
    if (method === "GET" && !path.startsWith("/api/")) return redirect(`/who?next=${encodeURIComponent(path + url.search)}`);
    return json(409, { error: "先选你是谁", pick: true });
  }
  const who = session.who;

  // ---- AI agents: the board as an MCP server (worker/mcp.mjs) ----
  if (path === "/mcp") {
    if (method !== "POST") return json(405, { error: "只接受 POST" }, { allow: "POST" });
    return handleMcp(req, { who, getDoc: () => board.getDoc(), edit: (m, p, b) => board.edit(m, p, b, who) });
  }

  // ---- The frontend: plain files from web/, never cached by anyone but this browser ----
  if (!path.startsWith("/api/")) {
    if (method !== "GET" && method !== "HEAD") return json(405, { error: "method not allowed" });
    const asset = await env.ASSETS.fetch(req);
    const res = new Response(asset.body, asset);
    res.headers.set("cache-control", "private, no-cache");
    return res;
  }

  // ---- The API ----
  if (method === "GET" && path === "/api/todo") return json(200, await board.getDoc());
  if (method === "GET" && path === "/api/me") return json(200, { who });
  // This person's key for AI agents, and resetting it (the old key stops working)
  if (path === "/api/agent-key" && (method === "GET" || method === "POST")) {
    const version = method === "POST" ? await board.bumpKey(who) : await board.keyVersion(who);
    // Codex always gets the https address, except on a local test server
    const base = ["localhost", "127.0.0.1"].includes(url.hostname) ? url.origin : `https://${url.host}`;
    return json(200, { key: await auth.agentKey(env, pw, who, version), url: `${base}/mcp` });
  }
  if (method === "GET" && path === "/api/log") return json(200, await board.readLog(Number(url.searchParams.get("n")) || 200));
  // One date as a calendar file ("加到手机日历")
  const ics = method === "GET" && /^\/api\/dates\/([^/]+)\/ics$/.exec(path);
  if (ics) {
    const doc = await board.getDoc(), item = doc.items.find((i) => i.id === decodeURIComponent(ics[1]) && i.ask);
    const text = item && icsFor(item, namesOf(doc));
    if (!text) return json(404, { error: "没有这个约会，或者它还没有具体时间" });
    return new Response(text, { headers: {
      "content-type": "text/calendar; charset=utf-8", "cache-control": "no-store",
      "content-disposition": `inline; filename="date.ics"; filename*=UTF-8''${encodeURIComponent(item.title)}.ics`,
    } });
  }
  // Restoring a backup (or the first data): replaces the whole board, so it has to be asked for explicitly
  if (method === "POST" && path === "/api/import") {
    if (url.searchParams.get("replace") !== "1") return json(400, { error: "导入会替换整个看板，要加 ?replace=1" });
    return json(200, await board.importBoard(await readJson(req), who));
  }
  if (!match(EDITS, method, path)) return json(404, { error: "not found" });
  const r = await board.edit(method, path, await readJson(req), who);
  return json(r.status, r.body);
}

/** The board: one object for the two of them. It runs one request at a time, so changes never interleave */
export class Board extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.store = openStore(ctx.storage);
    this.tries = new Map(); // address → times of its recent failed logins (kept in memory; reset when the object sleeps)
  }

  getDoc() { return this.store.load(); }
  keyVersion(who) { return Number(this.store.load().settings?.[who === "b" ? "keyVersionB" : "keyVersionA"]) || 0; }
  bumpKey(who) {
    const k = who === "b" ? "keyVersionB" : "keyVersionA";
    const doc = this.store.mutate((d) => { d.settings[k] = (Number(d.settings[k]) || 0) + 1; return { op: "reset-agent-key", who }; }, who);
    return doc.settings[k];
  }
  title() { return this.store.load().theme?.title || "ToDo"; }
  names() { const s = this.store.load().settings ?? {}; return { a: s.nameA || "他", b: s.nameB || "她" }; }
  readLog(n) { return this.store.readLog(Math.min(Math.max(n, 1), 1000)); }
  importBoard(doc, who) {
    if (!doc || !Array.isArray(doc.sections) || !Array.isArray(doc.groups) || !Array.isArray(doc.items)) return { error: "不是看板的 JSON" };
    return this.store.replaceAll(doc, who);
  }

  /** One change from core/edits.mjs, logged under who made it. Returns { status, body } (errors are answers, not throws) */
  edit(method, path, body, who) {
    const e = match(EDITS, method, path);
    if (!e) return { status: 404, body: { error: "not found" } };
    try {
      const doc = this.store.mutate((d) => e.fn(d, body, e.id, who), who);
      return { status: 200, body: normalize(doc) };
    } catch (err) {
      return { status: typeof err.code === "number" ? err.code : 500, body: { error: err.message } };
    }
  }

  // At most 10 failed logins per address within ten minutes
  loginAllowed(ip) {
    const now = Date.now(), xs = (this.tries.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
    this.tries.set(ip, xs);
    return xs.length < 10;
  }
  loginFailed(ip) { this.tries.set(ip, [...(this.tries.get(ip) ?? []), Date.now()]); }
  loginSucceeded(ip) { this.tries.delete(ip); }
}
