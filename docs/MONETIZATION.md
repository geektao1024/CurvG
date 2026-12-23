# CurvG 收费与转化

更新时间：2026-12-10。定价、套餐文案、付费墙和转化入口以本文为准；定位见 `POSITIONING.md`。

> **2026-12-10 起改成 AI 解题定价**（`docs/SOLVER_PLAN.md` §4）：只卖一个套餐 CurvG Unlimited，分周付、月付、年付。解题不限次（合理使用每天 100 道），另附视频积分。§1 和 §3 讲的视频单位经济学仍然成立，只是视频不再是唯一的付费理由。

## 1. 第一性原理

用户付钱买的是**一个做好的数学视频**。其余都是手段：

| 东西                          | 对用户的价值     | 我们的成本                | 收不收费   |
| ----------------------------- | ---------------- | ------------------------- | ---------- |
| 实验 `/labs`、奇观 `/wonders` | 看懂、玩懂       | 几乎为零（静态 + 浏览器） | 永远免费   |
| 曲线百科 `/curves`            | 查、看           | 几乎为零                  | 永远免费   |
| 模板与 Manim 代码             | 半成品，要自己跑 | 几乎为零（模板不调模型）  | 免费       |
| 720p 带水印预览视频           | 先看到成品       | 渲染算力                  | 免费 3 个  |
| 奇观视频 720p 带水印          | 带走、分享       | 零（读者浏览器里生成）    | 免费不限次 |
| 奇观视频 1080p60 无水印       | 成品，直接能用   | 零（读者浏览器里生成）    | **付费点** |
| 1080p 无水印视频              | 成品，直接能用   | 渲染算力                  | **付费点** |

所以：

1. **免费的部分负责让人来、让人信**；**视频是唯一付费点**，与定位"看、玩、导出"一致。
2. **先让用户看到自己的视频，再要钱**。没见过成品就付费的人极少；每个验证过邮箱的账号有 3 个免费预览视频
   （720p，带水印），付费得到 1080p 无水印版本，预览可以一键导出成高清版（2026-10-16 起，原为"第一个视频免费"）。
3. **档位只差在量和单价**。所有档位走同一套出片流程（模板出片，见 `VIDEO_TEMPLATES.md`），不按模型分档。
4. **在用户想要视频的那一刻给出付费入口**，而且付完回到原来的对话，点"重试"就能渲染。

## 2. 套餐

价格与积分的唯一出处是 `src/config/pricing.ts`；一次标准渲染的积分数由后台配置 `animation_render_credits`
（当前 20）决定，页面上的"约 N 个视频""每个视频约 $X"都按它实时计算。

| 档位                   | 价格        | 每周期积分        | 约多少个高清视频             | 解题                        | 拍照读题    | 练习卷     |
| ---------------------- | ----------- | ----------------- | ---------------------------- | --------------------------- | ----------- | ---------- |
| 免费（游客）           | $0          | —                 | —                            | 每天 3 道                   | 每天 10 张  | 每天 1 套  |
| 免费（登录）           | $0          | —                 | 3 个免费预览（720p，带水印） | 每天 5 道                   | 每天 20 张  | 每天 1 套  |
| Unlimited 周付（默认） | $7.99 / 周  | 100，8 天有效     | 5 / 周                       | 不限（每天 100 道合理使用） | 每天 200 张 | 每天 20 套 |
| Unlimited 月付         | $14.99 / 月 | 440，31 天有效    | 22 / 月                      | 同上                        | 同上        | 同上       |
| Unlimited 年付         | $89.99 / 年 | 5,200，366 天有效 | 260 / 年                     | 同上                        | 同上        | 同上       |

- 拍照读题和练习卷的次数分别在 `src/lib/solver/photo.ts`（`PHOTO_DAILY_LIMITS`）和 `src/lib/practice/types.ts`（`PRACTICE_DAILY_LIMITS`）。读题不占解题次数，但当天解题次数用完时也不能读题；练习卷单独计数，不占解题次数。成本：读一张约 $0.0006，一套 10 题约 $0.015（2026-12-10 实测）。

