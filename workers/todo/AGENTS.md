# 给 AI 的说明

这是两个人共用的待办看板（https://todo.jackyhu.top）的代码。用户让你看看板、加待办、安排时间时，用 `todo` 这个 MCP 的工具，别去读代码或调网页接口。

- 先 `overview` 看概况；加待办 `add_todo`；做完 `complete_todo`
- 课表：`list_schedule`、`add_schedule`、`remove_schedule`。weekdays 用 1–7（周一到周日），时间写 24 小时制，如 21:30；时间都是北京时间
- 约会（发起、答应、换时间、拒绝）只在网页上做
- 回答用一两句话，省 token

## 第一次设置（todo 工具不可用时）

1. 请用户打开看板 设置 →「给 AI 用（Codex）」→「复制钥匙」，把钥匙给你
2. 在 `~/.zshrc` 末尾加 `export TODO_KEY=<钥匙>`，并告诉用户重开终端和 Codex
3. 这个文件夹的 `.codex/config.toml` 已经配好服务器；如果 Codex 没读到，就把里面的 `[mcp_servers.todo]` 那段加到 `~/.codex/config.toml`

改代码的说明在 README.md。
