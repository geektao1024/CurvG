# CurvG：GPT / AI 推荐流量检查清单

来源：`~/aitools/Site-Analysis/docs/project/GPT推荐流量-打法.zh.md`（v1）§3 清单；首次来源归因按
`~/aitools/Site-Analysis/docs/specs/通用/2026-10-23-traffic-source-attribution.zh.md`（下称"归因规格"）。
2026-11-03 逐项核对并补站内缺口。`[x]` 已做，`[~]` 部分，`[ ]` 没做。"本次"指 2026-11-03 这一轮改动，已于 2026-11-03 14:56 UTC 上线（提交 `766cda1`，Worker 版本 `82a3c365`，记录见"发布记录"）。

线上复测：`scripts/ai-crawler-check.sh https://curvg.com [路径…]`（5 种 AI 爬虫 UA，打印状态码、H1 数、FAQPage、`<details>` 数）。

## 本站的 AI 流量（2026-11-03 盘点）

- 10 月 ChatGPT 访问 65 次（GA4 从 10-16 才有）。10-05 至 11-01 的 ChatGPT 落地页（Site-Analysis 本地库 `referral_daily`，GA4）：
  `/` 25、`/labs/geometry` 17、`(not set)` 5、`/math-animation-tool` 4、`/labs/conics`、`/curves/heart-curve`、
  `/curves/golden-spiral`、`/blog/best-math-video-apps` 各 2，其余 10 个页面各 1（实验、曲线、奇观、定价、`/zh/creator`）。
- 所以本轮重点是首页和全部实验章节页（共用一个模板），其次是 `/math-animation-tool` 和曲线页。

## 技术

- [x] HTML 源码里直接有 H1、正文和 FAQ（服务端渲染）。首页、实验页、曲线页、对比页都是 SSR；本次新增的实验页 FAQ 用 `<details>`，
      折叠时答案也在 HTML 里（本地 `curl` 核对：首页 12 个、`/labs/geometry` 11 个 `<details>`）。
- [x] 5 种 AI 爬虫 UA（OAI-SearchBot、GPTBot、ChatGPT-User、PerplexityBot、ClaudeBot）请求 9 个核心页面
      （`/`、`/labs`、`/labs/geometry`、`/curves`、`/wonders`、`/pricing`、`/creator`、`/manim-alternative`、
      `/blog/best-math-video-apps`）全部 200，各 1 个 H1（2026-11-03 线上）。`/curves` 有一次 OAI-SearchBot 请求连接失败，
      重试 3 次都是 200，但耗时 4–6 秒；从本机测各页首字节 2–4 秒（含网络），AI 爬虫超时较短，值得以后看一眼。
- [~] 没被拦截：robots.txt `Allow: /`，只屏蔽 `/admin`、`/settings`、`/render/`、`/api/`（及 `/zh` 对应路径）。
  Cloudflare 后台的 Bot Fight Mode、"Block AI bots" 开关没有核对（本会话不碰 Cloudflare 设置），**待负责人看一眼**。
- [~] sitemap：有首页、34 个实验地址、61 个曲线地址、12 个奇观地址、博客 3 个、3 个关键词页、定价、法律页，加 118 个 `/zh` 地址。
  GSC：Site-Analysis 有 curvg 的 `gsc_page_daily`（07-30 起），资源已验证；sitemap 是否提交、**Bing Webmaster 是否提交未核实**。
  2026-11-12：每个地址都有 `<lastmod>`（实验、奇观、博客读自己的日期，总览页取子页最新，其余在 `src/content/page-dates.ts`，改文案时手动改日期）；新增 `/about`。
- [x] IndexNow（2026-11-12）：key 文件 `public/6485bfde1f61740eaebca5315ff6f3d6.txt`，推送 `pnpm indexnow <路径…>`（中英文一起推，路径必须在线上 sitemap 里；`--all` 推全部，`--dry-run` 只打印）。**以后改了页面，部署后推一次。**
- [x] JSON-LD（本次后）：
  - 首页：`Organization` + `WebSite` + `WebApplication`（本次加了 5 个 `Offer`：Free、Starter 月/年、Pro 月/年，读自
    `src/config/pricing.ts`，和定价页共用 `pricingOffers()`）+ `FAQPage`（9 → 12 条）。
  - 定价页：`WebApplication` + 同样 5 个 `Offer`。
  - 实验章节页：`LearningResource` + `Quiz` + `FAQPage`（本次新增，11–12 条）+ `BreadcrumbList`（有成片的加 `VideoObject`）。
  - 博客：`BlogPosting` + `BreadcrumbList`；曲线页：`LearningResource` + `FAQPage`（2 条）+ `BreadcrumbList`；
    `/manim-alternative`：`FAQPage`（10 条）；`/math-animation-tool`：`FAQPage`（3 → 5 条，2026-11-12）；`/free-math-video-creator`：`FAQPage`（3 条）。这三个关键词页都还没有 `BreadcrumbList`（2026-11-05 用 `seo-check` 查出，老问题）。
  - `/about`（2026-11-12）：`BreadcrumbList` + `AboutPage`（`mainEntity` 是带 `email`、`contactPoint` 的 `Organization`）；首页 `Organization` 也加了这两项。
- [x] llms.txt（111 行）和 llms-full.txt。本次改了 3 处和全站不一致的说法，见"一致性"。

## 内容

- [x] 首屏一句话：
  - 首页（本次）：副标题改为"Free interactive math and physics labs for students and teachers, from middle school to
    first-year university … no sign-in needed. When it clicks, turn it into a narrated lesson video."（中文同步），
    加上原有的眉标"Free interactive labs · AI lesson videos"和"31 labs · Mathematics & Physics · Free, no sign-in"。
  - 首页（2026-12-10 起解题首屏，12-11 补细节）：H1"An AI math solver with clear steps, a graph you can drag, and a final
    answer checked by code."；眉标"AI math solver · steps, graph, check"；输入框下"3 free problems a day · no sign-up"；
    一行小字"Middle school → college · Typed or photo · 8 topic areas"（中文同步）。改免费题数时这句和 FAQ 要一起改。
  - 实验页（本次）：问题和简介下面加一行"Free · no sign-in · runs in your browser"（`labs.ws.free_note`），
    年级标签原来就在。
- [~] FAQ ≥ 10 条、答案第一句给结论：
  - 首页 9 → 12 条（新增"适合谁"、"做一个视频多少钱"（价格读自 `pricing.ts`）、"哪些能免费导出"）。
  - 首页 2026-12-10 改成解题口径，共 11 条（`src/blocks/faq.tsx` 的 `homeFaqEntries`）。顺序：是什么、免费几题（读 `SOLVE_DAILY_LIMITS`）、能解哪些题、答案怎么验算、图怎么来、和聊天 AI 的区别、适合谁、Unlimited 价格、实验免费吗、能做成视频吗、哪些能免费导出。
  - 实验章节页 0 → 11–12 条（`labFaq()`，`src/routes/(app)/labs/-labs-page.tsx`）：前半用本章自己的数据（本章的问题和简介、要点、
    年级、引导步骤、小测题数、有无成片），后半是所有实验通用的问答（免费/注册、做成视频和价格、课堂、手机、中英文、数字从哪来）。
    "做成视频"这条按本章有没有对应模板给两种说法（`LAB_VIDEO_TEMPLATES`）。
  - `/manim-alternative` 3 → 10 条（2026-11-05）。
  - `/math-animation-tool` 3 → 5 条（2026-11-12，模板出片口径）。
  - 没做：`/math-animation-tool` 5 条、`/free-math-video-creator` 3 条，曲线页 2 条，`/creator` 没有 FAQ。