- 能下单的只有 `PUBLIC_SUBSCRIPTION_PRODUCT_IDS` 里的三个 `unlimited_*`。旧的入门版（$9.90/月）和 Pro（$18.90/月）留在目录里，只是为了让历史订单的 webhook 能找到商品，页面上不再出现。
- 付费判定沿用 `getAnimationAccessTier`：Unlimited 的 tier 是 `pro`。取消后状态是 `pending_cancel`，已付的周期结束前照常可用。
- 付款成功后发一封确认邮件（`src/modules/payment/confirmation.ts`），写明价格、自动续费、去哪里取消。

- 渲染失败或取消自动退还积分；规划永远不扣积分。
- 旧套餐（2026-10 至 2026-12-09，已下架）：入门版 $9.90/月或 $95/年（每月 300 积分），Pro $18.90/月或 $181/年（每月 1,000 积分）。
- 不对外售卖：Enterprise、Lifetime（目录里保留，`PUBLIC_SUBSCRIPTION_PRODUCT_IDS` 之外不能下单）。

## 3. 单位成本与毛利

成本几乎全在大模型（规划 6 个阶段 + 修复重试），渲染（Cloudflare Containers basic，平均 208 秒）每次约 $0.01。
模型 KIE Claude Haiku 5.5：输入 $0.06、输出 $0.30 每百万 token（GPT-6.1 Sol 为 $0.60 / $3.00）。
2026-10-15 按 GPT-6.1 Sol 的线上耗时反推，一个视频约 $0.40；换 Haiku 后估计 $0.03–0.06。
**真实成本以 `animation_planning_attempt.provider_millicredits` 为准**（Kie 实际扣费 × 1000，1 积分 ≈ $0.005）：

```sql
select date(created_at/1000,'unixepoch') d, count(distinct run_id) runs,
       sum(provider_millicredits)/1000.0 kie_credits,
       sum(provider_millicredits)/1000.0*0.005 usd
from animation_planning_attempt where provider_millicredits is not null group by 1 order by 1 desc;
```

到手收入（月付，含税价扣全球平均约 10% 的税，Stripe 标准费 + 海外卡 + Managed Payments 约 7.9% + $0.30）：
入门版约 $7.90，Pro 约 $15.40。按每个视频 $0.05 算，即使额度全部用满，入门版毛利约 90%，Pro 约 84%；
年付 Pro 一次发 12,000 积分（约 600 个视频），全部用光成本约 $30，低于 $181 售价，所以年付积分仍一次性发放。
固定成本（Cloudflare 付费版、ElevenLabs 等）每月约 $15–20，约 3 个入门版订阅即可覆盖。

如果以后换回昂贵模型（单个视频成本超过约 $0.30），Pro 用满会亏，先改本节再改价格或额度。

## 4. 收款：Stripe Managed Payments

Stripe 账户默认开启 Managed Payments：Stripe 作为记录商户（merchant of record），在 80 多个国家代收代缴增值税和销售税、
处理欺诈和争议。对独立开发者这是最省事的合规方式，代价是在标准手续费之外多收一笔 Managed Payments 费用。

- 每个商品必须带合格的税码，否则创建会话直接失败（2026-09 的 8 笔订单全部因此失败）。我们用
  `txcd_10105001`（AI 即服务，云端，个人使用），后台 `stripe_tax_code` 可改。
- 价格含税（`tax_behavior: inclusive`）：定价页写 $9.90，用户结账就付 $9.90，税从里面扣。
- 开启时不能传 `payment_method_types`、`invoice_creation` 等参数（付款方式和发票由 Stripe 决定）；后台
  `stripe_managed_payments=false` 可关闭，关闭后税务合规由我们自己负责。
