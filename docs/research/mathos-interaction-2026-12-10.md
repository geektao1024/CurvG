# Mathos AI 交互结构拆解（2026-12-10，部分）

来源：https://www.mathos.ai ，无痕窗口、未登录访客，桌面 1440 宽 + 手机 390 宽。
范围说明：做到一半时协调方把交互对标改成 math-gpt.org（见 `mathgpt-interaction-2026-12-10.md`）。Mathos 只做完了 **注册墙（第 3 项里墙的部分）** 和 **定价页（第 5 项）**，其余几项只记下顺路看到的内容，没看完的标“没看到”。

截图目录：`docs/design-references/mathos.ai/`

| 文件                                   | 内容                                        |
| -------------------------------------- | ------------------------------------------- |
| `1210-01-home-desktop.jpg`             | 营销首页首屏                                |
| `1210-03-home-lesson-tabs-desktop.jpg` | 首页“One prompt becomes a lesson”分步演示区 |
| `1210-04-app-ask-desktop.jpg`          | 应用页 `/app/ask`（侧栏 + 输入框）          |
| `1210-08-signup-wall-desktop.jpg`      | 访客第一次提交题目后的注册墙                |
| `1210-06-pricing-weekly-desktop.jpg`   | 定价页默认状态（Weekly）                    |
| `1210-07-pricing-yearly-desktop.jpg`   | 定价页切到 Yearly                           |
| `1210-09-pricing-mobile.jpg`           | 定价页手机版                                |

---

## 1. 全局框架（顺路看到）

营销站和应用是两套框架：

- **营销站**（`/`、`/pricing`、`/feature/*`）：顶栏只有 Logo、居中 4 个链接（Home / Tutor / Video / Adaptive）、右侧 `Log in` 和蓝色 `Get started →`（指向 `/app/ask`）。没有侧栏。手机版收成汉堡菜单。页脚 4 列：TOOLS / PRODUCT / COMPANY / RESOURCES，外加 6 个社媒图标。Pricing 只在页脚 PRODUCT 列里，顶栏没有。（01、06）
- **应用**（`/app/*`）：左侧固定侧栏，宽 280px，可折叠（右上角 `«`）。从上到下依次是：Logo；4 个一级入口（Math Solver / AI Tutor / PDF Homework Helper / Study Tools ›，带彩色小图标）；分隔线；历史记录（按“Today”分组）；底部 App 推广卡（可关闭）；蓝色 `Log in here!` 按钮；“Supports: iOS / Android / Discord”。主区右上角只有一个橙色 **`3 Days Free Trial`** 按钮，这是应用内唯一的升级入口。（04）
- 语言切换：没看到。暗色模式：没看到（`<html class="light">`）。

## 2. 首页 / 解题入口（顺路看到）

- **营销首页**（01）：首屏是大标题（“Math, adaptive.”，最后一个词轮播），H1 放副标题，下面是一个大输入框，placeholder 用打字机效果轮播示例需求，右下角 `Ask Mathos →`。往下依次是：学校 Logo 跑马灯、YC + Forbes、“One prompt becomes a lesson”演示（Tab：Ask / Solution / Video / Flashcards / Quiz，左边是题目卡和“Have a try”示例，右边是 Study Tools 小卡）、Adaptive Learning、Three Pillars、用户评价、新闻奖项、FAQ（5 条）、结尾 CTA。（03）
- **应用首页 `/app/ask`**（04）：大 Logo，下面是“Download Mathos”小胶囊，然后是输入框（contenteditable，placeholder 为“Type text, or paste / drag an image here. (Type \ or $ to insert formula)”）。输入框底栏左侧 3 个图标：Image / Formula（公式键盘）/ Voice；右侧是模型开关（MUI Switch + Logo，默认开启）和 `Send`。输入框下面有 4 个模式胶囊：**Ask Questions / Create Flashcards / Create Quiz / Video Generation**。再往下是两张示例卡（Solve with image、Generate video）。首屏以下是一整页营销内容（介绍视频、工具卡、数据、评价、FAQ、页脚），等于把营销页接在了应用页底下。
- PDF、白板在侧栏或页脚有单独入口（`/app/pdf-helper`、`/app/whiteboard`），不在输入框模式里。

## 3. 访客解题流程：注册墙（已看）

- 访客在 `/app/ask` 输入 `x^2 - 5x + 6 = 0` 后回车，**URL 不变，也不出答案**，直接弹出注册墙（08）：
  - 标题：**Unlock _Full Access_**（后半句是紫色渐变斜体）
  - 副标题：Your AI-powered math journey awaits
  - 倒计时卡：**OFFER EXPIRES IN 14:50**（翻牌数字，约 15 分钟），右上角斜贴绿色标签 **5X QUOTA 🔥**
  - 3 条好处：Get 5x more AI quota instantly / Save your solving history forever / Sync across all your devices
  - 背书：Backed by Y Combinator ｜ Featured on Forbes
  - 分隔线文字 “CLAIM VIA”，下面两个按钮：**Sign Up**（紫色渐变实心）和 **Log In**（白底描边）
  - 右上角有 `×`，可以关掉。关掉后题目还在输入框里，但**不会解题**。也就是说访客一道题都做不了，墙是“先注册”，不是“先付费”。
