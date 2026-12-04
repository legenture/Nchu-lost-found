# 拾光 · 校园失物招领

面向高校的失物招领平台：发布寻物/招领后自动匹配线索，支持认领申请、站内聊天、收藏、举报、消息通知与 30 天自动归档。

## 在线演示

部署后访问 Render 提供的地址。演示账号：

| 身份 | 账号 | 密码 |
| --- | --- | --- |
| 普通用户 | 20230001 | 123456 |
| 管理员 | 13800000000 | admin123 |

## 本地运行

```bash
npm install
npm run dev
```

- 前端：http://localhost:5173
- 后端：http://localhost:3001

## 生产运行（单端口）

```bash
npm install
npm run build
npm start
```

`npm start` 会启动 Express，并托管 `client/dist` 中的前端页面，默认端口 3001，可通过 `PORT` 环境变量修改。

## 环境变量

| 变量 | 说明 | 默认值 |
| --- | --- | --- |
| `PORT` | 服务端口 | 3001 |
| `JWT_SECRET` | JWT 签名密钥，生产环境务必设置 | 内置开发默认值 |
| `DB_DIR` / `DB_PATH` | SQLite 数据目录 / 文件路径 | `server/data.sqlite` |
| `UPLOAD_DIR` | 图片上传目录 | `server/uploads` |

## 技术栈

- 前端：Vue 3 + Vite + Vue Router + Pinia + Tailwind CSS
- 后端：Express + better-sqlite3 + JWT + bcrypt
