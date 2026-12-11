// Login for a board shared by two people. Getting in and saying who you are are two separate steps:
// - Getting in: the password the two of them share (secret PASSWORD_SHARED), or one of their own (PASSWORD_A, PASSWORD_B;
//   the same password set for both counts as a shared one). A cookie remembers it for 180 days.
// - Who you are: chosen on /who after signing in with the shared password (an own password says it already), kept in a
//   second cookie, and switchable at any time from the header. Every change is logged under that person's letter; the names
//   shown for a and b are in the board's settings.
// The board refuses everything (fails closed) until a password is set, unless NO_PASSWORD is "1" (wrangler.jsonc): then
// anyone who opens it only picks who they are, and agent keys still say whose AI is calling.
//
// - Scripts: send Authorization: Bearer <password> (with the shared password, X-Todo-Who: a or b says who; a by default).
// - AI agents (Codex and the like, through /mcp): send Authorization: Bearer <agent key>. Each person has a key of their own,
//   "tk_a_…" or "tk_b_…", shown in the board's settings; resetting it (a version number in the board's settings) stops the
//   old one. It is an HMAC like the cookie token, so no extra secret is needed.
// Wrong passwords: at most 10 failed attempts per address in ten minutes (counted in the Durable Object), and each failure is
// answered half a second late.

const COOKIE = "couple_todo", WHO_COOKIE = "couple_who";
const MAX_AGE = 180 * 86400;
const enc = new TextEncoder();

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function sha256(s) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(String(s ?? ""))));
}
/** Compares two strings in constant time: both are hashed to the same length first, so neither the length nor a shared prefix leaks */
async function same(a, b) {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
}

/** No passwords at all: the board is open to whoever has the address (NO_PASSWORD = "1") */
export const openMode = (env) => env.NO_PASSWORD === "1";

/** Who a request says it is without signing in: the who cookie, or X-Todo-Who for scripts; null when neither */
export const claimedWho = (req) => person(cookies(req)[WHO_COOKIE]) ?? person(req.headers.get("x-todo-who"));

/** The passwords { a, b, shared } (any may be empty), or null when nobody could sign in */
export function passwordsOf(env) {
  const a = env.PASSWORD_A?.trim() || "", b = env.PASSWORD_B?.trim() || "";
  const pw = { a, b, shared: env.PASSWORD_SHARED?.trim() || "" };
  if (a && a === b) { pw.shared ||= a; pw.a = pw.b = ""; }
  if (!pw.a && !pw.b && !pw.shared) return null;
  return pw;
}
const secretOf = (env, pw) => env.SESSION_SECRET || `${pw.a}\n${pw.b}\n${pw.shared}`;
// changing any password or the secret signs everyone out
const sessionToken = (env, pw) => hmac(secretOf(env, pw), `couple-todo-session:${pw.a}:${pw.b}:${pw.shared}`);

function cookies(req) {
  const out = {};
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const k = part.indexOf("=");
    if (k > 0) out[part.slice(0, k).trim()] = part.slice(k + 1).trim();
  }
  return out;
}
const person = (x) => (x === "a" || x === "b" ? x : null);

/** Whose password this is: "a", "b", "shared", or null when it is none of them */
export async function checkPassword(pw, given) {
  if (!given) return null;
  if (pw.a && (await same(given, pw.a))) return "a";
  if (pw.b && (await same(given, pw.b))) return "b";
  if (pw.shared && (await same(given, pw.shared))) return "shared";
  return null;
}

/** A person's agent key: "tk_b_" and 32 characters. Needs SESSION_SECRET when there are no passwords to derive it from */
export async function agentKey(env, pw, who, version = 0) {
  if (!env.SESSION_SECRET && !pw.a && !pw.b && !pw.shared) throw new Error("没有 SESSION_SECRET，给不了钥匙");
  return `tk_${who}_${(await hmac(secretOf(env, pw), `couple-todo-agent:${who}:${version}`)).slice(0, 32)}`;
}

/** The request's session: null when not signed in, else { who, browser } where who is "a", "b", or null while a browser has
 *  not said who it is yet. versionOf(who) gives the current version of that person's agent key */
export async function sessionOf(env, pw, req, versionOf = async () => 0) {
  const c = cookies(req);
  if (c[COOKIE] && (await same(c[COOKIE], await sessionToken(env, pw)))) return { who: person(c[WHO_COOKIE]), browser: true };
  const h = req.headers.get("authorization") ?? "";
  if (!h.startsWith("Bearer ")) return null;
  const given = h.slice(7).trim(), m = /^tk_([ab])_/.exec(given);
  if (m) return (await same(given, await agentKey(env, pw, m[1], await versionOf(m[1])))) ? { who: m[1], browser: false } : null;
  const r = await checkPassword(pw, given);
  if (!r) return null;
  return { who: r === "shared" ? person(req.headers.get("x-todo-who")) ?? "a" : r, browser: false };
}

const attrs = (secure, age = MAX_AGE) => `; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? "; Secure" : ""}`;
export const sessionCookie = async (env, pw, secure) => `${COOKIE}=${await sessionToken(env, pw)}${attrs(secure)}`;
export const whoCookie = (who, secure) => `${WHO_COOKIE}=${who}${attrs(secure)}`;
export const clearCookies = (secure) => [`${COOKIE}=${attrs(secure, 0)}`, `${WHO_COOKIE}=${attrs(secure, 0)}`];