- **限制**：Managed Payments 不向中国大陆等受限地区的买家收款。中文用户要付费，需要另开渠道（微信支付、支付宝已有代码，
  后台未配置商户号）。

**2026-12-10 换成负责人自己的 Stripe 账户（香港，账户名 CurvG，结算币种港币，美元收款到账时换成港币）。**
本地沙盒已跑通：定价页“Get Unlimited” → Stripe Checkout（显示“Sold through Link”，即 Managed Payments 生效）
→ 测试卡 4242 → 回到 `/solve`，订单 `paid`、周付订阅 `active`、发 100 积分、侧栏显示 Unlimited 已开通。
商品不用在 Stripe 后台建，结账时代码现场生成价格。上线前在生产 `/admin/settings` → 支付里填：

1. `stripe_publishable_key`、`stripe_secret_key`：正式模式（live）的 `pk_live_` / `sk_live_`。
2. 在正式模式建 webhook：地址 `https://<正式域名>/api/payment/notify/stripe`，事件选
   `checkout.session.completed`、`checkout.session.async_payment_succeeded`、`checkout.session.async_payment_failed`、
   `invoice.payment_succeeded`、`invoice.payment_failed`、`charge.refunded`、`customer.subscription.updated`、
   `customer.subscription.deleted`；把它的签名密钥 `whsec_…` 填进 `stripe_signing_secret`。
   这一项没填时定价页显示“暂不能付款”（`getPaymentProviderAvailability` 要求三项都有）。
3. 在正式账户里确认 Managed Payments 已开通（沙盒里能用不代表正式账户已审核通过）。

**2026-12-11 正式上线（发布记录见 GPT_TRAFFIC_CHECKLIST）。** 三项都已在生产填好：
`pk_live_`、受限私钥 `rk_live_`（新版 Stripe 后台按集成建，名称 "curvg.com production Worker"，代码不检查前缀）、
webhook `we_1UlI5PEX9F4tcSvBOpxlPeIO`（上面 8 个事件）的签名密钥。正式模式下 Managed Payments 已生效，
收银页按地址计税。同日修了 webhook 验签：Workers 上必须用 `constructEventAsync`，之前的同步调用每次都失败，
续费、退款、取消订阅从没进过系统。

本地开发库里的 `stripe_signing_secret` 是占位值 `whsec_local_dev_placeholder_not_for_production`：webhook 到不了
localhost，本地靠回跳页 `/api/payment/callback` 去 Stripe 查会话来确认付款。

## 5. 转化路径

```
搜索/分享 → 实验、奇观、百科（免费）
        → "做成视频" → 视频工作室：模板（AI 挑模板、填参数，或从答案下的视频卡、实验、曲线页带参数打开）
        → 没登录先登录，登录后自动开始这段视频
        → 前 3 个视频免费预览（720p、带水印，验证邮箱即可）  ← aha：看到自己的视频
        → "导出高清无水印版" / 第 4 个视频：原页弹出付费窗口（第一条权益是高清视频）→ Stripe 结账
        → 回到这段视频 → 用户点按钮导出（不自动扣积分）
```

奇观页是第二条路径（2026-10-17）：

```
奇观故事播完 → "这段动画可以带走"卡片 / 底栏「导出视频」
        → 选整段故事或"我的版本"、横屏或竖屏
        → 720p 带水印（登录即可，不限次）  ← 分享出去的视频自带 CurvG 水印和网址
        → 预览下方"去掉水印，导出 1080p 60 帧高清版"
        → 积分够：下载时扣一个视频的积分；不够："获取积分" → /pricing?return=/wonders/<slug>?export=1
        → 回到奇观页，导出窗口自动重新打开
```

实现位置：