- [x] 免费和付费对比表：`/pricing` 的"Plan comparison"表；首页价格条"Labs are free. Pay when you make videos."。
      定价页和 JSON-LD 的价格一致（同一个 `pricing.ts`）。
- [x] "best X" 对比页：`/blog/best-math-video-apps`（8 个工具、开头声明利益相关、并列表）。11-03 把 CurvG 一节改成现在的模板出片，
      并加了"局限（2026 年 11 月）"一段：只有 12 个模板、自由生成是测试版、不能在浏览器改代码、模板都是二维的。
      2026-11-12：每个工具的价格写明"2026 年 11 月"（官网核实：Microsoft 365 Personal $9.99/月、Canva Pro US$144/年、After Effects US$22.99/月等；Canva 月付价没核实到，没写）；
      "The quick answer"加一行把写代码的人引到 `/manim-alternative`（Motion Canvas / Revideo / Remotion）；新增一节"How do I make 3Blue1Brown-style math videos without code?"（Manim / Motion Canvas / CurvG 各适合谁，ChatGPT 11-12 的 Q8 两次因"no-code"推荐了 CurvG）；
      "Python + FFmpeg + LaTeX"改成"LaTeX 可选、0.19 起不用单装 FFmpeg"（Manim 官方安装页和 0.19 更新日志）；页头显示"更新于"日期。
- [x] 最大竞品的替代页：`/manim-alternative`。2026-11-05 改成多家对比（Motion Canvas、Remotion、Blender、GeoGebra、Tracé、LemmaReel、fastanim、CurvG，FAQ 10 条，官网核实日期 11-05），保留与原生 Manim CE 的对比。依据：ChatGPT 诊断里原页 3 次都没被检索到，见 `Site-Analysis/docs/project/GPT诊断记录/CurvG-2026-11-05.zh.md`。
      2026-11-12 补到 9 家：Revideo 并进 Motion Canvas 一条（Motion Canvas 的分支，仓库已搬到 `midrender/revideo`，团队主要在做 Midrender），新增 Synfig（GPL 桌面 2D 动画软件，没有公式支持，最新正式版 1.4.5 是 2024-05）。依据：11-12 诊断 Q2 三次里 Revideo 出现 3 次、Synfig 2 次。第二个按钮从旧流程的 `ai-manim-animation-workflow` 改链到对比文章。
- [~] 3–5 篇 how-to：只有 `/blog/ai-manim-animation-workflow` 1 篇。31 个实验章节本身是"怎么理解 X"的承接页，
  但"how to make a math video / how to animate a function"这类任务问题还没有指南。
- [ ] 原创数据页：没有。候选：用 60 条曲线已算好的弧长、面积等关键值做一张总表页；或奇观页里已经钉在测试里的数字。
- [x] About / 方法说明页：`/about`（2026-11-12）：CurvG 是什么、实验 / 曲线 / 奇观 / 模板视频 / 自由生成测试版 / 对比页各自怎么核对、怎么报错、联系邮箱 `hello@curvg.com`（agentic-inbox 里 11-12 新建的邮箱）。没写具名的人（负责人另定）。页脚"法律"栏改成"关于"，加关于页和联系邮箱。
- [~] 程序化页面：曲线页 H1 下有一句话 + 公式和关键值，FAQ 只有 2 条；实验页本次有了数据驱动的 FAQ。

## 一致性（2026-11-03 已修）

- [x] 没有"永久免费"和付费并存的说法：全站口径"实验、奇观、曲线免费；视频按数量付费；每个验证邮箱的账号 3 个 720p 带水印预览"。
- [x] 宣传了没有的功能 / 过时说法，本次改掉：
  - `/blog/best-math-video-apps`（中英）："Planning is free; new accounts include starter render credits / 新账号附带起步渲染额度"。
    注册送积分线上没开（`MONETIZATION.md` 2026-10-15 已记录），改成 3 个免费预览。
  - `llms.txt` / `llms-full.txt`：定价写"curated AI models"（套餐不按模型分档）；Creator 描述成"审场景方案再渲染"的旧流程；
    llms-full 的产品描述还是"AI math animation maker"。都改成模板出片 + 自由生成测试版。
  - 首页 FAQ："what is / difference / accuracy / labs → video"四条还在讲旧的自由生成流程（"审方案和代码"），改成模板出片，
    并写明自由生成是测试版、可能出错。
- [x] 数字口径：llms.txt 写"a 30-curve encyclopedia"，同一文件列表写 60 条；改为 `${CURVES.length}`（现 60）。
- [x] 界面上没有发现误导性展示。
- [x] `/math-animation-tool` 整页改成模板出片（2026-11-12）：标题"Templates to MP4, No Code"，步骤是选模板 / 调参数 / 云端渲染，"几何与证明"卡换成模板真有的"三角函数与曲线"，FAQ 改掉"直接改场景方案"并加两条（模板没覆盖怎么办、数字怎么保证对）。
      `/pricing` 对比表"AI workflow"一行改成"模板出片：全部验证过的视频模板、可下载的 Manim 源码"（删掉重复的"复制与下载 Python"行）；首页 meta description 和 llms-full 的首页描述改成模板出片。
- [x] 模板视频是无声的，旁白以画面字幕呈现（`src/lib/video-templates/manim.ts` 的 `caption()`），但首页、实验页 CTA、对比文章、llms.txt 写的是"narrated / 配音"。2026-11-12 改成"captioned / 带字幕"或去掉。实验自己的成片（`labs.faq.film`）确实有配音，没改。
- [x] 首页"从实验到视频"一节和 `/blog/ai-manim-animation-workflow` 改成模板出片（2026-11-12 第二次发布，负责人要求）：首页去掉"镜头 N"标签和"先检查分镜和代码"，写明按钮打开对应模板、参数按实验填好；博客整篇重写（新标题"How a Topic Becomes a Verified Video"，12 个模板表、自由生成测试版的边界、FAQ），封面图用 `scripts/brand-images.mjs` 重新生成。

## 归因（本次，2026-11-03 14:56 UTC 上线）

按归因规格整套实施（CurvG 之前只有 `user.utm_source` 一列，没有地方写它）：

- [x] 来源判定：`src/lib/attribution.ts`（纯函数，移植自 CartoVoxel `deriveTouch`）。规格 §4 全表，含 `utm_source=chatgpt.com → chatgpt`；
      另加两点：`utm_source` 是表里的名字（如 `perplexity`）时也用表里的 medium；从 Stripe / PayPal / Creem 付款页和
      `accounts.google.com` 回来算站内流程，不算新来源。
- [x] cookie：`cg_ft`（180 天，只写一次）、`cg_lt`（30 天，非 direct 才覆盖），`path=/; SameSite=Lax`，https 下 `Secure`。
      采集组件 `src/components/analytics/attribution-capture.tsx` 挂在 `__root.tsx`，每次整页加载跑一次。
      和规格的一处不同：客户端路由切换时不再跑。SPA 跳转时 `document.referrer` 不变，再跑会把同一个外部来源记到后面的页面上。
- [x] D1：`drizzle/0006_traffic_attribution.sql`，`user` 加 6 列、`order` 加 9 列（文本列 `DEFAULT '' NOT NULL`，`*_at` 毫秒整数可空），
      加 `idx_user_ft_source`、`idx_order_ft_source`。只有 `ALTER TABLE … ADD` 和 `CREATE INDEX`。三个方言的 schema 模板同步。
- [x] 写入点：注册 `databaseHooks.user.create.before`（`src/core/auth/index.ts`，邮箱注册、Google OAuth、One Tap 都经过这里；
      出错不挡注册）；下单 `createCheckout` 插入 pending 订单时写 9 列（优先用户行，用户行为空且 cookie 早于注册时间 10 分钟内才用 cookie；
      读用户失败就留空）；续费 `handleSubscriptionRenewal` 从用户行复制 `ft_*`、`lt_*` 留空；付款成功的更新不碰这些列。
