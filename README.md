# 长期追踪宝 · Tracking Pal

可全自定义的手机端（iOS / Android）个人长期追踪日历 Web App。  
技术栈：Next.js（App Router）+ TypeScript + Tailwind CSS + Drizzle ORM（Neon Postgres）+ Dexie（IndexedDB 本地优先）+ Recharts + PWA。

## 本地开发

```bash
npm install
npm run dev
```

浏览器打开 [http://localhost:3000](http://localhost:3000)。  
**不配置 `DATABASE_URL` 也可完整使用**：数据写入浏览器 IndexedDB，联网且配置数据库后自动同步。

## 环境变量

复制 `.env.example` 为 `.env.local`：

| 变量 | 说明 |
| --- | --- |
| `DATABASE_URL` | Neon Postgres 连接串。可选；缺失时本地优先模式仍可用，云端同步 API 返回 503。 |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Web Push VAPID 公钥 |
| `VAPID_PRIVATE_KEY` | Web Push VAPID 私钥 |
| `CRON_SECRET` | 保护 `/api/cron/reminders` 的密钥 |

生成 VAPID 密钥：

```bash
npx web-push generate-vapid-keys
```

## 数据库迁移（Drizzle + Neon）

1. 在 Vercel / Neon 创建 Postgres，将连接串写入 `DATABASE_URL`。
2. 执行迁移（任选其一）：

```bash
# 推荐：直接把 schema 推到远程（开发/首次）
npm run db:push

# 或使用 SQL 迁移文件
npm run db:migrate
```

迁移 SQL 位于 `drizzle/0000_init.sql`。

## 主要路由

| 路径 | 说明 |
| --- | --- |
| `/` | iOS 日历风格周视图 + 24h 时间轴 |
| `/month` | 月视图 |
| `/items` | 自定义追踪项目与示例模板 |
| `/items/[id]` | 单项目实时分析 + `.md` 导出 |
| `/reports` | 全局报告 + `.md` 导出 |
| `/settings` | 主题 / 城市 / 提醒 / 恢复链接 |
| `/recover` | 免登录账号恢复（支持 `#token`） |

## API

- `POST /api/account/init` — 免登录建号 / 恢复
- `POST /api/sync` — 增量双向同步（`Authorization: Bearer <token>`）
- `GET/POST /api/weather` — 城市/郊区搜索 / 逆地理 / Open-Meteo 拉取（支持 `locale`）
- `GET /api/weather/search?q=&locale=` — 郊区 / 镇 / 邮编搜索（Nominatim + Open-Meteo）
- `GET/POST/DELETE /api/push/subscribe` — Web Push 订阅
- `GET /api/cron/reminders` — 分周期提醒（`Authorization: Bearer $CRON_SECRET`）

Vercel Hobby 的 Cron 为每日一次（见 `vercel.json`）。若需每 15 分钟检查，可用 cron-job.org / GitHub Actions 调用同一接口。

## 多语言（i18n）

支持与 CAMetric 一致的 **35** 种 UI 语言：`bg` `cs` `da` `de` `el` `en` `es` `et` `fi` `fil` `fr` `ga` `hr` `hu` `id` `it` `ja` `km` `ko` `lt` `lv` `ms` `mt` `nl` `pl` `pt` `ro` `ru` `sk` `sl` `sv` `th` `vi` `zh` `zh-TW`。

- 首次打开按 `navigator.languages` 自动匹配（`zh-TW`/`zh-HK`/`zh-Hant` → `zh-TW`，其他 `zh*` → `zh`，不支持则回落 `en`）
- 语言保存在 `localStorage` + IndexedDB `accounts.locale`，并与 Neon `accounts.locale` 同步
- 在 `/settings` 可搜索并切换语言；Web Speech `recognition.lang` 随 UI 语言更新
- 文案目录：`src/lib/i18n/messages/*.json`（可用 `node scripts/verify-i18n-keys.mjs` 校验键完整性）

## PWA

- `public/manifest.webmanifest`
- `public/sw.js`（离线壳缓存 + 推送点击跳转）
- iOS 需 Safari「添加到主屏幕」后才可使用 Web Push（16.4+）

## 脚本

```bash
npm run dev         # 开发
npm run build       # 生产构建
npm run start       # 启动生产服务
npm run lint        # ESLint
npm run db:push     # Drizzle push
npm run db:migrate  # Drizzle migrate
npm run db:generate # 从 schema 生成迁移
```
