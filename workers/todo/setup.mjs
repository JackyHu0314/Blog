// One-time setup, run in your own terminal (npm run todo:setup): signs wrangler in if needed, deploys the board to
// todo.jackyhu.top, sets the shared password and a random session secret as Worker secrets, and imports seed.local.json.
// Passwords are typed here without being shown and go straight to Cloudflare; they are not written anywhere on disk.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ask, askHidden, importBoard } from "./cli.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const ORIGIN = "https://todo.jackyhu.top";
const wrangler = (args, opts = {}) => spawnSync("npx", ["wrangler", ...args], { cwd: here, stdio: "inherit", ...opts });
const stop = (msg) => { console.error(`\n${msg}`); process.exit(1); };

// 1. Signed in to Cloudflare?
const who = spawnSync("npx", ["wrangler", "whoami"], { cwd: here, encoding: "utf8" });
if (who.status !== 0 || /not (logged|authenticated)/i.test(`${who.stdout}${who.stderr}`)) {
  console.log("先登录 Cloudflare（会打开浏览器）……");
  if (wrangler(["login"]).status !== 0) stop("登录没成功，再运行一次 npm run todo:setup");
}

// 2. Deploy
console.log("\n部署到 todo.jackyhu.top ……");
if (wrangler(["deploy"]).status !== 0) stop("部署没成功，看上面的报错");

// 3. The password the two of them share (who you are is picked after signing in)
async function newPassword(label) {
  for (;;) {
    const p = (await askHidden(`${label}：`)).trim();
    if (p.length < 6) { console.log("太短了，至少 6 位"); continue; }
    if ((await askHidden("再输一遍：")).trim() !== p) { console.log("两次不一样，再来"); continue; }
    return p;
  }
}
console.log("\n设置两个人共用的密码。输入时屏幕上不显示。");
const a = await newPassword("共用密码");

for (const [name, value] of [["PASSWORD_SHARED", a], ["SESSION_SECRET", randomBytes(32).toString("hex")]]) {
  console.log(`\n保存 ${name} ……`);
  if (wrangler(["secret", "put", name], { input: value, stdio: ["pipe", "inherit", "inherit"] }).status !== 0) stop(`${name} 没保存上`);
}

// 4. The first data
const seed = join(here, "seed.local.json");
if (existsSync(seed) && /^y|^$/i.test(await ask("\n把 seed.local.json 里整理好的内容导入看板？会替换看板现有内容 [Y/n] "))) {
  try {
    const body = await importBoard(seed, ORIGIN, a, { tries: 18 });
    console.log(`\n导入好了：${body.items?.length ?? "?"} 条。`);
  } catch (err) {
    console.log(`\n导入没成功（${err.message}）。等域名生效后运行 npm run todo:import 再导一次。`);
  }
}

console.log(`\n好了。打开 ${ORIGIN}，输入共用密码，再选你是谁。`);
