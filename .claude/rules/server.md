---
paths:
  - 'src/modules/**'
  - 'src/core/**'
  - 'src/config/**'
  - 'src/workflows/**'
  - 'src/routes/api/**'
  - 'src/server.ts'
  - 'src/lib/{env,crypto,resp,rate-limit,attribution,failure-alert}.ts'
  - 'drizzle/**'
  - 'drizzle.config.ts'
  - 'scripts/{db-setup.mjs,with-env.ts,init-rbac.ts,assign-role.ts}'
  - '.env.example'
  - 'wrangler.example.jsonc'
---

# 服务端、数据库和配置

## 模块

`src/modules/<名字>/service.ts` 只导出普通函数（没有 React、没有路由处理），只引用 `@/core`、`@/config`、`@/lib` 和 `drizzle-orm`。模块之间不互相引用，现有例外：

- `payment` → `credits`、`subscriptions`（付款成功要发积分、建订阅）、`config`
- `ai-tasks` → `credits`
- `storage` → `config`

模块以外直接引用模块的：`src/core/auth` 和 `src/workflows/animation.ts` 读 `config`，后者还用 `animations`；`src/lib/llms.ts` 用 `posts`。要再加例外，先在这里写一行。行类型用表结构导出的（`User`、`NewOrder` 等），不用 `any`。

## API 路由

路由只做四件事：查登录或权限，解析参数，调模块，用 `@/lib/resp` 的 `respData` / `respErr` / `respPage` 返回。

```ts
async function GET({ request }: { request: Request }) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session?.user) return respErr('Unauthorized');
  return respData(await someService(session.user.id));
}

export const Route = createFileRoute('/api/<feature>')({
  server: { handlers: { GET } },
});
```

管理接口还要用 `hasPermission()`（`@/modules/rbac/service`）查权限。解题接口允许游客，身份用 `src/routes/api/solve/-viewer.ts` 解析。

## 写库

- **`db().transaction()` 在生产 D1 上没有回滚，`.for('update')` 也不加锁**：`src/core/db/create-db.ts` 只是把里面的语句逐条执行，中途失败会留下一半，同时来的请求会互相覆盖。本地 SQLite 是真事务，所以本地测不出来。
- **几条语句要么全成、要么全不成时，用 `src/core/db/atomic.ts` 的 `atomic()`**：先把要读的读完，再把所有写语句一次交出去（D1 和 SQLite 都走 `batch()`）；依赖“刚才读到的还没变”的地方写成 `guard()`，不成立就整批回滚并抛 `AtomicGuardError`，由调用方重读重试。
- **扣积分和退积分已经是这样写的**（`src/modules/credits/service.ts`）：
  - 先扣最快过期的，永不过期的最后扣；过期时间相同按发放先后。SQLite 和 D1 排序时 `NULL` 在最前，改查询时留意。
  - `consume()` 返回 `{ success: false }` 只表示余额不足；一直抢不到会抛错，不要当成余额不足处理。
  - 扣费要和别的行一起写（如 AI 任务）时用 `consumeWith()`，不要用 `consume({ tx })`：`tx` 只在 SQLite 上能跟着调用方回滚。
  - `revoke()` 重复调用只退一次，返回值说明这次有没有退。
- 付款和发积分靠固定的唯一键保证重试安全（`order_no`、`subscription_no`、`transaction_no`，如 `PAY_<md5(checkout:订单号)>`），再加订单的认领状态。改 `payment` 时保持这个做法。
- 还在用 `db().transaction()` 的：`payment`（靠上一条兜底）、`invite-codes`、`tickets`、`config`。后三个在 D1 上没有保护，动到时改成 `atomic()`。
- 改 `credits`、`ai-tasks` 的写入时跑 `tests/credits-d1.test.ts`：它用 wrangler 的本地 D1，和生产走同一条路径。

## 改表结构

源文件是 `src/config/db/schema.sqlite.ts`，本地 SQLite 和生产 D1 都用它。`schema.ts` 是它的副本，不进 git，`pnpm db:setup`、`pnpm build`、`pnpm cf:build` 都会覆盖它，改在里面会丢。`schema.postgres.ts`、`schema.mysql.ts` 本站不用，2026-12-27 起不再跟着改。

- **本地**：改源文件，然后 `pnpm db:setup && pnpm db:push`。加表加列没问题；改默认值、可空这类要重建表的改动，drizzle-kit 会报 `index … already exists` 后中断，再跑一次，直到显示 `No changes detected`。本地库里有要留的数据就先复制一份。
- **生产**（每次都要负责人授权）：
  1. `pnpm db:generate`，检查 `drizzle/` 里新 SQL 有没有 `DROP` 之类的破坏性语句，给负责人看。
  2. `npx wrangler d1 migrations list curvg-db --remote` 确认只剩这几个，再 `npx wrangler d1 migrations apply curvg-db --remote`。
  3. 迁移完再部署会写新列的代码。

## 配置和密钥

- 支付、登录、邮件、存储、AI、统计的凭据在后台 `/admin/settings` 配置，存在 `config` 表。取值顺序是 `{ ...envConfigs, ...dbConfigs }`：数据库优先，同名环境变量只作后备。不要把这类密钥加进 `.env.example`。
- `CONFIG_ENCRYPTION_KEY` 设好后不要换，换了已加密的值就解不开。
- 浏览器能看到的变量用 `VITE_` 前缀，其余只在服务端。都从 `envConfigs`（`src/config/index.ts`）读；新增环境变量时同步 `.env.example`。
- 本地环境文件用 `.env.development`。
- 解题、练习卷、模板匹配用哪个模型只在 `src/core/ai/solver-models.ts` 定。