- [x] 不外泄：6 个用户字段在 better-auth 里 `input: false, returned: false`；用户侧订单接口本来就只选固定列。
- [x] 隐私政策（中英）新增"访客从哪里来"一节，写明 `cg_ft` / `cg_lt` 存什么、存多久、会复制到账号和订单、会记进 Google Analytics（2026-11-03，归因规格 §6）。
- [x] 单测：`tests/attribution.test.ts` 覆盖规格 §7 全部 11 条 + 站内流程来源（已加进 `pnpm test`）。
- [x] 本地端到端（2026-11-03，本地 D1 + headless Chromium，测完已删除测试账号）：
      打开 `/labs/geometry?utm_source=chatgpt.com` → `cg_ft = chatgpt/ai//labs/geometry`（Lax、非 HttpOnly、180 天）；
      之后直接访问 `/pricing`，`cg_ft` 不变；邮箱注册 → 用户行 `ft_source=chatgpt`、`ft_landing_path=/labs/geometry`；
      注册返回和 `/api/auth/get-session` 都不含 `ft_*`；发起结账 → 订单行 `ft_source=chatgpt`、`lt_source=chatgpt`
      （本地用假 Stripe key，订单停在 failed，只为验证插入）。只带 referrer 的三种情况：chatgpt.com → chatgpt/ai，
      google.com → google/organic，本站 → direct。
- [x] GA4（本次）：`gtag('set','user_properties',{first_source, first_medium, first_ai})`；AI 来源的会话发一次 `ai_referral`
      （`ai_source`、`landing_page`，sessionStorage 防重复）。本地用桩 `gtag` 验证过。
- [~] 转化事件：站内还没有发任何 GA4 事件（注册、结账、出片都没有）。转化以 D1 为准，工作台读 D1 就够；GA4 里要看漏斗再加。
- [ ] GA4 后台（负责人手动）：用户范围自定义维度 `first_source`、`first_medium`、`first_ai`，事件范围 `ai_source`、`landing_page`；
      复制默认渠道组，在 Referral 之前加"AI Assistants"渠道（正则见打法 §2 第 6 步）。

### 上线步骤（每步都要负责人授权）

**注意，生产 D1 的迁移记录和实际结构不一致**（2026-11-03 只读查询）：`d1_migrations` 只记到 `0004`，
但 `0005` 加的三列（`animation_planning_attempt.input_tokens` 等）生产上已经有了，应该是当时手动执行的。
直接跑 `wrangler d1 migrations apply --remote` 会在 0005 报 duplicate column 后停住，0006 不会执行。按下面的顺序做：

1. 补记 0005：
   `npx wrangler d1 execute curvg-db --remote --command "INSERT INTO d1_migrations (name) VALUES ('0005_clean_frightful_four.sql')"`
2. 跑迁移（只会执行 0006）：`npx wrangler d1 migrations list curvg-db --remote` 确认只剩 0006，再
   `npx wrangler d1 migrations apply curvg-db --remote`。
3. 核对：`select name from pragma_table_info('user') where name like 'ft_%'` 应有 6 行，`order` 的 `ft_%`/`lt_%` 应有 9 行。
4. 部署 Worker（必须在第 2 步之后：新代码注册时会写新列）。
5. 冒烟（只读查询）：用 `https://curvg.com/?utm_source=gpt-smoke-test` 进站注册一个测试账号，查它的 `ft_source`；
   发起一次结账（打开 Stripe 页即可），查这笔订单的 `ft_source`、`lt_source`。
6. 把上线时间（UTC）告诉 Site-Analysis，工作台按归因规格 §9 核对后打开 `has_attribution`。

回滚：Worker 回到上一版本即可，新列留着无影响。

### 发布记录（2026-11-03，负责人授权）

- 提交 `766cda1`，已推送 `origin/main`。发布前 security-scan 通过（脚本无发现；人工审查补了隐私政策里的 cookie 说明）。
  从 `766cda1` 的干净 git 工作树构建部署（只拷入 gitignored 的 `wrangler.jsonc`、`.env.production`），`pnpm run cf:deploy`。
- D1：先只读确认迁移记录到 0004、0005 的三列已在、0006 的列和索引都不存在（用户 265、订单 12）。
  Time Travel 书签 `00004b67-00000000-00005118-3ff7700eb6f6407c08d05932a9d4b629`（14:54 UTC）。
  补记 0005（1 行）→ `migrations list` 只剩 0006 → `migrations apply --remote` 只执行了 0006（18 条语句）。
  之后：`user` 6 个 `ft_*` 列、`order` 9 列、2 个索引都在，用户和订单行数不变。
- Worker：`82a3c365-26ec-4c3a-a352-0be566523b30`，2026-11-03 14:56:21 UTC 起 100%。上一版本 `67aa848f-4df8-41fe-9089-1b7d4d0af451`。
- 冒烟（headless Chromium，线上）：`/?utm_source=smoke-1103` → `cg_ft` = `smoke-1103/referral//`（Secure、Lax）；邮箱注册
  → 用户行 `ft_source=smoke-1103`、`ft_landing_path=/`；注册返回和 `get-session` 不含 `ft_*`；发起结账，打开 Stripe 结账页
  （没付款）→ 订单行 `ft_source`、`lt_source` 都是 `smoke-1103`，状态 `created`。首页 12 条 FAQ + Offer、`/labs/geometry`
  中英文 11 条 FAQ + "免费"一行、llms.txt 新口径都已在线上。
- 清理：测试号的 `order`、`session`、`account`、`user` 各 1 行已删（按测试号 id 删，事先查过 20 张带 `user_id` 的表只有这 4 行），
  删除后用户 265、订单 12。Stripe 那边的结账会话没付款，24 小时后自动过期。
- 回滚：`npx wrangler rollback 67aa848f-4df8-41fe-9089-1b7d4d0af451`（新列留着无害）；如要连数据库一起回退，
  `npx wrangler d1 time-travel restore curvg-db --bookmark=00004b67-00000000-00005118-3ff7700eb6f6407c08d05932a9d4b629`
  （会丢掉书签之后的所有写入，只在必要时用）。

## 发布记录：`/manim-alternative` 多家对比（2026-11-05，负责人授权）

