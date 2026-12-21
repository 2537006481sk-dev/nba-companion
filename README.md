---
title: NBA LIVE 观赛中心
emoji: 🏀
colorFrom: indigo
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
---

# NBA LIVE · 观赛中心（PWA MVP）

一套电脑/安卓手机通用的 NBA 观赛陪看网页。第一版包括：

- 88 看球 NBA 直播入口（内嵌尝试 + 外部浏览器打开备用方案）
- NBA Live CDN 实时赛程与比分
- 单场比赛球员技术统计
- Play-by-Play 文字直播
- 电脑双栏布局、手机竖屏切换布局
- PWA manifest / Service Worker，可添加到手机桌面

> 直播仍由 88 看球及其第三方页面提供。本项目只提供原站入口，不提取、代理或破解视频流。原网站可能通过 `X-Frame-Options` / CSP 禁止 iframe；若出现空白，请点击“浏览器打开”或“切换外部模式”。

## 技术栈

- 前端：React 18、TypeScript、Vite、Lucide
- 后端：Python 3.11、FastAPI、nba_api
- 数据：`nba_api.live.nba.endpoints` 的 ScoreBoard、BoxScore、PlayByPlay
- 缓存：后端轻量内存 TTL 缓存

## 本地开发（推荐先这样运行）

### 1. 启动后端

```bash
cd backend
python -m venv .venv

# Windows PowerShell
.venv\Scripts\Activate.ps1

# macOS / Linux
# source .venv/bin/activate

pip install -r requirements.txt

# Windows 可复制 .env.example 为 .env；macOS/Linux: cp .env.example .env
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

后端检查：打开 `http://127.0.0.1:8000/api/health`。接口文档：`http://127.0.0.1:8000/docs`。

### 2. 启动前端

另开一个终端：

```bash
cd frontend
npm install
npm run dev
```

电脑访问 Vite 输出的地址，通常为 `http://localhost:5173`。同一 Wi-Fi 下手机可以访问电脑的局域网 IP + `:5173`；若使用手机跨设备访问，请确认防火墙允许 5173 和 8000 端口。Vite 已将 `/api` 代理到 `http://127.0.0.1:8000`。

## 一键部署为公网网站（Render）

项目已提供根目录 `Dockerfile` 和 `render.yaml`：前端 PWA 与 FastAPI 会被打包为同一个 Web 服务，部署后通过同一个 HTTPS 网站访问，不需要分别配置前端域名和 API 地址。

1. 将整个项目推送到你自己的 GitHub 仓库。
2. 在 Render 连接 GitHub，并选择该仓库创建 Blueprint / Web Service。
3. Render 会读取根目录 `render.yaml`，按根目录 `Dockerfile` 构建。
4. 部署完成后，使用 Render 分配的 `https://...onrender.com` 地址在手机 Chrome 打开。
5. Chrome 菜单中选择“添加到主屏幕”，即可像 App 一样启动。

首次部署前建议在 Render 后台检查服务日志。部分免费云服务的出口 IP 可能被 NBA Live CDN 限流；若 `/api/scoreboard` 返回上游错误，需要在服务器可用的网络环境中配置 `NBA_API_PROXY`，不能把错误状态伪装为实时比分。免费实例也可能休眠，首次打开会有冷启动延迟。

## Docker 部署

1. 将 `backend/.env.example` 复制为 `backend/.env`。
2. 在项目根目录执行：

```bash
docker compose up -d --build
```

3. 访问 `http://服务器IP:8080`。

正式部署到公网时建议配置 HTTPS（PWA 安装需要安全上下文），并限制 API 访问来源。NBA CDN 对部分云服务商 IP 可能限流或拒绝请求；如果服务器访问失败，可在 `backend/.env` 配置可用的 `NBA_API_PROXY`，然后重启容器。

## 后端接口

| 接口 | 说明 |
|---|---|
| `GET /api/health` | 后端健康检查 |
| `GET /api/scoreboard` | NBA 当日 Live ScoreBoard |
| `GET /api/games/{game_id}/boxscore` | 指定比赛球员与球队技术统计 |
| `GET /api/games/{game_id}/playbyplay` | 指定比赛文字事件 |

`game_id` 必须是 10 位数字字符串。后端返回 `source`、`updatedAt`、`cached` 等字段。若上游失败，会返回错误状态；前端不会使用虚构数据补位。

## 刷新策略（MVP）

- 前端赛程轮询：15 秒；后端默认缓存：12 秒。
- 当前选中比赛 BoxScore / PlayByPlay：8 秒。
- 已结束比赛的详情刷新放慢到 60 秒。
- 不对所有比赛并发请求，只请求当前选中的比赛。

可在 `backend/.env` 调整 `SCOREBOARD_CACHE_TTL`、`BOXSCORE_CACHE_TTL`、`PLAYBYPLAY_CACHE_TTL`。

## 已知限制 / 下一步

1. **88 看球 iframe**：跨域策略由第三方服务器决定，前端无法绕过。如果拒绝嵌入，使用外部打开。由于浏览器同源策略，应用不能读取 iframe 内用户选中的比赛和播放源，第一版需要用户在两边核对同一场比赛。
2. **NBA CDN**：`nba_api` 是对 NBA 接口的客户端封装，不是 NBA 官方 SLA 服务。数据接口可能变更、超时或被网络环境限制；后端会如实显示错误。建议部署前在目标服务器实际测试 `/api/scoreboard`。
3. **球员中文名**：实时 Live Feed 的球员姓名通常返回英文/接口名称；本版不伪造中文翻译。可在后续版本加入稳定的球员 ID → 中文名映射表。
4. **日期选择**：第一版直接读取 NBA Live 当日 ScoreBoard，不做历史赛程查询。后续可扩展 `ScoreboardV3` 或 Schedule 接口。
5. **PWA**：Service Worker 只缓存应用外壳，不缓存实时 NBA 数据或第三方直播内容。
6. **授权与地区**：请遵守 88 看球及各第三方直播页面的使用条款、当地法律和内容授权要求。

## 验收建议

- 后端 `/api/health` 返回 `status: ok`。
- `/api/scoreboard` 能返回真实官方比赛列表；无比赛时正常显示空态。
- 选择比赛后球员和文字直播接口返回同一 `gameId`。
- 关闭后端时前端显示连接错误，而不是假比分。
- 测试 88 看球是否允许 iframe；如不允许，确认新标签页入口可用。
- 在 Chrome Android 菜单中使用“添加到主屏幕”测试 PWA。