# CurvG

会画图的 AI 解题站（curvg.com），专攻函数、图像和微积分；另有练习卷、计算器、模板视频、实验室、数学奇观和曲线百科。基于旧版 ShipAny TanStack Start 模板，英文为主，中文在 `/zh`，部署在 Cloudflare（Worker + D1 + R2）。

## 授权和安全

- **要负责人授权才能做，每次都要**：部署（主站、`renderer`、`orchestrator` 三个 Worker）、生产 D1 的迁移和任何写入、改线上配置和密钥、`git push`。发布记录里的“负责人授权”只管那一次。生产迁移先把 SQL 给负责人看过。
- **GitHub 仓库是公开的**，`docs/` 也会提交：竞品截图放 `docs/design-references/` 里已被 gitignore 的目录；文档只写汇总数字，不写单个用户的 id 或注册时间。
- 密钥不提交、不打印。
- 每次 `git commit` 前跑 `security-scan` 技能，有 HIGH 就不提交。

## 语言

和负责人说话、写 `docs/` 用简体中文；代码、注释、提交信息和英文站文案用英文。

## 先读哪份文档

只读和任务有关的。改公开页面的结构、栏目或产品方向之前，先读第一份。

- `docs/SOLVER_PLAN.md`：**现行定位和产品方案**（负责人 2026-12-10 定）：用户路径、首页、工作台 `/solve`、价格、免费次数、练习卷、计算器、不做什么
- `docs/SOLVER_SITE_ARCHITECTURE.md`、`docs/SOLVER_PIVOT_2026-12.md`：上一份的背景和工程细节，代码注释按节号引用；冲突时以 `SOLVER_PLAN.md` 为准
- `docs/POSITIONING.md`：2026-10 的总纲。加实验、奇观、曲线题目前读：学科边界（§2）、实验室和奇观的分工（§3）、借鉴竞品的许可（§6）。它的一句话定位和“不做拍照解题”已被 `SOLVER_PLAN.md` 取代
- `docs/MONETIZATION.md`：价格、次数、付费墙、转化入口；§6 列出所有写着价格承诺的页面，改价时一起改
- `docs/VIDEO_TEMPLATES.md`：模板出片：加模板、改视频工作室、渲染交付、免费预览、答案下的视频卡（§8）
- `docs/NAVIGATION.md`：导航、页面框架、面包屑、内链外链；§8 是新增页面检查表
- `docs/DESIGN_SYSTEM.md`：视觉。文首“纸面与琥珀”覆盖下文旧的色彩、字体、Logo 说明
- `docs/LABS_PLAN.md`、`docs/WONDERS_PLAN.md`、`docs/CURVE_ENCYCLOPEDIA.md`：`/labs`、`/wonders`、`/curves` 各自的规则和新增步骤
- `docs/GPT_TRAFFIC_CHECKLIST.md`：AI 推荐流量、首次来源归因、历次发布记录。改首页 FAQ、实验页文案、`llms.txt`、注册或结账前读
- `docs/CLOUDFLARE_DEPLOYMENT.md`：上线、回滚、迁移状态
- `docs/PROJECT_BRIEF.md`：总览、变更记录（§9）、完整的文档地图（§10）。改动影响定位、页面结构或可维护性时，在 §9 加一条
- `README.md`：网址表、生成素材的命令。“Current Status”停在 2026-10，现状看发布记录和变更记录
- `docs/PIPELINE_REFACTOR_2026-10.md`：已下线的自由生成管线。动规划、IR 或编译器前读，它取代 `PIPELINE_OPTIMIZATION_2026-08.md`

`docs/LIBRARY_PLAN.md` 是存档；`docs/SITE_ARCHITECTURE_PLAN.md` 是旧战略，资源库部分作废。

## 全站都适用的几条

- 已有网址不改；要下线就 301 到同一搜索意图的页面。`/library` 已于 2026-10-15 下线（`src/routes/library/-redirects.ts`），不要重建：知识点进实验室，现象进奇观，曲线进 `/curves`。
- 没有视频模板的页面不承诺视频。自由生成已于 2026-12-23 下线（后台开关 `animation_freeform_enabled`，默认关），不要链过去。
- shapeof.world 的代码是 AGPL、内容是 CC BY-NC：只作参考，不复制代码、文案和海报。

## 命令

- `pnpm dev`（端口 3000）、`pnpm test`、`pnpm build`。改了代码要跑 `pnpm build` 和 `pnpm test`；只改文档不用。`tests/renderer-validator.test.ts` 在没装 numpy 的机器上会失败，和改动无关。
- 要上传的版本用 `pnpm cf:build` 构建：`pnpm build` 出的是 Node 版。`pnpm cf:deploy` 会直接切 100% 流量，本站上线先挂 0% 验证，步骤见 `deploy-cloudflare` 技能开头。
- 数据库：本地是 SQLite（`data/local.db`），生产是 D1（`curvg-db`）。`pnpm db:push` 只碰本地库；`pnpm db:migrate` 不要用，它连不到 D1，在本地会从头建表而报错。改表步骤见 `.claude/rules/server.md`。
- 不要跑 `npx @inlang/paraglide-js compile`：它会用默认策略重写 `src/paraglide/runtime.js`，`/zh` 路由就坏了。要重新生成文案，跑 `pnpm build`。
- 改了栏目、分类、实验或奇观的标题和地址后跑 `pnpm nav:data`。

## 改代码

- **技术栈**：TanStack Start（Vite、nitro、React 19、TypeScript strict，没有 RSC）、shadcn/ui v4（Base Nova）+ Tailwind 4、TanStack Query / Form / Table、Paraglide、better-auth、Drizzle。
- **细则按目录放**，Claude Code 碰到对应文件会自动加载，其他工具改之前先读：
  - `.claude/rules/server.md`：模块、API 路由、写库、改表、配置和密钥（`src/modules`、`src/core`、`src/routes/api`、`src/config`、`src/workflows`、`drizzle`）
  - `.claude/rules/ui.md`：文案和语言、路由、页面框架、block 和 component 的分工、取数、表单（`src/routes`、`src/blocks`、`src/components`、`messages`）
  - `.claude/rules/content.md`：实验、奇观、曲线、视频模板、FAQ、分享图（`src/content`、`src/lib/board`、`src/lib/wonders`、`src/lib/video-templates`）
- `src/components/ui/*` 用 `npx shadcn add` 添加，不手改。`src/routeTree.gen.ts`、`src/paraglide/`、`src/content/nav.generated.ts`、`src/config/db/schema.ts` 是生成的，不手改。
- 技能在 `.claude/skills/`（`.agents`、`.codex`、`.cursor` 下是同一份的链接），来自模板；和本站不同的地方写在各技能的“CurvG 例外”里。