- 提交 `fa38291`，推送 `origin/main`。从这个提交的干净 git 工作树构建部署（只拷入 gitignored 的 `wrangler.jsonc`、`.env.production`），`pnpm run cf:deploy`。没有数据库迁移，没有写生产 D1。
- Worker `636144c7-eccd-4237-8186-944815598f8f`，2026-11-05 06:06:59 UTC 起 100%。上一版本 `82a3c365-26ec-4c3a-a352-0be566523b30`。
- 回滚：`npx wrangler rollback 82a3c365-26ec-4c3a-a352-0be566523b30`。
- 发布前对照代码核实了页面里的本站说法：12 个模板（`VIDEO_TEMPLATES`）、全 2D、不能在浏览器改代码、31 个公开实验（`publicLabs()`）、3 个免费预览（`animation_free_previews` 线上未设，默认 3）、Starter 300 积分 ÷ 20 ≈ 15 个、Pro 1,000 ÷ 20 ≈ 50 个（线上 `animation_render_credits` = 20）、Manim 源码可查看复制下载（`video-studio/studio.tsx`）、失败退积分（`ai-tasks/service.ts`）。
- 发布前改掉的：保留下来的旧文案还在讲"审场景方案""编辑规格"（`row_skill_curvg`、`row_control_curvg`、`when_curvg_2`、`faq3_a`），改成模板出片；"大家问得最多的对比"没有依据，改掉（`table_desc`）；中文的"清晰的 1080p"改成全站口径"1080p 无水印"。页脚读的就是 `landing.footer.manim_alternative`，没有兜底列表。
- 规范：`docs/NAVIGATION.md` §7 原来写"不链竞品"，加了对比页和替代页的例外。`docs/MONETIZATION.md` §6 把这一页列进页面承诺清单，因为文案里写死了价格和视频数。
- 检测：`pnpm test` 651/651；`tsc` 205 行，和发布前基线相同，改动文件 0 条（主工作区要先构建一次重新生成 `src/paraglide`，否则新 key 会报错）；`pnpm build`、`pnpm cf:build` 通过；`seo-check` 本地和线上都过（32 个页面 + robots/sitemap/OG）；en/zh 键集一致（1904）。
- 冒烟（线上）：
  - 中英文两页 × OAI-SearchBot、ChatGPT-User、GPTBot 全部 200；1 个 H1、8 家工具、8 条短板、HTML 10 条 FAQ、JSON-LD `FAQPage` 10 条，两者顺序一致，语言正确。
  - headless Chromium 390px、1440px：中英文两页和首页、`/pricing`、`/math-animation-tool`、`/free-math-video-creator` 都没有页面级横向溢出，没有 JS 报错。手机上两张表（640px）在自己的容器里滚动。
  - 16 个不重复链接都返回 200。外链都是新窗口 + `noopener noreferrer`；中文页内链带 `/zh`；真实点击内链和外链都正常。
  - llms.txt、llms-full.txt 是新描述，旧描述 0 处；sitemap 有中英文两个地址；页脚中英文都生效。
  - 抽查：首页 12 条 FAQ + 5 个 `Offer`，`/pricing` 5 个 `Offer`，两个关键词页 FAQ 仍是 3 条，`/labs/geometry` 11 条。
  - `scripts/ai-crawler-check.sh` 50 次请求 49 次 200。1 次（`/manim-alternative` + GPTBot）5 秒连接失败，同 UA 重试 6 次都是 200。偶发，和 11-03 `/curves` 那次相同，分不清是本机网络还是边缘节点。同时修了脚本：请求失败时不再沿用上一次响应的 H1 和 FAQ 数字。
- IndexNow：**没有推**，仓库里没有脚本，`public/` 也没有 key 文件。
- 复查：2026-11-19 前后由 Site-Analysis 再问一轮 ChatGPT，诊断记录见 `Site-Analysis/docs/project/GPT诊断记录/CurvG-2026-11-05.zh.md`。

## 发布记录：11-12 诊断的调整（2026-11-12，负责人授权）

- 依据：Site-Analysis `docs/project/GPT诊断记录/CurvG-2026-11-12.zh.md`（D-055）的"给 CurvG 会话的调整要求"。负责人 11-12 授权改完直接推送、部署。
- 提交 `4dc031d`，推送 `origin/main`。从这个提交的干净 git 工作树构建部署（只拷入 gitignored 的 `wrangler.jsonc`、`.env.production`），`pnpm run cf:deploy`。没有数据库迁移，没有写生产 D1。按"一次只部署一个站"，等 CropDen（`a91be4cd`）、Blocksona（`b04469b6`）冒烟完才部署。
- Worker `da1c11c9-f6b6-4ddb-a831-f9f0eeba2082`，2026-11-12 07:12:21 UTC 起 100%。上一版本 `636144c7-eccd-4237-8186-944815598f8f`。回滚：`npx wrangler rollback 636144c7-eccd-4237-8186-944815598f8f`。
- 竞品事实（11-12 官网、GitHub API、npm / PyPI 核实）：Revideo 自称 Motion Canvas 的分支，仓库已 301 到 `midrender/revideo`，npm 0.11.0（2026-07-10），团队"now primarily works on Midrender"；Synfig GPL v3，正式版 1.4.5（2024-05-19），开发版 1.5.5（2026-03），源码里没有 LaTeX 功能；Motion Canvas 正式版仍是 v3.17.2（2024-12），之后只有 3.18.0-alpha.0；Manim 安装页"Step 2 (optional): Installing LaTeX"，0.19.0 更新日志写明不用再装 FFmpeg；Microsoft 365 Personal $9.99/月或 $99.99/年，Canva Pro US$144/年（月付价没核实到，没写），After Effects US$22.99/月（年度计划按月付）。blender.org、canva.com 对抓取返回 403，Blender 许可读的是官方仓库 README / COPYING。
- 检测：`pnpm test` 651/651（本机 `python3` 是 3.9，渲染器校验脚本要 3.10+，用 Homebrew 3.11 跑）；`tsc` 205 行，和发布前基线相同，改动文件 0 条；`pnpm build`、`pnpm cf:build` 通过；`seo-check` 本地 32 个页面 + robots/sitemap/OG 通过；security-scan 无发现；en/zh 键集一致（1921）。
- 冒烟（线上）：
  - 中英文的 `/about`、`/pricing`、`/math-animation-tool`、`/manim-alternative`、`/blog/best-math-video-apps` 和首页都 200、各 1 个 H1。JSON-LD：`/about` `BreadcrumbList` + `AboutPage`（`Organization` 带 `hello@curvg.com`），首页 `Organization` 带邮箱；`/math-animation-tool` `FAQPage` 5 条，`/manim-alternative` 10 条，首页 12 条。
  - 定价卡片 SSR：Starter "$9.90/mo, or $7.92/mo billed yearly ($95 a year)"，Pro "$18.90/mo, or $15.08/mo billed yearly ($181 a year)"，中文"每月 US$9.90，或按年付每月 US$7.92（每年 US$95）"；对比表没有 "AI workflow" / "Reviewable"。
  - 对比文章中英文："Updated Nov 12, 2026"/"更新于"、新一节、Revideo、链到替代页各 4 处，"FFmpeg + LaTeX" 0 处。替代页中英文 Synfig、Revideo、Midrender 都在。工具页旧流程字样 0 处。首页 meta 是新描述。页脚中英文有关于页和 mailto。
  - sitemap 238 个地址全部有 `lastmod`，含中英文 `/about`；llms.txt 有 `/about`、"Nine Manim alternatives"、"captioned MP4"，llms-full 首页旧描述已去掉。key 文件 `text/plain` 200。
  - `scripts/ai-crawler-check.sh` 11 个地址 × 5 种 AI 爬虫 UA，55/55 都是 200。
  - headless Chrome 390px、1440px：11 个页面都没有页面级横向溢出，没有页面脚本错误（控制台只有未登录时 Google One Tap 的 FedCM 提示）。
- IndexNow：07:21 UTC 推了 14 个地址（`/`、`/about`、`/pricing`、`/math-animation-tool`、`/manim-alternative`、`/blog`、`/blog/best-math-video-apps`，各中英文），返回 202（已接收，key 待校验）。
- 站外：CurvG 提交到 Indie Alternatives（`https://indiealternatives.dev/submit`，2026-11-12 06:44 UTC，邮箱 `hello@curvg.com`，分类 Animation / Education / Video，定价 freemium，平台 web），页面显示"Thanks, we got it."，等人工审核。`hello@curvg.com` 是同一天在 agentic-inbox R2 里新建的邮箱（`mailboxes/hello@curvg.com.json`）。
- 复查：Site-Analysis 下一轮（约 11-19 至 11-26）看 Q2、Q6 能不能检索到 `/manim-alternative`，Q8 能不能保持。

## 发布记录：开邮箱验证、首页和流程文章改成模板出片（2026-11-12 第二次，负责人授权）