/** Where to go after signing in: only paths on this site */
export function safeNext(next) {
  const s = String(next ?? "/");
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") ? s : "/";
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const LOGIN_ERRORS = { 1: "密码不对", 2: "试得太多了，过十分钟再来" };

/** The login page: no scripts, one password field; it looks like the board */
export function loginPage({ next = "/", error = "", title = "ToDo" } = {}) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>${esc(title)}</title>
<link rel="icon" href="/favicon.ico" sizes="32x32" />
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<style>
  @font-face { font-family: "Adventor Todo"; src: url("/fonts/adventor-todo-regular.woff2") format("woff2"); font-weight: 400; font-display: swap; }
  @font-face { font-family: "Adventor Todo"; src: url("/fonts/adventor-todo-bold.woff2") format("woff2"); font-weight: 700; font-display: swap; }
  :root { --bg: 210 33% 99%; --fg: 240 10% 3.9%; --card: 0 0% 100%; --border: 240 5.9% 88%; --faint: 240 4% 46%; --warn: 32 85% 34%; color-scheme: light dark; }
  @media (prefers-color-scheme: dark) { :root { --bg: 240 20.54% 5.2%; --fg: 0 0% 98%; --card: 240 10% 3.9%; --border: 240 3.7% 19.9%; --faint: 240 4% 58%; --warn: 40 95% 72%; } }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; padding: 24px; background: hsl(var(--bg)); color: hsl(var(--fg));
    font: 15px/1.7 "Adventor Todo", -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif; -webkit-font-smoothing: antialiased; }
  form { width: min(340px, 100%); display: flex; flex-direction: column; gap: 12px; }
  h1 { margin: 0; font-size: 1.6em; font-weight: 700; letter-spacing: .2px; }
  .hint { margin: 0 0 6px; color: hsl(var(--faint)); font-size: 13.5px; }
  input[type=password] { width: 100%; height: 44px; padding: 0 14px; border: 1px solid hsl(var(--border)); border-radius: 12px; background: hsl(var(--card)); color: inherit; font: inherit; font-size: 16px; outline: none; }
  input[type=password]:focus { border-color: hsl(var(--fg) / .6); }
  button { height: 44px; border: 0; border-radius: 12px; background: hsl(var(--fg)); color: hsl(var(--bg)); font: inherit; cursor: pointer; }
  button:hover { opacity: .9; }
  .err { color: hsl(var(--warn)); font-size: 13.5px; margin: 0; }
  .user { position: absolute; left: -9999px; width: 1px; height: 1px; opacity: 0; }
</style>
</head>
<body>
<form method="post" action="/api/login">
  <h1>${esc(title)}</h1>
  <p class="hint">输入密码</p>
  <input class="user" type="text" name="username" value="todo" autocomplete="username" tabindex="-1" aria-hidden="true" />
  <input type="password" name="password" placeholder="密码" autocomplete="current-password" autofocus required />
  <input type="hidden" name="next" value="${esc(safeNext(next))}" />
  ${error ? `<p class="err">${esc(error)}</p>` : ""}
  <button type="submit">进入</button>
</form>
</body>
</html>
`;
}

/** Shown on every page while a password is still missing */
export const notReadyPage = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8" /><meta name="robots" content="noindex, nofollow" />
<meta name="viewport" content="width=device-width, initial-scale=1" /><title>还没设置密码</title></head>
<body style="font:15px/1.7 -apple-system,'PingFang SC',sans-serif;max-width:520px;margin:15vh auto;padding:0 20px">
<h1 style="font-size:1.4em">还没设置密码</h1>
<p>这个看板只给两个人用，设好密码之前谁都进不来。在 workers/todo 里运行：</p>
<pre style="background:#f3f3f5;padding:12px;border-radius:10px;overflow:auto">npx wrangler secret put PASSWORD_SHARED</pre>
<p>也可以每人一个：PASSWORD_A 和 PASSWORD_B。</p>
</body></html>`;

/** After signing in with the shared password: who are you? Two big buttons; also reached from the header to switch */
export function whoPage({ next = "/", names = { a: "他", b: "她" }, current = null, title = "ToDo" } = {}) {
  const btn = (k) => `<button type="submit" name="as" value="${k}" class="${current === k ? "cur" : ""}">${esc(names[k])}${current === k ? "<small>现在是</small>" : ""}</button>`;
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>${esc(title)}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<style>
  :root { --bg: 240 23.8% 95.9%; --fg: 0 0% 0%; --card: 0 0% 100%; --border: 240 10.6% 90.8%; --faint: 240 2.3% 56.7%; color-scheme: light dark; }
  @media (prefers-color-scheme: dark) { :root { --bg: 0 0% 0%; --fg: 0 0% 100%; --card: 240 3.4% 11.4%; --border: 240 1.8% 22.4%; } }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; padding: 24px; background: hsl(var(--bg)); color: hsl(var(--fg));
    font: 15px/1.7 -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif; -webkit-font-smoothing: antialiased; }
  form { width: min(360px, 100%); display: flex; flex-direction: column; gap: 14px; text-align: center; }
  h1 { margin: 0; font-size: 1.6em; font-weight: 700; }
  .pick { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  button { height: 96px; border: 1px solid hsl(var(--border)); border-radius: 18px; background: hsl(var(--card)); color: inherit; font: inherit; font-size: 20px; font-weight: 600; cursor: pointer;
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; }
  button:hover { border-color: hsl(var(--fg) / .5); }
  button.cur { border-color: rgb(0 122 255); }
  button small { font-size: 12px; font-weight: 400; color: hsl(var(--faint)); }
  .hint { margin: 0; color: hsl(var(--faint)); font-size: 13px; }
</style>
</head>
<body>
<form method="post" action="/api/who">
  <h1>你是谁？</h1>
  <input type="hidden" name="next" value="${esc(safeNext(next))}" />
  <div class="pick">${btn("a")}${btn("b")}</div>
  <p class="hint">之后可以在右上角切换</p>
</form>
</body>
</html>
`;
}
