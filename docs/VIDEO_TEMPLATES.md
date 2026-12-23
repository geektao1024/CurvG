# 模板出片（付费主线）

更新时间：2026-12-23。本文是"做成视频"这条付费主线的唯一出处：为什么改、怎么组织、怎么加模板、怎么计费。
收费规则以 `MONETIZATION.md` 为准。自由生成已在 2026-12-23 下线，它的管线记录在 `PIPELINE_REFACTOR_2026-10.md`。

## 1. 为什么改（第一性原理）

用户付钱买的是**一个数学上对的、做好的视频**。2026-08-01 到 2026-10-16，自由输入 → 大模型从零写整部动画 →
数学审核 → 渲染这条路一个用户视频都没交付出来（近 7 天 34 个会话 30 个失败）。失败不是某个模型的问题，
而是这条路的形状：每一部片都是一次开放式编程，任何一个对象、坐标、时间点出错都会被校验或审核拦下。

竞品对照（2026-10-16）：

- AnimG：同样是 AI 写 Manim，但把"方案确认 + 看片后修改 + 代码可编辑"做成流程本身，错误交给用户；
  免费 2 个带水印的动画，Pro 去水印、1080p。
- Mathos：解题工具，视频只是一种输出，约 30 秒出片，页面直接写"可能出错"。

所以：

1. **付费主线是模板**：每个模板是一段我们写好、测过的代码，参数进、成片出，画面上的每个数都在渲染前用 TypeScript 算好。
   同样的参数，每次得到同样的片。没有模型参与出片，成功率由模板本身决定。
2. **AI 只做小事**：从用户的话里挑模板、填参数（一次小调用，几秒，几乎不花钱），结果经过和表单同一道参数校验。
3. **不做自由生成**：10-16 先降为测试版，之后至少 17 次、没有一次出片，2026-12-23 下线（第 7 节）。
4. **免费给到能感受到价值**：每个验证过邮箱的账号 3 个免费预览（720p，带水印），付费得到 1080p 无水印。

## 2. 代码位置

| 内容                                | 位置                                                                                                                                               |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 模板注册表、参数校验、构建          | `src/lib/video-templates/index.ts`                                                                                                                 |
| 单个模板                            | `src/lib/video-templates/templates/*.ts`                                                                                                           |
| 表达式：NumPy / LaTeX / 纯文本      | `src/lib/video-templates/expr.ts`（解析器复用 `src/lib/board/expr.ts`）                                                                            |
| Manim 工具：版式、主题、字幕、时钟  | `src/lib/video-templates/manim.ts`                                                                                                                 |
| 数值：积分、零点、极值、分数/π 显示 | `src/lib/video-templates/numeric.ts`                                                                                                               |
| 公开目录（创作台用）                | `src/lib/video-templates/public.ts`，`GET /api/video-templates`                                                                                    |
| AI 匹配                             | `src/modules/animations/template-match.ts`，`POST /api/video-templates/match`                                                                      |
| 创建/改参数/渲染                    | `POST /api/animations`（`mode: 'template'`）、`POST /api/animations/:id/template`、`POST /api/animations/:id/approve`（`delivery: 'hd'` 导出高清） |
| 创作台界面                          | `src/components/video-studio/studio.tsx`                                                                                                           |
| 站内入口映射                        | 曲线 `src/content/curves/video.ts`，实验 `src/content/labs/video.ts`                                                                               |
| 本地渲染检查                        | `scripts/render-video-templates.ts`                                                                                                                |
| 测试                                | `tests/video-templates.test.ts`                                                                                                                    |

## 3. 现有模板（12 个）