- 负责人 11-12 原话："邮箱注册这个开邮箱验证。首页那个改下。博客的那个也改下。……直接推送更新部署上线。"
- 提交 `949acc8`，推送 `origin/main`。干净工作树构建部署（拷入 gitignored 的 `wrangler.jsonc`，这次加了 `"send_email": [{ "name": "EMAIL" }]`，和 `.env.production`）。等 Blocksona（`9238bed3`）冒烟完才部署。
- Worker `132f67cd-5888-43d6-a855-e5a14be7dffa`，2026-11-12 07:51:29 UTC 起 100%，绑定里有 `env.EMAIL (unrestricted) Send Email`。上一版本 `da1c11c9-f6b6-4ddb-a831-f9f0eeba2082`。
- 邮箱验证：原来没开，是因为 CurvG 生产上根本没配发信服务（`config` 表和 Worker 密钥里都没有 Resend 或 Cloudflare 发信）。curvg.com 的 Cloudflare Email Sending 10-23 就已开通（`wrangler email sending settings curvg.com`：Enabled，DKIM `cf-bounce`）。验证信是事务邮件，按条款可以走 Cloudflare（playbook `营销邮件发信`）。代码改成没有 REST token 时走 Worker 的 `send_email` 绑定（`src/core/email/cloudflare.ts` 的 `cloudflareEmailFromConfigs`，auth 和 `/api/config/public` 共用），不用新建 API token。
- 生产 D1 `config`（07:52 UTC，写 3 行，原来都不存在）：`email_provider=cloudflare`、`cloudflare_email_sender_email=CurvG <hello@curvg.com>`、`email_verification_enabled=true`。之后 `/api/config/public` 的 `email_verification_enabled`、`password_reset_enabled` 都是 `true`（找回密码邮件也随之能用了）。撤销：`DELETE FROM config WHERE name IN ('email_provider','cloudflare_email_sender_email','email_verification_enabled')`，5 秒内生效，不用部署。
- 端到端（线上）：R2 建临时邮箱 `verify-smoke-1112@curvg.com` → `POST /api/auth/sign-up/email`（返回 `emailVerified: false`、没有自动登录）→ `send-verification-email` → agentic-inbox 日志 `rcptTo` 是测试邮箱、退信域 `cf-bounce.curvg.com`，`createEmail` ok；邮件发件人 `hello@curvg.com`、标题 "Verify your email - CurvG"，链接 `https://curvg.com/api/auth/verify-email?token=…&callbackURL=/creator`；curl 打开链接 302 到 `/creator`，会话里 `emailVerified: true`，`/api/animations/models` 返回 `freePreviews: 3`。清理：查过 19 张带 `user_id` 的表，只有 `session`、`account` 各 1 行，连同 `user` 1 行按测试号 id 删除（用户 275 → 274）；R2 测试邮箱删除。
- 影响：之前邮箱注册、没验证的用户（11-05 查是 31 人），下次登录会被要求先验证，登录页自动补发验证信；已登录的会话不受影响。Google 登录本来就是已验证。剩余风险（低）：有人大量注册会占用整个 Cloudflare 账号共用的每日发信额度；better-auth 生产默认限流，代码里同一邮箱 60 秒只发一封。
- 首页"从实验到视频"一节、`/blog/ai-manim-animation-workflow`（新标题 "AI Manim Animation: How a Topic Becomes a Verified Video"，中英文，封面重新生成）改成模板出片。
- 检测：`pnpm test` 655/655（新增 `tests/cloudflare-email.test.ts` 4 条；Python 3.11）；`tsc` 205 行同基线、改动文件 0 条；`pnpm build`、`pnpm cf:build` 通过；本地 `seo-check` 通过；security-scan 无发现。
- 冒烟（线上）：中英文首页没有"Shot / 镜头"和"分镜"字样、新标题在；中英文博客 200、新 H1、`BlogPosting` + `BreadcrumbList`、没有 "reviewable"；llms.txt 旧标题 0 处；sitemap 这篇 `lastmod` 2026-11-12；AI 爬虫 UA 5 个地址 × 5 种 25/25 都是 200；headless Chrome 390px、1440px 下首页、博客、`/sign-up`、`/verify-email` 都没有横向溢出、没有脚本错误。
- IndexNow：08:00 UTC 推 `/`、`/blog`、`/blog/ai-manim-animation-workflow`（各中英文，6 个），返回 200。

## 发布记录：扣积分和退积分整批写入（2026-12-27，负责人授权）

- 负责人原话："按建议来。"（建议是：修好上线、改成先扣快过期的积分、上线后跑一次只读对账。）提交 `51eace0`，没有数据库改动，没有新配置。
- 改了什么见 PROJECT_BRIEF 同日一条，写法见 `.claude/rules/server.md`“写库”。和 AI 流量无关。
- 检测：`pnpm test` 762/764，跳过 1 条只适用于 SQLite 的，唯一失败仍是 `renderer-validator` 缺 numpy；改动文件 `tsc` 0 条；`pnpm build`、`pnpm cf:build` 通过，`(void 0)(` 为 0；security-scan 无发现。
- Worker `a51be860-96f0-4e98-b529-d3c3a8e689ae`：先挂 0% 带覆盖头验证，13:05:52 UTC 切 100%。回滚：`CI= npx wrangler rollback bebcb7d4-3fe0-412b-a9c4-6d8463294933 --name curvg -y`。
- 验证：28 个地址（首页、解题、价格、登录、中文页、条款、会话接口等）切换前后状态码、标题、H1、规范网址都一样；未登录调视频导出仍返回 401；切换后看了约一分钟日志，31 个请求没有报错。
- 对账（生产只读查询，切换后跑）：没有发现扣减和消费记录对不上的积分，不用补账。
- **没在线上做的**：没有真的扣一次或退一次积分，这部分只在本地 D1 上测过。
- 坑：本机代理不稳时，`wrangler versions deploy` 会报 `fetch failed`，这次切换第一次就没生效。切完要用 `wrangler deployments status` 读回版本；curl 返回 000 先看错误码，这次都断在 TLS 握手，请求没到 Worker。

## 发布记录：接入 CiteHot 访问统计（2026-12-24，负责人授权）

- 负责人在 CiteHot 工作台里接入 CurvG 后要求装统计代码。提交 `fc66d8b`，没有数据库改动。
- 做什么用：看哪些 AI 助手（ChatGPT、Perplexity 等）把人带到了哪些页面。数据在 <https://citehot.com/app/curvg.com> 的“访问与爬虫”。
- 改了什么：`src/components/analytics/citehot.tsx`，在根布局里和 GA、Clarity 放一起，只在生产构建里输出。只发页面路径、`utm_*` / `ref` 和来源网站，不设 Cookie；`/admin`、`/settings` 不上报，`/render/*` 不加载。隐私政策中英文各加一段，修订日 12-24。
- 检测：`pnpm test` 741/742（唯一失败仍是 `renderer-validator`）；`tsc` 204 条，和改前逐条一致；`pnpm cf:build` 通过；security-scan 无发现。
- Worker `bebcb7d4-3fe0-412b-a9c4-6d8463294933`：先挂 0% 带覆盖头验证，02:32 UTC 切 100%。回滚：`CI= npx wrangler rollback 564566ac-f494-4049-90a5-9735204ce0ba --name curvg -y`。
- 验证：31 个地址新旧对比，状态码、标题、H1、规范网址都一样，页面里只多这一行；真实浏览器打开首页再点进 `/labs`，CiteHot 收到 1 次访问、2 次浏览，打开 `/settings` 没有上报。

## 发布记录：答案接视频、登录后接着做、页面变轻（2026-12-23，负责人授权）