- 免费预览：`freePreviewsRemaining` / `resolveRenderEntitlement`（`src/routes/api/animations/-shared.ts`）。
  验证过邮箱的账号有 `animation_free_previews`（默认 3）个免费预览，按"花费 0 积分、未失败未取消的渲染任务"计数；
  积分够时一律出高清并扣积分，不够才用免费预览（720p、带水印），都没有返回 402。`0` 关闭免费预览。
- 免费每日上限：`enforceFreeDailyCreations`（同文件），滚动 24 小时内新建对话数（含已删除）达到
  `animation_free_daily_creations`（默认 3，`0` 关闭）即返回 429，创作台弹出带"查看套餐"的提示。付费套餐不限。
- 登录墙和付费弹窗：`src/components/solver/solve-walls.tsx`，由应用框架统一打开（`openWall(reason, context)`）。标题按触发原因写（做视频、出练习卷、题数用完、高清导出、结账），并列出已保存的那件事；登录或付款后自动继续（`src/lib/pending-action.ts`）。
- 不做的：倒计时、划线价、给步骤打码。
- 付款后回跳：定价页读取 `?return=`（只接受 `/creator` 开头的站内路径和 `/wonders/<slug>[?export=1]`），
  未登录时登录后回到带同样参数的定价页。
- 奇观导出：`GET/POST /api/wonders/export`（`src/routes/api/wonders/export.ts`）。视频在浏览器里用 WebCodecs 逐帧编码
  （`src/lib/wonders/export.ts`），服务器不渲染；高清版在读者点"下载"时扣 `animation_render_credits`（与一个模板视频同价），
  流水场景 `wonder_export`。高清文件在浏览器里生成，懂技术的人能绕过扣费；边际成本为零，接受这个风险，不为此上服务器渲染。

## 6. 页面承诺清单

改套餐或文案时，下面这些地方要一起改，且只能写已经上线、在生产上跑得通的能力：

- 定价页 `src/blocks/pricing.tsx` + `landing.pricing.*`（含 FAQ，`src/blocks/pricing-faq.tsx`）。周付、月付、年付三个标签，默认周付；每张 Unlimited 卡片的价格下面写自动续费（`landing.pricing.note_*`）。金额读 `pricing.ts`（2026-12-10）
- 解题工作台付费弹窗 `solve.paywall.*`（`src/components/solver/solve-walls.tsx`，续费说明 `solve.paywall.renewal`）
- 首页价格条 `home.pricing.*`（免费 + 三种付法）、首页 FAQ `landing.faq.free.*`、`landing.faq.video_cost.*`（价格读 `pricing.ts`）、`landing.faq.export.*`
- 首页首屏 `home.solve.*`（"每天免费 3 题"）
- 练习卷页 `/practice-tests`、`/practice-tests/<考试>` 的 FAQ（`src/content/practice-tests.ts`，只有英文）：免费每天几套、Unlimited 每天几套，数字读 `PRACTICE_DAILY_LIMITS`
- 计算器页 `/calculators`、`/calculators/<slug>` 的 FAQ 和输入框下的说明（`src/content/calculators.ts`，只有英文）：二次方程、方程组、graphing、单位圆免费不限次；导数、积分、极限的例题免费，自己的题占解题的每天免费次数（`SOLVER_LIMIT_NOTE`）。“100 道题全对、98 道程序验算”引自 SOLVER_PLAN §6 第 0 步，重测后要一起改（`SOLVER_ACCURACY`）
- 实验章节页 FAQ `labs.faq.video.*`（"3 个免费预览""每周 $X 起"，价格读 `pricing.ts`，`src/routes/(app)/labs/-labs-page.tsx` 的 `labFaq()`）
- 视频工作台的升级提示 `studio.upsell_body`、`studio.out_of_free_body`（周付价格 + 每周约几个视频）
- 首页与定价页 JSON-LD 的 `Offer`（`src/lib/seo.ts` 的 `pricingOffers()`，读 `pricing.ts`）
- 对比文章 `src/content/posts/best-math-video-apps.{en,zh}.mdx` 的 CurvG 一节；流程文章 `ai-manim-animation-workflow.{en,zh}.mdx`（3 个免费预览、高清耗积分、失败退积分，2026-11-12 改成模板出片）
- 替代页 `/manim-alternative` 的 `pages.manimAlt.tool_curvg_*`、`grid_curvg_*`、`row_cost_curvg`、`faq9_a`、`faq10_a`：文案里写死了 $7.99 / $14.99 / $89.99、约 5 / 22 / 260 个视频、12 个模板、31 个实验，不读配置，改价或增减模板时手动改
- 关键词落地页 `/free-math-video-creator`（`pages.free.*`）、工具页 `pages.tool.band_lead`、`pages.tool.step3_desc`（3 个免费预览、失败退积分）
- 关于页 `src/content/pages/about.{en,zh}.mdx`（3 个免费预览、1080p 要付费，不写金额）
- `llms.txt` / `llms-full.txt` 的产品描述（`src/routes/llms[.]txt.ts`、`llms-full[.]txt.ts`，金额和视频数写死）
- 奇观导出窗口 `wonders.export.*`（免费档"带水印、不限次数"，高清档"1080p 60 帧、无水印"，价格读 `animation_render_credits`）