| id                      | 讲什么                                     | 参数                   |
| ----------------------- | ------------------------------------------ | ---------------------- |
| `function-graph`        | 函数图像：截距、零点、极值点               | f(x)、x 范围           |
| `quadratic-function`    | 二次函数：开口、配方、对称轴、判别式与根   | a、b、c                |
| `function-transform`    | a·f(b(x−h))+k 一步一步变换                 | f(x)、a、b、h、k       |
| `derivative-tangent`    | 割线两侧逼近切线，斜率读数落到 f′(a)       | f(x)、a                |
| `riemann-sum`           | 矩形从 1 到 n，和收敛到定积分              | f(x)、a、b、n、取样点  |
| `integral-accumulation` | 面积函数 A(x) 与微积分基本定理             | f(x)、a、b             |
| `unit-circle-trig`      | 单位圆上的点画出 sin/cos 波                | sin/cos、圈数          |
| `taylor-series`         | 泰勒多项式逼近与收敛半径                   | 六个函数之一、最高次数 |
| `fourier-series`        | 正弦谐波拼出方波/锯齿波/三角波，吉布斯现象 | 波形、谐波数           |
| `parametric-curve`      | 动点描出参数曲线                           | x(t)、y(t)、t 范围     |
| `polar-curve`           | 射线扫出极坐标曲线（含 r < 0）             | r(θ)、θ 范围           |
| `linear-transformation` | 2×2 矩阵变换网格、î ĵ 与单位正方形，行列式 | a、b、c、d             |

每个视频都可以选横屏 16:9 / 竖屏 9:16、纸面（浅色）/ 暗场（深色），字幕跟随界面语言（中文 / 英文）。
曲线百科 44 条曲线、10 个实验章节的"做成视频"直接打开对应模板并带好参数（不经过 AI）。
没有模板的页面不承诺视频：其余 21 个实验章节的按钮是"问解题"，16 条曲线的卡片是"把你自己的方程做成视频"。
`labVideoHref()` 没有模板时返回 `undefined`，不要给它兜底链接。

## 4. 一个模板必须满足

1. **数学在 TypeScript 里算**：画面上出现的数（导数、和、根、行列式）都由模板算好再写进场景；不能算准的（不可导点、
   发散积分、无定义区间）在 `check` 里拒绝，用户在表单上就能看到原因。
2. **参数只走一道门**：`resolveTemplateParams`：丢弃未知键、缺省取默认、范围与类型校验、模板自己的交叉检查。
   表单、AI 匹配、站内链接都走这里，服务端在创建和每次渲染时再走一遍。
3. **代码不拼用户字符**：字符串用 `py()`、数字用 `num()`、表达式用 `toNumpy()`（从语法树打印，全括号）。
4. **时长精确**：所有动画和停顿落在 0.1 秒网格上（`seconds()`），渲染器按计划时长逐帧核对 MP4。
5. **过渲染器校验**：`renderer/validate_scene.py`（测试里逐个模板、横竖两种画幅都跑）。
6. **中文不进 LaTeX**：公式用 `MathTex`，文字用 `Text`（Noto Sans/Serif CJK）；混排用 `panelMixed`。

## 5. 加一个模板

1. 在 `templates/` 新建文件，导出 `VideoTemplate`：`id`、`version`、`category`、中英文标题与简介、`matchHint`
   （写清楚适用和**不适用**的请求，AI 匹配靠它）、`examples`、`params`、`check`、`build`。
2. 在 `index.ts` 的 `VIDEO_TEMPLATES` 里注册；在 `tests/video-templates.test.ts` 钉住它的关键数值。
3. 本地渲染并看接触表：
   ```bash
   docker build -t curvg-manim-preview -f scripts/docker/manim-preview.Dockerfile scripts/docker   # 一次
   npx tsx scripts/render-video-templates.ts <id> [--frame 9:16] [--locale en] [--theme studio] [--params '{...}']
   ```
   输出在 `output/video-templates/<id>-<画幅>-<语言>/`：`scene.py`、MP4、`contact-sheet.png`。
4. 改动会改变已出片效果时，`version` 加一。

## 6. 渲染与计费

- 模板视频的源码在每次渲染时由参数重新构建；渲染器的语义审核（KIE Gemini）和模型修复**不对模板运行**：
  像素指标照常记录，渲染报错直接失败（那是模板 bug，不应让模型改写）。