- 负责人原话："结合你前面建议的，一起整合修复调整实施，推进更新部署上线。"
- 改了什么见 PROJECT_BRIEF 同日一条，依据见 ROADMAP 待修清单和 `docs/research/conversion-2026-12-23.md`。提交 `19421d1`。没有数据库改动。
- 和 AI 流量有关：从 ChatGPT 进来的人多半落在 `/solve`，脚本从 863 KB 降到 550 KB；答案下直接给这道题的视频。`llms.txt`、两篇博客和关于页去掉了自由生成的说法。
- 检测：`pnpm test` 741/742（唯一失败仍是 `renderer-validator` 缺 numpy）；改动文件 `tsc` 0 条；`pnpm build`、`pnpm cf:build` 通过，`(void 0)(` 为 0；security-scan 无发现；线上 `seo-check` 32 页通过。
- Worker `564566ac-f494-4049-90a5-9735204ce0ba`：先挂 0% 带覆盖头验证，04:18:28 UTC 切 100%。回滚：`CI= npx wrangler rollback 8752958e-a1f7-4e2c-9f9f-7286a822ceb5 --name curvg -y`。
- 验证（0% 带覆盖头）：31 个中英文地址 200，`/library` 仍 301。定积分题 6 秒答完并给出 `riemann-sum` 视频参数；排列组合题不给视频；"chain rule"返回没有对应视频和相近视频；中文"用单位圆解释 cos"匹配到 `unit-circle-trig`。浏览器：首页切到做视频，真实成片在播；答案下的视频卡点进工作室，参数带对；有积分的账号停在"Make HD video · 20 credits"，没有自动扣。测试对话已删。
- 切 100% 后：14 个地址 × 2 轮，28/28 都是 200；sitemap 里 250 个地址的标题、描述、规范网址、语言标注和结构化数据与改前逐条一致。
- **没在线上做的**：没有真的出一条片（会花负责人账号的积分）；"登录后自动开始渲染"是在本地用模拟渲染服务走通的。线上模板出片最近 12 天 12 次全部成功。报警邮件还没有真实触发过。
- IndexNow：首页、视频工作室、练习卷、计算器、单位圆、两篇博客、关于页，返回 200。
- GSC 请求收录：3 个 AP 练习页、练习卷和计算器总览、单位圆、5 个计算器，共 11 个。提交前都是"已发现，尚未编入索引"或"Google 无法识别"。`/calculators/derivative-calculator` 超出当天配额，12-24 补。
- 坑：
  - 覆盖头只对 curl 和本轮 CDP 有效；GSC 检查页截图会超时，改成读页面文字。
  - 浏览器里 `vector-effect: non-scaling-stroke` 会让 `pathLength` 的虚线算错长度，描边动画画不完整，改用 `clip-path`。

## 发布记录：一个应用一个侧边栏、全站文案自明化、法律页重写（2026-12-19 第二次，负责人授权）

- 负责人原话："这个得换，怎么可以有两个侧边栏呢？还有其他你觉得需要优化的，都要进行优化。隐私政策：不要点名 DeepSeek，就说我们用 AI 提供就好了。文案优化：所有的文案都要按照自明性去优化和调整，不要有防御性的描述。"之后："提交推送，做好文档更新，发版上线。"
- 改了什么见 PROJECT_BRIEF 同日"第二次"一条。提交 `7a22004`。
- 和 AI 流量有关：`llms.txt` / `llms-full.txt` 去掉防御性说法，写明答案由程序验算、视频按参数调整、可下载 Manim 源码；`/about` 补上解题、练习卷和计算器；隐私政策不点名 AI 厂商。
- 检测：`pnpm test` 728/729（唯一失败仍是 `renderer-validator` 缺 numpy）；改动文件 `tsc` 0 条；`pnpm build`、`pnpm cf:build` 通过，`(void 0)(` 为 0；security-scan 无发现。
- Worker `8752958e-a1f7-4e2c-9f9f-7286a822ceb5`：先挂 0% 带覆盖头验证，11:47:12 UTC 切 100%。回滚：`CI= npx wrangler rollback 2d96d314-e0b3-4c3c-9d66-07fdfc861f60 --name curvg -y`。
- 验证（0% 带覆盖头）：20 个中英文地址 200，页面里没有 DeepSeek、KIE、Gemini、GPT 字样；新版本的隐私政策有新内容，旧版本没有。浏览器（负责人账号）：`/zh/solve` 解一道例题，步骤、验算、函数图、追问按钮正常，解完把这道题删了；`/creator` 只有一个侧栏，显示"新建视频"和"最近的视频"，失败的红点；手机 390px 抽屉里同样；从侧栏点开一个测试版视频，地址带 `mode=beta`，标题、积分、"…"菜单都在。
- 切 100% 后不带头访问 10 个地址 × 2 轮，20/20 都是 200；线上隐私政策是新文本，中文版没有 DeepSeek。
- IndexNow：`/privacy-policy`、`/terms-of-service`、`/about` 和两篇博客（各中英文，10 个），返回 200。
- 验证时发现（不是这次引入）：中文解题页上只有公式的题（例如 `x^2 - 5x + 6 = 0`），答案整段是英文。提示词只写了"用学生的语言回答"，没有传页面语言（`src/lib/solver/prompt.ts`）。
- 浏览器验证的坑：`Network.setExtraHTTPHeaders` 只在本轮的 CDP 连接里有效，下一轮要重新设，否则打到的是旧版本。

## 发布记录：解题全线换 DeepSeek flash、等待交互重做（2026-12-19，负责人授权）

- 负责人原话："那就全部换成DeepSeek flash 而且优化用户体验……特别是在等待的时候的一些交互。改完以后今天就发版。"
- 改了什么见 PROJECT_BRIEF 同日一条。提交 `a011870`。
- 和 AI 流量有关：从 ChatGPT 进来的访客落在 `/solve`。12-11 到 12-19 这里大多答不出题，现在 DeepSeek 2 秒左右开始出字。
- 检测：`pnpm test` 728/729（唯一失败是 `renderer-validator`，干净工作树上同样失败，和这次无关）；改动文件 `tsc` 0 条；`pnpm build`、`pnpm cf:build` 通过，`(void 0)(` 为 0；security-scan 无发现。
- 生产配置：`/admin/settings` 接口只写入新的 `deepseek_api_key`（加密存储，KIE key 没动）；删掉 `solver_model=gemini-3.1-pro` 这一行。改之前的 D1 书签 `00008d73-00000000-00005146-8baa8709130aaa5e7d1ee24c04dcf84f`。
- Worker `2d96d314-e0b3-4c3c-9d66-07fdfc861f60`：先挂 0% 带覆盖头验证，08:11:30 UTC 切 100%。回滚：`CI= npx wrangler rollback e824a550-bd2e-4c17-9f2d-48eda555df34 --name curvg -y`（回滚后解题又会落到 KIE，目前 KIE 的 Gemini 还是坏的）。
- 验证（0% 带覆盖头，写接口只发给新版本）：14 个中英文地址 200（`/curves` 第一次连接失败，重试 3 次都是 200，和旧版本一样约 4 秒）；解题 5.8 秒，先流式返回思考过程；拍照读题 1.6 到 6 秒（之前 7 到 38 秒），渠道记为 deepseek；5 题练习卷 26 秒，5/5 通过验算；模板匹配 1.8 秒，选中 `derivative-tangent`。`funnel_event` 里没有 `solve_error`、`photo_read_error`、`practice_batch_error`。切 100% 后，不带头访问 10 个地址 × 2 轮，全部 200；用浏览器在 `/zh/solve` 上解了一道例题，秒表、验算、函数图、追问按钮都正常，没有报错。冒烟时写入的 2 个游客对话已删掉。