- 应用右上角 `3 Days Free Trial` 按钮：访客点了直接跳到 `/auth/sign-in`（邮箱 + 密码，Apple / Google 登录），不弹付费墙。
- 付费墙（plan 卡片、周付/年付默认值）：访客状态下**没看到**，要登录后才会出现。
- 答案页布局、流式输出、图像位置、追问框、下一步按钮、分享：**没看到**（被注册墙挡住了）。

## 4. 计算器页

没看到（按调整后的范围跳过）。页脚有 `/app/calculator`、`/app/graph-calculator` 入口。

## 5. 定价页 `/pricing`（已看）

- 结构从上到下：H1 “Our honest pricing” + 一句说明 + 星级胶囊“TRUSTED BY 5M+ STUDENTS” → 计费切换 → 4 张方案卡 → 一行试用说明 → FAQ（5 条，手风琴，一次只展开一条）→ 结尾 CTA（“Free to start · 3-day trial on paid plans · Cancel anytime”）→ 页脚。（06）
- **计费切换默认是 Weekly**，另一个选项是 **Yearly**，旁边挂紫色标签 **80% OFF**。
- 4 张卡并排（手机上竖着排，Free 在最前面）：

| 方案                        | Weekly（默认）                                                        | Yearly                                       | 按钮                         | 要点                                                                                                   |
| --------------------------- | --------------------------------------------------------------------- | -------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------ |
| Free                        | $0 /week                                                              | $0                                           | Get started free             | MathosPro（Smart AI）限量；6 视频分钟/天；图片输入限量；Flashcard & Quiz；自动画图；相关题和视频；历史 |
| Basic                       | ~~$5.98~~ **$2.99/week**，“Less than a Starbucks you'll forget about” | ~~$2.99~~ SAVE 80% **$0.90/week**，$46.80/yr | Start free trial             | Pro 不限；MathosMax（Best Accuracy）100 次/天；15 视频分钟/天；图片不限；语音限量                      |
| Prime（BEST VALUE，黑底卡） | ~~$9.98~~ **$4.99/week**                                              | ~~$4.99~~ SAVE 80% **$1.90/week**，$98.80/yr | Start free trial（白底按钮） | 包含 Basic 全部；Max 不限；30 视频分钟/天；20× PDF 配额；语音不限                                      |
| Enterprise                  | Custom                                                                | Custom                                       | Contact sales                | 管理后台、SSO、用量报表等                                                                              |

- 卡片下面一行写着试用条款：“3-day free trial on paid plans. Cancel anytime — you won't be charged if you cancel before it ends.”
- 没有功能对比表。周付价格旁边有划线原价；年付时显示折算成每周的价格，下面一行小字写年总价。
- 所有付费按钮都链接到 `/app/ask`（先进应用，到墙那一步再要求注册）。
- FAQ 问题：Is the Free plan really free? / What happens when my 3-day trial ends? / Can I cancel anytime? / What's the difference between Basic and Prime? / Which input methods are supported?
- 手机版（09）：切换器占满宽度，4 张卡竖着叠，顺序和桌面一样（Free → Basic → Prime → Enterprise）。

## 6. 其他应用板块

没看到（跳过）。页脚和侧栏能看到这些入口：AI Tutor `/app/tutor`、PDF Homework Helper `/app/pdf-helper`、AI Whiteboard `/app/whiteboard`、Quiz Me `/app/quiz`、Graph Calculator、Interactive Games `/app/game/*`、Resources `/resources`。

## 7. 视觉系统（顺路看到）

- 营销站：米白底、黑色大号无衬线标题、一个主色（亮蓝 #2F9BF0 左右），Prime 卡用黑底来强调，年付折扣标签用紫色。版面松，大量留白。
- 应用：MUI 组件，浅蓝色侧栏，主区白底。强调色有三个：蓝（选中态和按钮）、橙（Free Trial）、紫（注册墙）。
- 数学渲染：营销页示例用 KaTeX（文字里能看到 KaTeX 的双份 MathML 输出）。
- 暗色模式：没看到。

## 可以照搬的结构（Mathos 部分，只列看到的）

1. 定价默认显示**周价**，年付切换旁边挂“80% OFF”标签，年付时显示“每周折算价 + 一行小字年总价”。
2. 方案卡上同时放划线原价和现价，每张卡配一句“少于一杯咖啡”式的价格锚点。
3. 推荐方案用反色卡（黑底）加“BEST VALUE”角标，其他卡保持白底。
4. 试用条款单独占一行，放在卡片下方：“3 天试用，结束前取消不扣费”。
5. 注册墙在**第一次提交**时弹出，内容是“限时（15 分钟倒计时）+ 额度倍数标签 + 3 条好处 + 背书 Logo + 注册/登录两个按钮”，右上角可以关掉。
6. 应用里只放一个固定的升级按钮（右上角 `3 Days Free Trial`）。访客点它先去登录，不直接展示价格。
7. 应用侧栏分三段：一级工具 → 历史记录（按日期分组）→ 底部登录按钮和 App 下载。
8. 应用首页输入框下面放“模式胶囊”（解题 / 闪卡 / 测验 / 视频），让同一个输入框承担不同任务。
