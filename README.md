# Jacky's Blog

个人博客，基于 Vite + React 19 + Tailwind CSS v4 构建。

## 技术栈

- React 19
- Vite 8
- Tailwind CSS v4
- React Router v7

## 功能

- 中英双语切换
- 亮色 / 暗色主题（默认暗色）
- 随记、项目、科研、关于页面
- 音乐空间：听歌短记、4 份 Apple Music 真实歌单索引与 B 站音乐视频入口
- 可用的站内文章搜索
- 小红书 `JackyUnique`、GitHub 与 Email 社交入口
- 站点统计（在线天数、总字数、文章数、最后更新）
- 私密留言与友链申请使用 Cloudflare Workers、Turnstile 和 Email Sending。D1 只记录新请求的限流信息。

## 本地开发

```bash
npm install
npm run dev
```

复制环境变量示例：

```bash
cp .env.example .env.local
```

评论区需要配置：

```text
VITE_COMMENTS_API_BASE_URL=评论 Worker 地址
VITE_TURNSTILE_SITE_KEY=Turnstile site key
```

GitHub Pages 部署时，在仓库的 Actions variables 中创建同名的
`VITE_COMMENTS_API_BASE_URL` 和 `VITE_TURNSTILE_SITE_KEY`。它们会在构建阶段注入前端。

完成下方 Worker 配置后，运行 `npm run comments:migrate:local`，再另开终端运行 `npm run comments:dev`。
在被 Git 忽略的 `.env.development.local` 中将 API 地址设为 `http://127.0.0.1:8787`，
site key 使用 Cloudflare 官方测试值 `1x00000000000000000000AA`。
在 `workers/comments/.dev.vars` 中配置本地测试用的 `IP_HASH_SALT`。本地 Worker 只监听回环地址，在开发命令中跳过真实人机验证。Wrangler 在本地模拟发信，终端会输出测试邮件的路径。请只用测试数据。
用 `node --test workers/comments/src/index.test.mjs` 运行邮件、隐私与限流测试，需要支持 `node:sqlite` 的 Node.js 版本。

## 评论区后端

留言 API 位于 `workers/comments/`。友链申请继续使用 `links:applications`，随记使用 `journal:<id>`。Worker 在邮件服务接受请求后才返回 `status: sent`。表单不会公开留言，发送失败时会保留输入。新留言的昵称和正文不写入 D1。

第一次配置：

```bash
npx wrangler login
npx wrangler d1 create blog-comments
cp workers/comments/wrangler.jsonc workers/comments/wrangler.local.jsonc
```

PowerShell 可用 `Copy-Item workers/comments/wrangler.jsonc workers/comments/wrangler.local.jsonc`。
把命令返回的 `database_id` 填到被 Git 忽略的 `workers/comments/wrangler.local.jsonc`；
仓库内的 `wrangler.jsonc` 只作为无凭据模板。

在 [Cloudflare Email Sending](https://developers.cloudflare.com/email-service/get-started/send-emails/) 启用发信域名，验证收件地址。在本地配置中将 `MAIL_FROM` 设为该域名下的发件地址，将 `MAIL_TO` 和邮件绑定的 `destination_address` 设为相同的收件地址。生产环境不要设置 `DISABLE_TURNSTILE`。

创建 Turnstile 后，把密钥写入 Worker secrets：

```bash
npx wrangler secret put TURNSTILE_SECRET_KEY --config workers/comments/wrangler.local.jsonc
npx wrangler secret put IP_HASH_SALT --config workers/comments/wrangler.local.jsonc
```

Worker 默认只接受 `www.jackyhu.top`、`jackyhu.top`、`localhost` 和 `127.0.0.1`
产生的 Turnstile token，并要求 widget action 为 `comment`。如需增加域名，请修改
`TURNSTILE_ALLOWED_HOSTNAMES`；不要把 Turnstile secret、`IP_HASH_SALT` 或
`ADMIN_TOKEN` 写入版本控制。

初始化远端数据库并部署：

```bash
npm run comments:migrate:remote
npm run comments:deploy
```

部署后可访问 `https://<worker>/health` 检查 D1、Turnstile、IP 哈希盐及邮件绑定。实际收件需用站内表单测试。旧版 `GET /comments` 始终返回空列表。保留的管理员接口仅用于已有的历史记录，需配置 `ADMIN_TOKEN`。

## 部署

```bash
npm run build
```

将 `dist/` 目录部署到任意静态托管平台（Cloudflare Pages、Nginx 等）。

## 协议

- 本项目原创程序代码及相关开发文档采用 [MIT License](./LICENSE)。允许使用、修改、分发和商用，需保留版权声明及许可文本。
- 博客文章、随记与音乐文字（包括 `src/data/` 中的内容）采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)，不属于 MIT 的授权范围。
- 第三方依赖、代码及图片、音乐、视频、字体等素材遵循各自的许可或权利声明，不因本仓库的 MIT 协议而重新授权。