## 发布记录：分享图、页面描述长度、中文页偶发跳英文（2026-12-11 第四次，负责人授权）

- 负责人原话："改 而且要扩散检查 看下有没有其他问题"、"发现的进行优化调整"，最后"推送推送提交 完成文档相关记录 部署上线"。
- 改了什么见 PROJECT_BRIEF 同日"第四次"一条。提交 `49465aa`（锁住语言存储，修 /zh 偶发 307）、`2340242`（分享图、描述长度、llms、英文引号），已推送。
- 和 AI 流量有关的两处：
  - `llms.txt` 和 `llms-full.txt` 改成共用 `src/lib/llms.ts`，按解题定位写；`llms-full.txt` 去掉了空的"Scene Library"标题，补上实验、奇观和两条产品事实，博客索引归到 Pages。
  - 全站页面描述控制在 160 宽以内（汉字算 2），避免搜索结果和 AI 摘要里被截在半句。
- 检测：`pnpm test` 717/718（唯一失败是 `renderer-validator` 需要本机 numpy，和这次无关）；`pnpm build` 通过；本地爬 250 个地址都是 200，描述都在 160 以内；security-scan 两次提交都无发现。
- 构建：干净工作树，`pnpm cf:build` 两次，`(void 0)(` 都是 0。
- Worker `e824a550-bd2e-4c17-9f2d-48eda555df34`：先挂 0% 带覆盖头验证，05:01:49 UTC 切 100%。回滚：`CI= npx wrangler rollback 8575fc9b-d0fa-4a44-b1c3-247341d93c27 --name curvg -y`。
- 验证（0% 带覆盖头）：
  - 10 个中英文地址各并发 4 次 × 8 轮，320 个请求全部 200，没有 /zh 被 307 到英文（修之前约一成）。切 100% 后不带头再跑 160 个，全部 200。
  - `og:image`：`/` 是 `curvg-social.png`，`/zh` 是 `curvg-social.zh.png`，`/creator` 是 `curvg-video.png`，`/labs`、`/curves` 是本栏第一张图，`/wonders/lorenz-attractor` 是自己的分享图；4 张新品牌图都是 200 的 PNG。
  - 描述宽度：抽查首页、`/zh`、`/labs`、`/curves`、实验页都在 160 以内。
  - `llms-full.txt` 里"Scene Library" 0 处；线上样式表里有 `Latin Quotes`。第一次查样式表没查到，过几秒再查就有了，又是静态文件刚挂上时的延迟。
- IndexNow：推 `/`、`/zh`，返回 200。

## 发布记录：修站点图标（2026-12-11 第三次，负责人授权）

- 负责人发 GSC 截图："在 gsc 里面我们站点是黑色的 logo 你排查看看问题进行修复"；看过原因后选"提交推送并部署"。
- 原因和改法见 PROJECT_BRIEF 同日"第三次"一条：旧 `apple-touch-icon.png` 是坏图，`/favicon.ico` 是 404。提交 `8fe7615`，已推送。
- 构建：干净工作树，`pnpm cf:build` 两次，`(void 0)(` 都是 0。
- Worker `8575fc9b-d0fa-4a44-b1c3-247341d93c27`：先挂 0% 带覆盖头验证，03:21:07 UTC 切 100%。回滚：`CI= npx wrangler rollback 5e1e26c9-72d2-45c2-b1ad-3ccfe3479673 --name curvg -y`。
- 验证：
  - 切换后不带头查 5 个图标地址，都是 200 和对应的图片类型；首页头部有 4 条图标链接，Organization logo 是 `/icon-512.png`。
  - 页面地址状态码不变（`/zh/calculators` 404、`/library` 301，其余 200）。
  - 挂 0% 后马上查的那几秒里，有两个静态文件还是旧版本；过一会儿再查就对了。看静态文件要等几秒再验。
- IndexNow：推 `/`、`/zh`，返回 200。
- Google 的图标缓存要等它重新抓首页。想快一点：在 GSC 用网址检查首页，点"请求编入索引"。

## 发布记录：首页细节打磨（2026-12-11 第二次，负责人授权）

- 负责人原话："做好文档记录 更新 推送 部署"（之前看过本地前后对比截图，说"可以 按照你的建议进行调整 打磨"）。
- 提交 `fb74021`，已推送 `origin/main`。改了什么见 PROJECT_BRIEF 同日"第二次"一条；首屏新文案见上面"内容"一节。没有数据库迁移，没有配置变化。
- 构建：干净工作树 `/Users/mac/aitools/CurvG-release`（`fb74021`），拷入 `wrangler.jsonc` 和 `.env.production`，`pnpm cf:build` 连续两次，`grep -rlE '\(void 0\)\('` 都是 0。
- Worker `5e1e26c9-72d2-45c2-b1ad-3ccfe3479673`：先 `versions deploy 79d429ba@100% 5e1e26c9@0%`，带覆盖头在 curvg.com 上验证后，03:02:31 UTC 切到 100%。回滚：`CI= npx wrangler rollback 79d429ba-c4ad-4b97-b8a4-57cf8720bcf4 --name curvg -y`。
- 验证：
  - 0% 阶段带覆盖头查 17 个地址，`/zh/calculators` 404、`/library` 301，其余 200；中英文首页都拿到新眉标，不带头的请求还是旧版。
  - 浏览器带覆盖头截了 1440 浅色、390 手机、1440 深色、中文首页，都没有横向溢出，解答卡右边缘对齐页头（1359px）。
  - 控制台只有测试方式带来的报错：覆盖头也被加到 Cloudflare 统计脚本和 Google 登录的跨域请求上，被预检拦下，页面自己的脚本没有报错。
  - 切换后不带头再查 9 个地址，结果同上。
- 检测：
  - 测试 712 个过 711 个；没过的是 `renderer-validator` 的一条，要用 Python numpy，本机没装，和这次改动无关。
  - `tests/home-demos.test.ts` 和 `tests/board.test.ts` 23/23。
  - `tsc` 改动文件 0 条。
  - security-scan 无发现。
- IndexNow：03:03 UTC 推 `/`、`/zh`，返回 200。

## 发布记录：AI 解题上线、换负责人自己的 Stripe 正式账户（2026-12-11，负责人授权）

