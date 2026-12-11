// Loads a board from a JSON file into the deployed board, replacing what is there (for the first data, or restoring a backup).
// It asks for your password without showing it, and sends it only to the board itself.
//   node import.mjs [file] [url]     defaults: seed.local.json, https://todo.jackyhu.top
// A backup is the board as GET /api/todo returns it (open https://todo.jackyhu.top/api/todo while signed in and save it).
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { askHidden, importBoard, needsPassword } from "./cli.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const file = resolve(here, process.argv[2] ?? "seed.local.json");
const origin = process.argv[3] ?? "https://todo.jackyhu.top";
const doc = JSON.parse(readFileSync(file, "utf8"));

console.log(`要把 ${file}（${doc.sections?.length ?? 0} 个分区，${doc.items?.length ?? 0} 条）导入 ${origin}，会替换看板上现有的全部内容。`);
const password = (await needsPassword(origin)) ? await askHidden("看板密码：") : "";
try {
  const body = await importBoard(file, origin, password);
  console.log(`好了：看板现在有 ${body.items?.length ?? "?"} 条。`);
} catch (err) {
  console.error(`没成功：${err.message}`);
  process.exit(1);
}