- 交付档位（渲染器 `delivery`）：`preview` = 1280×720、30fps、右下角与画面中央烧入 CurvG 水印（ffmpeg drawtext，
  渲染器镜像装了 `fonts-dejavu-core` 和 `fonts-noto-cjk`）；`hd` = 1920×1080、无水印。
- 选档（`resolveRenderEntitlement`）：积分够 → 高清，扣 `animation_render_credits`（默认 20）；不够但还有免费预览 →
  预览，免费；都没有 → 402，创作台给出"查看套餐"。免费预览数由后台 `animation_free_previews` 配置（默认 3），
  按"花费 0 积分、未失败未取消的渲染任务"计数，只给验证过邮箱的账号。
- 预览视频完成后，可以一键"导出高清无水印版"（同一个视频重新渲染为 hd，扣积分）。

## 7. 自由生成（2026-12-23 下线）

- 入口全部去掉：`/creator?mode=beta`、匹配不到时的按钮、对话式工作台（`creator-workspace.tsx` 已删）。
- 后端管线还在，由后台开关 `animation_freeform_enabled` 控制，默认关；关着时新建、继续对话和重新渲染都返回 410。只为以后做实验保留。
- 用它做过的旧视频仍在"我的视频"里：能看、能下载、能导出高清；没做完的显示"用模板重做"。

## 8. 答案下的视频卡（2026-12-23）

解题答完后，`matchVideoForProblem()`（`src/modules/animations/template-match.ts`）判断这道题能不能套模板：

- 只接受把握高的匹配。题目里没给的函数不能由模型补；参数还要能真的构建出影片和草图，否则不显示卡片。
- 卡片（`src/components/solver/solve-video-card.tsx`）：用这道题画的草图、一句"会看到什么"、时长、"做这个视频"和"先调一调"。
- 点"做这个视频"：有免费次数就直接开始；没登录先登录，登录后自动开始（`src/lib/pending-action.ts`）。**从不自动扣积分**：要花积分时停在工作室，由用户点写明价格的按钮。
- 匹配准确率用 `scripts/solver-eval/run-video-eval.ts` 测，40 题里 39 题判断正确，中位耗时 1.7 秒。改提示词或加模板后重跑。
- 给用户看的理由不能出现模板编号：提示词里写了，代码也会拦（`namesTemplate`）。

## 9. 视频工作室的交互（2026-10-16）

出发点：用户要的是"一个讲清楚某个数学点的视频"，付费发生在"看到自己的视频之后想要更好的版本或更多视频"的时刻。
所以 /creator 不再是聊天式工作台，而是一页三态：

1. **选**：一句话描述（AI 匹配模板）或在模板库里挑（封面图，悬停播放示例成片）。匹配不到时说明还没有这个主题，给相近的视频，并可以改看分步解答。
2. **调**：左边参数（逐项校验，错误就地显示），右边**实时草图**：每个模板的 `preview()` 用和成片同一套数学在浏览器里画出关键帧，
   改参数立即可见；下方是分镜和"视频里的关键数值"（浏览器端跑一遍 `build()` 得到）。不调用模型、不花钱。
3. **看**：渲染进度（已提交 → 渲染 → 检查画面 → 完成），完成后播放、下载 MP4；预览版一键"导出高清无水印"；
   "改参数再做一个"回到第 2 步并带上原参数（新视频是一条新记录，旧的保留在"我的视频"里）。Manim 源码折叠在下方。

转化点都在流程里，不是弹窗：顶部计划条（免费预览 n/3 · 积分）、按钮写明这次的代价（免费预览还剩几次 / 高清扣多少积分）、
预览成片下方的"去掉水印"卡片（按 `src/config/pricing.ts` 算出每个视频的价格）、免费预览用完后按钮变成"升级后生成"并带回跳地址。
未登录可以完整地选模板、调参数、看草图，只在点生成时登录（回跳后参数保留）。
