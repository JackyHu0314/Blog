// Small helpers for the command-line scripts (setup.mjs, import.mjs): asking for a password without showing it, and loading a
// board into the deployed site
import { readFileSync } from "node:fs";

/** Reads one line from the terminal without echoing it */
export function askHidden(prompt) {
  return new Promise((done) => {
    process.stdout.write(prompt);
    const stdin = process.stdin;
    stdin.setRawMode?.(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let s = "";
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n" || ch === "\u0004") {
          stdin.setRawMode?.(false); stdin.pause(); stdin.off("data", onData); process.stdout.write("\n"); return done(s);
        }
        if (ch === "\u0003") process.exit(130);
        if (ch === "\u007f") s = s.slice(0, -1); else s += ch;
      }
    };
    stdin.on("data", onData);
  });
}

/** Reads one visible line */
export function ask(prompt) {
  return new Promise((done) => {
    process.stdout.write(prompt);
    process.stdin.resume();
    process.stdin.setEncoding("utf8");
    process.stdin.once("data", (d) => { process.stdin.pause(); done(String(d).trim()); });
  });
}

/** Whether the board at origin needs a password (false when it runs with NO_PASSWORD) */
export async function needsPassword(origin) {
  try { return !(await fetch(new URL("/api/me", origin), { headers: { "x-todo-who": "a" } })).ok; } catch { return true; }
}

/** Replaces the board at origin with the one in file. Retries for a while: a new custom domain takes a minute to answer */
export async function importBoard(file, origin, password, { tries = 1 } = {}) {
  const doc = JSON.parse(readFileSync(file, "utf8"));
  const url = new URL("/api/import?replace=1", origin);
  for (let k = 1; ; k++) {
    try {
      const headers = { "content-type": "application/json", "x-todo-who": "a" };
      if (password) headers.authorization = `Bearer ${password}`;
      const r = await fetch(url, { method: "POST", headers, body: JSON.stringify(doc) });
      const body = await r.json().catch(() => ({}));
      if (r.ok) return body;
      if (k >= tries || r.status === 401 || r.status === 400) throw new Error(`${r.status} ${body.error ?? r.statusText}`);
    } catch (err) {
      if (k >= tries || /^(401|400) /.test(err.message)) throw err;
    }
    process.stdout.write(k === 1 ? "域名还在生效，等一下再试" : ".");
    await new Promise((r) => setTimeout(r, 10_000));
  }
}
