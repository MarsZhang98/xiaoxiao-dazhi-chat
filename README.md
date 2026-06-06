# 小小的大志

一个可部署到 Vercel 的私人陪伴聊天网页。前端面向小橘，后端通过 Anthropic 原生 Messages API 流式转发回复，API Key 只保存在服务端环境变量里。

## 功能

- Next.js + TypeScript
- 小橘专属温柔陪伴界面
- 服务端 `/api/chat` 中转 Anthropic Messages 请求
- 支持 streaming response，前端打字机式逐步显示
- 可选访问码 `CHAT_ACCESS_CODE`
- 单条消息长度限制，避免误刷超长输入

## 本地运行

1. 安装依赖：

```bash
npm install
```

2. 复制环境变量模板：

```bash
cp .env.example .env.local
```

3. 编辑 `.env.local`：

```env
ANTHROPIC_BASE_URL=https://api.anthropic.com/v1
ANTHROPIC_API_KEY=your-anthropic-api-key
ANTHROPIC_MODEL=claude-sonnet-4-5
ANTHROPIC_VERSION=2023-06-01
ANTHROPIC_MAX_TOKENS=2048
CHAT_ACCESS_CODE=
```

说明：

- `ANTHROPIC_BASE_URL` 填到 `/v1` 这一层即可，不要带 `/messages`。
- `ANTHROPIC_API_KEY` 只放在服务端环境变量里，不要写到前端代码里。
- `ANTHROPIC_MODEL` 填你的模型名。
- `ANTHROPIC_VERSION` 默认可使用 `2023-06-01`。
- `CHAT_ACCESS_CODE` 可选。留空表示打开页面即可发消息；填写后，页面里必须输入同样访问码。

4. 启动开发服务：

```bash
npm run dev
```

5. 打开：

```text
http://localhost:3000
```

## Vercel 部署

1. 把本目录推送到 GitHub。
2. 在 Vercel 里导入这个项目。
3. 如果这是大仓库里的子目录，在 Vercel 项目设置里把 Root Directory 设置为：

```text
03-ai-chat-web
```

4. 在 Vercel Project Settings -> Environment Variables 添加：

```env
ANTHROPIC_BASE_URL=https://api.anthropic.com/v1
ANTHROPIC_API_KEY=your-anthropic-api-key
ANTHROPIC_MODEL=claude-sonnet-4-5
ANTHROPIC_VERSION=2023-06-01
ANTHROPIC_MAX_TOKENS=2048
CHAT_ACCESS_CODE=optional-access-code
```

5. 点击 Deploy。

## Anthropic 原生接口

后端会请求：

```text
POST {ANTHROPIC_BASE_URL}/messages
```

请求体使用 Anthropic Messages 格式，并启用流式输出：

```json
{
  "model": "claude-sonnet-4-5",
  "max_tokens": 2048,
  "system": "小橘专属陪伴提示词",
  "messages": [
    { "role": "user", "content": "今天有点累" }
  ],
  "stream": true
}
```

服务端会解析 Anthropic SSE 里的 `content_block_delta.delta.text`，再把纯文本流返回给浏览器。

## 安全提醒

- 不要提交 `.env.local`。
- 不要把 API Key 写到 `app/page.tsx` 等前端文件里。
- `.env.example` 只保留占位值。
- 如果公开给很多人使用，建议继续增加 IP 限流、日志和每日额度控制。