- 负责人原话："正式环境的密钥你也按照测试的方式获取 完成之后进行部署上线吧。"flash 故障时又定："你看下gemini 有别的 flash 的模型么 或者其他更好的模型 你可以综合判断看看"。
- 提交 `60c58ef`（解题、练习卷、计算器、单位圆）、`def1e61`（webhook 验签）、`1b1edb9`（`solver_model` 一处切三条路），都已推送 `origin/main`。
- 构建：干净工作树 `/Users/mac/aitools/CurvG-release`，拷入 gitignored 的 `wrangler.jsonc` 和 `.env.production`，用 `pnpm cf:build`（先 `set -a; . ./.env.production`）。连续构建两次，`grep -rlE '\(void 0\)\('` 都是 0。注意不能用 `pnpm build`：它产出 Node 版本，没有 `.output/server/wrangler.json`，`versions upload` 会报错。
- D1：迁移前书签 `0000827e-00000000-0000513e-a540e542e76388c98ca9ea1e0b660a76`；`migrations apply --remote` 跑了 `0007_solver`、`0008_practice_test`（4 张表、9 个索引，都是新增）。用户 372、订单 12 不变。
- Worker `79d429ba-c4ad-4b97-b8a4-57cf8720bcf4`，2026-12-11 01:28:10 UTC 起 100%。上一版本 `132f67cd-5888-43d6-a855-e5a14be7dffa`，回滚：`CI= npx wrangler rollback 132f67cd-5888-43d6-a855-e5a14be7dffa --name curvg -y`（新表留着不影响旧版本）。中间版本 `a42ebf7a`、`d6247475` 只在 0% 上测过。
- 版本覆盖头 `Cloudflare-Workers-Version-Overrides` 只对当前部署里的版本生效：新版本要先 `versions deploy 旧@100% 新@0%`，否则请求会落到旧版本。
- Stripe 正式账户（香港，账户名 CurvG）：私钥是新版后台按集成建的受限密钥 `rk_live_`（名称 "curvg.com production Worker"，权限“完整访问权限（敏感操作除外）”），创建要负责人在浏览器里做二次验证。webhook 用私钥走 API 建（`we_1UlI5PEX9F4tcSvBOpxlPeIO`，8 个事件，见 MONETIZATION §4），签名密钥直接从返回里拿到。4 项配置在生产 `/admin/settings` 里保存，私钥和签名密钥加密存储。超级管理员账号原来没验证邮箱，负责人在 QQ 邮箱点了验证链接才登录进去。
- 发现并修复：Stripe webhook 一直验签失败。Workers 只有异步的 SubtleCrypto，同步的 `constructEvent` 每次都抛错，所以线上 Stripe webhook 从来没处理成功过。以前的订单靠回跳页 `/api/payment/callback` 去 Stripe 查会话入账；续费、退款、取消订阅都没进系统（当时没有订阅，没有漏账）。改成 `constructEventAsync`（`def1e61`）。线上验证：用签名密钥签一个自定义类型的空事件（服务端忽略、不写库）发到 `/api/payment/notify/stripe`，正确签名 200、错误签名 500。
- 收款验证：后台 Stripe “Test” 建的正式会话能用新私钥查到（`livemode: true`、`managed_payments.enabled: true`）；用已登录账号在定价页点 "Get Unlimited"，跳到 Stripe 收银页，显示 CurvG Unlimited Weekly US$7.99、按地址计税。两个会话都已用 API 作废，测试订单 1 行已删（订单回到 12）。
- KIE 故障：`gemini-3.6-flash` 从 00:30 UTC 起返回 `{"code":500,"msg":"internal error"}`，`gemini-3.8-flash` 返回 503 `channel_paused`，3.5 flash 已下线，其他 flash 名称不支持。100 题评测（`scripts/solver-eval`）：

  | 模型                           | 准确率 | 程序验证 | 验证过但答错 | 中位耗时 | 每题 credits |
  | ------------------------------ | ------ | -------- | ------------ | -------- | ------------ |
  | gemini-3.6-flash（12-10 基线） | 100%   | 98%      | 0            | 8.5 s    | 0.26         |
  | gemini-3.1-pro                 | 99%    | 92%      | 0            | 16.2 s   | 1.42         |
  | gpt-5-6-luna                   | 93%    | 88%      | 0            | 9.0 s    | 0.10         |
  | gpt-5-2                        | 94%    | 89%      | 有           | 9.5 s    | 0.76         |

  luna 错的 7 题里 6 题数学是对的，是答案块 JSON 写了表达式（如 `"y": 500*pi/3`）解析失败，学生看得到答案，只是没有验证标记和图。claude-haiku-5-5 在 KIE 上报内部错误。选 pro：准确率只差 1 题、没有验证过但答错的情况，每题约 $0.007。pro 练习卷 24 题通过 95.8%（每批约 32 s），读图 14/14。

- 生产 D1 `config` 写 `solver_model=gemini-3.1-pro`（01:26 UTC）。`1b1edb9` 起这一行同时管文字解题、练习卷和拍照读题（读图只在值为 `gemini-3.1-pro` 时跟随）。**flash 恢复后删掉**：`DELETE FROM config WHERE name = 'solver_model'`，配置缓存每个 isolate 最长 1 小时。
- 冒烟（线上，新版本）：解题“求 x^3 - 3x 的导数”20 s 出最终答案，有验证标记和图；拍照 6.7 s 读对；练习卷 5 题 67 s 生成完。0% 阶段 29 个地址状态码正确；切换后不带覆盖头再查 18 个，`/zh/calculators` 404、`/library` 301，其余 200。13 页在 390px、1440px 下没有横向溢出、没有脚本错误。测试数据（2 个测试访客的会话、练习卷、事件）已按访客 id 删除，解题相关表都是 0。
- 检测：解题、练习、工具、支付相关测试 67/67 + 46/46；`tsc` 只有基线里的旧错误，改动文件 0 条；security-scan 三次都无发现（`60c58ef` 前修了 `/api/solve/event` 的限流）。
- IndexNow：01:35 UTC 推首页、`/calculators` 及 6 个计算器页、`/unit-circle`、`/practice-tests` 及 3 个 AP 页、`/pricing`，返回 200。

## 诊断

- [ ] 上线后问一轮 ChatGPT（打法 §4 的 6 个问题）。按负责人 11-03 的安排，由 Site-Analysis 会话在 ego 里统一排队问，结果转回本仓库，
      记进打法文档 §8。本会话没有问。

## 反推问题清单（Claude 版，2026-11-03）

打法第 2 步要 ChatGPT、Claude、Gemini 各出一版再合并，ChatGPT 和 Gemini 版待补。每个问题对应现有承接页，没有的标"缺"。

| 意图     | 用户会怎么问                                               | 承接页                                                                         |
| -------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 找工具   | interactive geometry proof tool for students               | `/labs/geometry`、`/labs`                                                      |
| 找工具   | free math simulation website for teachers                  | `/labs`、首页                                                                  |
| 找工具   | best app to make math videos / 3Blue1Brown style animation | `/blog/best-math-video-apps`、`/creator`                                       |
| 找工具   | online tool to animate a function graph without coding     | `/math-animation-tool`（文案待改）、`/creator`                                 |
| 找工具   | interactive unit circle / derivative visualizer            | `/labs/functions/unit-circle-sine`、`/labs/functions/derivative-tangent-slope` |
| 找替代   | Manim alternative without coding                           | `/manim-alternative`                                                           |
| 找替代   | GeoGebra / Desmos alternative for animated proofs          | 缺（对比页只覆盖视频工具）                                                     |
| 怎么做   | how to prove the Pythagorean theorem visually              | `/labs/geometry`                                                               |
| 怎么做   | how to make a math animation video                         | `/blog/ai-manim-animation-workflow`；缺独立指南                                |
| 怎么做   | how to draw a heart curve with equations                   | `/curves/heart-curve`                                                          |
| 怎么做   | how to explain derivatives to high school students         | `/labs/functions/derivative-tangent-slope`                                     |
| 具体事实 | equation of the golden spiral / cardioid area              | `/curves/golden-spiral`、`/curves/cardioid`                                    |
| 具体事实 | what is eccentricity of a conic section                    | `/labs/conics/conic-sections-eccentricity`                                     |
| 值不值得 | is Manim worth learning for teachers                       | `/manim-alternative`                                                           |
| 值不值得 | why does the Fourier series draw any curve                 | `/wonders/fourier-epicycles`                                                   |

## 还缺（按影响排序）

1. （2026-11-12 负责人定：开邮箱验证，见发布记录。）
2. （2026-11-12 已改：首页"从实验到视频"一节和 `/blog/ai-manim-animation-workflow`。）
3. `/math-animation-tool`（5 条）、`/free-math-video-creator`（3 条）和曲线页的 FAQ 补到 10 条；三个关键词页补 `BreadcrumbList`。
4. 原创数据页（曲线关键值总表）；1–2 篇"怎么做数学视频"的指南。`/about` 写不写具名的人（负责人定）。
5. Cloudflare AI 爬虫开关、Bing 提交、GA4 后台配置（负责人）。AlternativeTo 等其他第三方榜单（负责人定）。