## 7. 监控

每周看一次（D1）：

- 订单：`select status, product_id, count(*) from "order" group by 1,2` —— 出现 `failed` 且没有 `payment_session_id`，
  说明是在创建 Stripe 会话时就失败了（2026-09 两位用户连续 8 次下单全部卡在这一步）。后台"测试 Stripe"按钮能直接看到报错。
- 漏斗：注册数 → 创建过对话的用户数 → 成功渲染过的用户数 → 付费用户数。
- 生成失败：`animation_planning_attempt` 中 `status='failed'` 的 `error_code` 分布。

## 8. 决策记录

- **2026-10-17（奇观导出视频）**：奇观页没有任何付费入口，而它是最适合分享的内容。新增浏览器内导出：720p 带水印免费、
  登录即可、不限次数（我们零成本，分享出去的每条视频都带 CurvG 水印和网址，是获客）；1080p60 无水印收一个视频的积分
  （和模板出片同价，符合"档位只差在量和单价"）。不计入 3 个免费预览名额（那是服务器渲染的成本控制）。

- **2026-10-16（付费主线改为模板出片）**：自由生成上线两个半月没有交付一个用户视频（见 `VIDEO_TEMPLATES.md` 第 1 节）。
  付费主线改为"模板导出 + AI 填参数"，自由生成降为测试版、数学问题改为警告由用户决定；免费从"第一个视频"改为
  "3 个 720p 带水印预览"，付费得到 1080p 无水印。价格与额度不变。

- **2026-10-15（模型与成本）**：生成模型改为 KIE Claude Haiku 5.5（效果更好，token 单价约十分之一）。
  原计划的"Pro 降额度"和"年付按月发放"不再需要（见第 3 节），保留价格与额度；加免费每日上限；每次调用记录 token 与 Kie 扣费。
- **2026-10-15（Stripe）**：线上结账失败的原因确认为 Managed Payments 要求商品税码，我们没传。补上税码
  `txcd_10105001`、价格改为含税、开启时去掉不支持的参数，后台可调。
- **2026-10-15**：审查发现收费链路没有闭环：221 个注册用户、182 人用过创作台，但 263/291 次创作失败、
  除站长外无人渲染出视频、8 笔订单全部在创建结账会话时失败、0 个订阅；页面仍承诺"注册即送积分"
  （线上未开启）和"3 个 / 7 个模型"（已只剩一个模型）。改为：首个视频免费、档位按视频数量和单价区分、
  在积分不足处给出升级入口并在付款后回到原对话；修复 KIE Responses 接口回放 AI 输出时内容类型错误
  （`input_text` → `output_text`），该错误让所有需要修复的场景生成必然失败。
