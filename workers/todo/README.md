# ToDo（两人版）

两个人共用的待办看板，跑在 Cloudflare 上，地址 `todo.jackyhu.top`。

Fork 自 [Axi404/todo](https://github.com/Axi404/todo)（MIT，见 [LICENSE](LICENSE)），基于 commit `29c1c4f`。看板的界面、交互和动画都来自原项目，下面列出这里改了什么。

## 和原项目的区别

- **两个人**：现在不设密码（`wrangler.jsonc` 里 `NO_PASSWORD` 是 `"1"`），打开以后在「你是谁？」页面选身份就能进，右上角可以随时切换，每次改动记在选的那个人名下（`GET /api/log`）。要加回密码，就去掉 `NO_PASSWORD`，再设一个共用密码 `PASSWORD_SHARED`（进门后照样选身份），或者每人一个 `PASSWORD_A`、`PASSWORD_B`。
- **谁的事**：每条可以标成某一个人的，或者「一起」的。条目上会显示彩色标签，编辑时在「谁的」那一行选，概览下面按人数还没做完的条数。添加时开头写 `@名字` 或 `@一起` 也行。
- **交给对方**：原来的「交给 Agent」改成交给另一个人，交出去的事排在最上面，显示交出去多久、上次看是什么时候。两个人的称呼在 设置 → 两个人 里改。
- **约会**：谁都可以发起，只填大概几点开始、几点结束，对方可以答应、换个时间或者拒绝。换时间就是把申请发回给对方，确认之前不算定下来。确认后会进日历，可以一键加到手机日历（`/api/dates/:id/ics`）。纪念日和生日在设置里填，会显示倒数。
- **周视图和课表**：日历默认按周显示，布局参照苹果日历，每天下面标农历，红线是当前时间。周视图只放有明确时间段的安排：课表（上课、组会、考试，可以每周重复，也可以只有某一天）和约会，待办和 DDL 不放进去。顶上可以切换看谁的课表（默认看对方的），点空白处可以直接从那个时间发起约会。原来的月历去掉了，看板上也不放截止日期。
- **配色**：用苹果系统色，iOS 的浅色和深色两套（浅灰底、白卡片、系统蓝，今天用红色标出），取值来自 [Innei/apple-uikit-colors](https://github.com/Innei/apple-uikit-colors)（MIT）。
- **给 AI 用**：`/mcp` 是一个 MCP 接口，Codex 这类 AI 可以用来操作看板。只有 6 个工具：overview（概况）、add_todo、complete_todo、list_schedule、add_schedule、remove_schedule。每次只返回几行纯文字，不会把整个看板发过去，省 token。每人一把自己的钥匙，登录后在 设置 →「给 AI 用（Codex）」里复制配置，粘到 `~/.codex/config.toml`，也可以在那里一键重置钥匙。钥匙由 `SESSION_SECRET` 算出来，不需要另设密钥。
- **存储**：原来是 Node 加 `node:sqlite` 加 nginx，这里换成一个 Worker 加一个 SQLite Durable Object（`worker/`）。`core/` 和 `web/` 基本沿用原项目。
- **私密**：不开 `*.workers.dev` 地址和预览地址，加了 `noindex` 和 `robots.txt`，安全响应头和原项目的 nginx 配置一致。不设密码时，知道网址的人都能打开；设了密码以后所有页面和脚本都要登录，登录失败有次数限制，没设密码又没开 `NO_PASSWORD` 时什么都不响应。
- **去掉的部分**：Canvas LMS 同步、示例站、新手引导自动弹出、nginx 部署脚本。

## 给 Codex 用

1. 让 Codex clone 博客仓库 `https://github.com/JackyHu0314/Blog`，在 `workers/todo` 文件夹里打开 Codex。第一次会问要不要信任这个项目，选信任
2. 打开看板，设置 →「给 AI 用（Codex）」→「复制钥匙」，在 `~/.zshrc` 末尾加一行 `export TODO_KEY=<钥匙>`，然后重开终端
3. 对 Codex 说「看一下看板」「加个待办：买牛奶」「把我周二周四 8:00 到 9:50 的高数加到课表」

`workers/todo/.codex/config.toml` 已经配好服务器，`AGENTS.md` 告诉 Codex 怎么用这些工具。也可以不 clone：在设置里点「复制配置」，粘到 `~/.codex/config.toml`。

## 部署和开发

在博客根目录运行：

```sh
npm run todo:setup     # 第一次：登录 Cloudflare、部署、设密码、导入 seed.local.json
npm run todo:deploy    # 改了代码以后部署
npm run todo:import    # 导入一个看板 JSON（会替换全部内容）
npm run todo:dev       # 本地跑，在 http://127.0.0.1:8788，测试密码写在 .dev.vars 里
```

密码是 Worker 的密钥：两个人共用一个用 `PASSWORD_SHARED`，每人一个用 `PASSWORD_A` 和 `PASSWORD_B`，改密码就是 `npx wrangler secret put <名字>`。`seed.local.json` 和 `.dev.vars` 都不进仓库。看板上的个人内容只存在 Cloudflare 的 Durable Object 里。

备份：登录后打开 `/api/todo`，把内容存下来就是完整的看板，用 `node import.mjs 备份.json` 可以导回去。
