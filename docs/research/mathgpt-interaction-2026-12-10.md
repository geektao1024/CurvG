# math-gpt.org 交互结构拆解（2026-12-10）

来源：https://math-gpt.org ，从负责人指定的 `/tools/practicetest`（中文版 `/zh/tools/practicetest`）开始看。只记布局和流程，营销文案只在墙和定价这类必须逐字记的地方照抄。

做法和限制：

- 用 T3 预览浏览器的无痕配置，未登录访客。桌面视口 1440×900（截图输出 1280×800），手机视口 390×844。手机只改了 CSS 宽度，UA 还是桌面的，真机可能多出 App 下载提示之类的东西。
- 没注册、没输邮箱密码、没付款。提交过的题：练习测试主题 `quadratic equations`、`x^2 - 5x + 6 = 0`、`derivative of x^3 sin x`、AP Calculus AB 第 1 单元（含单元练习卷），最后在手机上提交 `Find the vertex of y = x^2 - 4x + 1`。
- 无痕配置是和另一个代理共用的，开始时里面已经有一段访客对话（“Solve 2x + 3 = 11”，还生成过一个视频）。开始前清掉了 math-gpt.org 的 localStorage、sessionStorage、cookie 和 mixpanel 的 IndexedDB。服务端如果按 IP 或设备计数，那段对话可能已经用掉了部分免费额度，所以下文说的“第几次撞墙”是清空本地状态之后的计数，不一定等于新访客的真实额度。
- math-gpt.org 挡 curl（Cloudflare），站点地图也是在浏览器里读的。

截图目录：`docs/design-references/math-gpt.org/`

| 文件                                                | 内容                                                            |
| --------------------------------------------------- | --------------------------------------------------------------- |
| `1210-01-practicetest-desktop.jpg`                  | 练习测试页空状态（访客）                                        |
| `1210-02-tool-selector-menu.jpg`                    | 输入框 `+` 工具菜单                                             |
| `1210-03-practicetest-settings-modal.jpg`           | 提交主题后的“Customize Your Practice Test”设置窗                |
| `1210-04-practicetest-generated-split.jpg`          | 生成后：左边对话，右边试卷面板                                  |
| `1210-05-home-desktop.jpg`                          | 首页首屏                                                        |
| `1210-06-answer-steps-desktop.jpg`                  | 解题答案：分步部分                                              |
| `1210-07-answer-final-actions-desktop.jpg`          | 解题答案：Final Answer、3 个下一步胶囊、复制/分享/重试          |
| `1210-08-signin-wall-video-desktop.jpg`             | 点“Create MathGPT Video”弹出的登录墙                            |
| `1210-09-paywall-upgrade-modal-desktop.jpg`         | 右上角 Upgrade 弹出的付费窗                                     |
| `1210-10-calculator-partial-derivative-desktop.jpg` | 计算器页 `/calculators/partial-derivative-calculator`           |
| `1210-11-video-gallery-desktop.jpg`                 | 视频库 `/tools/video`                                           |
| `1210-12-ap-calculus-ab-desktop.jpg`                | AP 微积分 AB 科目页                                             |
| `1210-13-ap-unit-practice-exam-desktop.jpg`         | AP 第 1 单元：对话 + 右侧单元面板里的练习卷                     |
| `1210-14-practicetest-mobile.jpg`                   | 练习测试页手机版                                                |
| `1210-15-sidebar-drawer-mobile.jpg`                 | 手机侧栏抽屉                                                    |
| `1210-16-home-mobile.jpg`                           | 首页手机版                                                      |
| `1210-17-solve-limit-wall-mobile.jpg`               | 免费次数用完：模糊答案 + 登录弹窗（手机）                       |
| `1210-18-blurred-answer-unlock-mobile.jpg`          | 关掉弹窗后：模糊答案上的“Sign In To Unlock More Free Questions” |

---

## 1. 全局框架

### 1.1 两套框架

| 框架     | 用在哪                                              | 样子                                                                                 |
| -------- | --------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 应用框架 | 首页 `/`、`/tools/*`、`/ap-exams/*`、`/chat/<uuid>` | 左侧栏 + 主区。主区**没有顶栏**，只在右上角放两个蓝色胶囊按钮 `Upgrade` 和 `Sign In` |
| 独立页   | `/calculators/*`                                    | 没有侧栏，没有输入框，是纯 SEO 落地页（第 4 节）                                     |

博客 `/blog` 没打开，不知道用哪套。

### 1.2 桌面侧栏（宽 240px，可收起）

从上到下（01、05）：

1. Logo（链到 `/`）+ 右侧 `Toggle sidebar` 按钮。
2. `+ New Chat`（灰底整行按钮）。
3. 5 个工具入口，每个是“彩色方形小图标 + 名称 + 右侧 `›`”，点了直接跳页面（`›` 只是装饰，没有展开）：
   - Lecture Summarizer → `/tools/recordings`（红色声波图标）
   - AI Grader → `/tools/grading`（绿色）
   - Video Gallery → `/tools/video`（蓝色）
   - Practice Tests → `/tools/practicetest`（紫色）
   - AP Exam Hub → `/ap-exams`（橙色）
4. 分隔线，`Recent Chats`：访客的历史存在本机 localStorage（`conversationHistory`），标题由第一句话自动生成（例如“Solving Quadratic Equation x^2 - 5x + 6 = 0”），每行悬停出现“…”操作菜单。
5. 底部促销卡（浅蓝底，像素风吉祥物，右上角 `×` 可关）：`LIMITED TIME` / **Get 50% off MathGPT Unlimited** / Keep acing all year round with our annual plan. / 黑色按钮 `Upgrade to Unlimited`。
6. 最底一行图标：Discord、TikTok、LinkedIn、Careers ｜ 暗色模式开关、语言切换。

打开右侧面板（练习卷、AP 单元）时，侧栏自动收成 56px 的图标栏，给面板腾位置（04、13）。

### 1.3 手机（390）

- 侧栏收到屏幕外。顶栏高 50px：左边 `Open Sidebar`（↦ 图标）；右边 `New Chat`（铅笔图标，页面上已经有内容或在工具页时才出现）和蓝色 `Sign In` 胶囊（14、16）。
- **手机顶栏没有 `Upgrade`**。手机上唯一的升级入口是抽屉里的促销卡。
- 抽屉宽 240px，从左边滑出，内容和桌面侧栏完全一样。**不加暗色遮罩**，右边主区还看得见。抽屉顶部的 ⇤ 按钮负责关闭（15）。

### 1.4 语言和主题

- 26 种语言，菜单是“国旗 + 本地语言名”的长列表：English、Bahasa Indonesia、Bahasa Melayu、Čeština、Dansk、Deutsch、Español、Français、Italiano、Nederlands、Norsk、Polski、Português (Brasil)、Română、Svenska、Tiếng Việt、Türkçe、Русский、Українська、اردو、العربية、فارسی、हिन्दी、한국어、日本語、简体中文。
- 网址用语言前缀（`/zh/...`），服务端整页翻译，包括 title 和 meta。页面带 26 条 hreflang。
- 中文版练习测试页：title “AI 练习测试生成器 - MathGPT”，H1 “创建练习测试”。侧栏是 新对话 / 课程总结 / 视频库 / 练习测试 / AP 考试中心，**AI Grader 在中文侧栏里没出现**。
- 暗色模式：侧栏底部有开关，暗色下的样子没截图。

## 2. 首页 / 解题入口

### 2.1 起点页：练习测试 `/tools/practicetest`（01、14）

- title “AI Practice Test Creator - MathGPT”，meta description 以 “Create AI powered practice tests for any STEM topic...” 开头。
- 从上到下：
  1. H1 **Create a Practice Test**，副标题 “Generate practice tests for any STEM topic with MathGPT”。
  2. 输入框卡片（圆角大卡，浅阴影）。placeholder 是 “Create a practice test about”。底栏左侧依次是 `+`（Tool Selector）、计算器开关、`(x)` 公式键盘、一个**预先选好的工具胶囊** `Practice Test ×`；右侧是麦克风和圆形发送按钮（没输入时是淡蓝色、不能点）。拖文件进来会提示 “Drag & drop or upload here”。
  3. 分隔线。
  4. **Example Practice Test: Pythagorean Theorem**：一份可以直接做的例卷，包括 “Let's start!”、7 段进度条（每段可点）、“You have earned 0 out of 0 points attempted”、计算器图标按钮、`‹ Question 1 ›` 翻题、题干、单选项（KaTeX 公式）、`Check`（选了才能点）、`Show Steps`。
  5. 到例卷就结束了，下面没有说明文字，也没有 FAQ。
- `+` 工具菜单（02）：Upload photos & files / Create Video / Create Graph / Create Diagram › / Create Practice Test / Create Study Guide。每个工具都走同一个输入框，选中后以胶囊形式挂在输入框里。
- 手机版（14）：顺序不变，输入框还在 H1 下面（不像首页那样沉到底部）；工具胶囊被截成 “Practice Te…”。

### 2.2 首页 `/`（05、16）

- 首屏居中：Logo → H1 **MathGPT - Your Personal Math Solver** → H2 “Get instant homework help from your on-demand AI Math solver” → 学科分段切换 `MathGPT / PhysicsGPT / AccountingGPT / ChemGPT`（默认 MathGPT，其他几个没点）→ 输入框（placeholder “Type your question here...”，工具栏和练习测试页一样，只是没有预选胶囊）→ “Download the MathGPT mobile app” 小胶囊。
- 手机版（16）：Logo、标题和学科切换在屏幕中间，**输入框沉到首屏底部**，像聊天应用。App 下载胶囊在手机布局里没出现。
- 首屏以下是同一个滚动容器里的长 SEO 文：
  1. “MathGPT Math Solver and AI Calculator”（3 段文字，提到 2M+ 学生、150+ 国家）
  2. “Advanced AI Powered Math Tools”：4 张卡（Step-by-step Solutions / AI Video Explanations / Custom Interactive Quizzes / MathGPT Graphing Software）。Graphing 那张卡的正文是从 Step-by-step 卡原样复制过来的
  3. “Your Own Personalized Tutor”
  4. “MathGPT AI Math Solver - Built by Students, for Students”（两个 Cornell 工程学生创办）
  5. FAQ：4 条，标题加正文平铺，不是手风琴
  6. 页脚一行链接：Careers | Blog | Privacy Policy | Terms of Service | Fulfillment Policy | All Calculators | Your Privacy Choices | Contact（mailto），下面是 “MathGPT can make mistakes. Please double check important steps and calculations.” 和版权行
- 首页没有学校 Logo、用户评价、价格区块。

## 3. 访客流程：解题、练习测试，以及墙出现在哪

### 3.1 普通解题（06、07）

在首页提交 `x^2 - 5x + 6 = 0`：

- URL 还是 `/`，不生成单独的对话网址（AP 单元例外，走 `/chat/<uuid>`）。
- 单栏对话，居中，宽约 816px。题目是右对齐的灰色气泡，下面有“复制”“编辑”两个小图标。答案在左边，带头像，流式输出。
- 答案结构：一句开场 → **Step 1 / Step 2 / Step 3**（H3，步骤之间有横线）→ **Final Answer**（独立一行的展示公式）。
- 答案下面：3 个下一步胶囊 `Create Practice Question` / `Create Practice Test` / `Create MathGPT Video`，再下面是 `Copy response`、`Share response`、`Retry` 三个图标。
- **不自动出图**，没有“已验算”之类的标记，步骤上也没有“为什么”入口。
- 输入框固定在底部，下面一行小字 “MathGPT can make mistakes. Check important info.”
- 对话标题自动生成，进 Recent Chats。
- 第 2、3 道题（含 `derivative of x^3 sin x`）都正常出答案，没撞墙。

### 3.2 练习测试流程（03、04）

在 `/tools/practicetest` 提交 `quadratic equations`：

1. 对话里出现用户气泡，下面一张卡：“Your practice test is waiting / Choose its settings to create it”。
2. 同时弹出设置窗 **Customize Your Practice Test**（03），默认值都已经选好：
   - Number of Questions：5 / **10** / 20 / Custom
   - Difficulty：Easy / Medium / Hard / **Mixed**（旁边有 `?` 说明）
   - Question Format：Multiple Choice / Free Response / **Mixed**
   - Timer：**Off** / 30 / 60 / Custom
   - ☑ Allow a calculator（默认勾选）
   - 按钮：`Cancel`、黑色 `Create Practice Test`
3. 点 Create 后，URL 变成 `?openArtifactId=tool_...`。左边对话显示 “Creating Practice Test ›” 和一张成果卡（“Practice Test on Quadratic Equations · Practice Test · 5 Questions”，生成完变成 7 题，和默认的 10 题对不上）。右边打开试卷面板，带全屏和关闭按钮，侧栏同时收成图标栏（04）。
4. 对话接着输出一段讲解（What is a Quadratic Equation? / Key Methods / Discriminant），末尾又是那 3 个下一步胶囊。
5. 整个流程**没有撞墙**。

### 3.3 登录墙 A：点“Create MathGPT Video”（08）

访客点答案下面的 `Create MathGPT Video`，马上弹出：

- 顶部白色胶囊横幅（Logo + 文字）：**Get More Free Solutions by Signing In!**
- 下面是 Clerk 登录卡：**Sign in to MathGPT** / “Welcome back! Please sign in to continue” / 三个按钮 `Google`、`Discord`、`Apple` / “Don't have an account? **Sign up**”（链到 `accounts.math-gpt.org/sign-up`）/ “Secured by clerk”。
- **没有邮箱输入框**，只能用第三方账号登录。
- 没有 `×`。点灰色遮罩可以关，按 Escape 没反应。
- 注意：共用配置里另一个代理之前的访客对话生成过视频，所以视频也可能是“每台设备免费一次，之后要登录”，不一定从第一次就要登录。

### 3.4 登录墙 B：免费次数用完（17、18）

清空本地状态后，做完上面的练习测试、2 道解题和 AP 单元，在手机上提交第 4 道题 `Find the vertex of y = x^2 - 4x + 1`：

- 接口 `/api/v3/chat/completions` 返回 401，没有真的解题。
- 答案位置放了一段**模糊处理的假答案**。文字其实是一段固定的统计题答案（开头是 “MathGPT Unlimited Messsage a. The population mean…”），和用户的题毫无关系。上面压着一个蓝色胶囊按钮 **`→] Sign In To Unlock More Free Questions`**。
- 同时自动弹出和 3.3 一样的登录窗（横幅 “Get More Free Solutions by Signing In!” + Clerk 三个按钮）（17）。
- 点遮罩关掉弹窗后，模糊答案和按钮还留着。题目照样进了 Recent Chats，输入框还能打字（18）。
- 这道墙要的是**登录**（免费），不是付费。登录后还能免费做几道、什么时候出付费墙：没看到。
- 免费次数：本次清空后大约 3 次对话请求，但这个数受 3.3 末尾说的共用配置影响，不能当作准确额度。

### 3.5 付费墙（09）

- 入口：桌面右上角 `Upgrade`，侧栏促销卡的 `Upgrade to Unlimited`（后一个没单独点开核对）。手机上只有促销卡这一个入口。
- 弹窗内容：
  - 标题 **Get MathGPT Unlimited**，下面一行 “Trusted by 15M+ Students · Cancel anytime”（首页 SEO 文写的是 2M+，两处数字不一致）。
  - 三张卡并排，**没有周期切换开关**：

    | 位置             | 方案    | 价格                         | 标签                    | 按钮            |
    | ---------------- | ------- | ---------------------------- | ----------------------- | --------------- |
    | 左               | MONTHLY | $14.99 / month               | —                       | `Upgrade`（灰） |
    | 中（高亮，默认） | WEEKLY  | $7.99 / week                 | 顶部丝带 “Holiday Sale” | `Upgrade`（蓝） |
    | 右               | YEARLY  | $89.99（划线 $179.99）/ year | “50% Off”               | `Upgrade`（灰） |

  - 卡片下方是一列权益 “Everything in Unlimited”：Chats and explanations、Personalized practice exams、AI video explanations、Custom study guides、Flashcard sets、Interactive graphs。
  - 右上角 `×` 可关。

- 访客点任意一张卡的 `Upgrade`：弹出 Clerk 登录窗，标题换成 **Sign in to continue upgrading**。也就是说先登录、再付款，访客看不到结账页。
- 没看到：免费试用字样（弹窗里只有 “Cancel anytime”）、家长购买流程、手机版付费弹窗（手机上没打开）。

## 4. 计算器页（10）

- 站点地图共 1047 个网址：英文 72 个，其余是 25 种语言 × 38 个计算器页。英文网址包括 `/`、`/calculators` 和 37 个计算器、`/ap-exams` 和 15 个科目、`/blog` 和约 17 篇文章。工具页 `/tools/*` 不在站点地图里。
- 37 个计算器里混着一些蹭品牌词的页面：delta-math、webassign-answers、hawkes-learning，另外还有 circuits、chemistry。
- 以 `/calculators/partial-derivative-calculator` 为例：
  - **没有应用框架**：没有侧栏，没有输入框，这一页上什么都算不了。
  - 首屏左右两张卡。左卡：Logo、H1、一段 H2 说明、按钮 **Solve with MathGPT - AI Math Solver →**（链到 `/`）。右卡：“Why use MathGPT?”（3 条打勾）和 “How to use this calculator:”（5 步）。
  - 往下是 “Other Helpful Calculators”：3 列网格，列出全部约 37 个计算器，每张卡一个 `Try X` 按钮。
  - 没有 FAQ，没有 JSON-LD，没有例题。
- `/calculators` 总目录页：没打开（页脚 “All Calculators” 指向它）。

## 5. 定价

- **没有定价页**：`/pricing` 返回 404，`/parents` 也是 404。价格只在付费弹窗里出现（第 3.5 节）。
- 周期：月、周、年三张卡同时摆出来，中间的周付高亮，默认就是它。年付挂“50% Off”，和侧栏促销卡的“年付 5 折”对上。
- 价格：$14.99/月，$7.99/周，$89.99/年（划线 $179.99）。
- 试用：没看到。家长流程：没看到。

## 6. 其他板块

- **视频库 `/tools/video`**（11）：应用框架。H1 “Create An Explainer Video”，输入框 placeholder “Create a video about”，预选 `Create Video` 胶囊。下面是 “Explore MathGPT Videos”，3 列网格，放的是其他用户刚生成的公开视频（缩略图标着 “4 minutes ago” 之类），等于拿用户产出当例子和内容。
- **AP 考试中心 `/ap-exams`**：H1 “MathGPT AP Exam Hub”，副标题 “Find notes, practice exams, and videos to help you get 5's!”。按学科分组：Math（Precalculus、Calculus AB、Calculus BC、Statistics）、Computer Science、Science、Economics。
- **科目页 `/ap-exams/calculus-ab`**（12）：两栏。左栏 “Units”：8 个单元按钮。右栏两张卡：“Full Mock Exam”（计时、计分，`Start now`）和 “Printable Study Sheet”（`Open Study Sheet`）。
- **点一个单元**（13）：跳到 `/chat/<uuid>?openArtifactId=ap-unit-tool-msg`。对话里一张 “AP Unit” 卡，右侧面板顶部是 `Back to subject`，下面 4 个资源：Unit Summary / Practice Exam / Flashcards / Video Lessons，底部写着 “Material Inspired by Official College Board…” 和一个反馈邮箱。点 Practice Exam，访客直接拿到一套 20 题的卷子，没撞墙。
- Lecture Summarizer（`/tools/recordings`）、AI Grader（`/tools/grading`）：没打开，没看到。
- 学科切换（PhysicsGPT 等）、博客：没看到。

## 7. 视觉系统

- 白底，平面，浅灰细边框，几乎不用阴影（输入框卡片有一层很淡的阴影）。
- 只有一个强调色：蓝（约 #3490dc），用在 `Sign In` / `Upgrade` 胶囊、选中的学科分段、周付卡、解锁按钮。主操作按钮反而是**黑色**：`Create Practice Test`、`Upgrade to Unlimited`。
- 字体是 Inter 一类的无衬线体，没有衬线标题。数学用 KaTeX 渲染。
- 圆角：输入框和卡片约 16px，按钮和胶囊全圆角。
- 版面密、像聊天应用：首页首屏只有标题和输入框，其余都在首屏以下。
- 工具图标是彩色方形小图标，每个工具一个颜色，是全站唯一成规模的彩色元素。促销卡用浅蓝底加像素风吉祥物。
- 弹窗不是 `role=dialog`：全屏灰色遮罩加居中卡片，点遮罩关闭，Escape 无效。

---

## 可以照搬的结构（按对 CurvG 的价值排序）

1. **应用框架**：左侧栏（新对话 → 工具入口 → 最近对话 → 可关的升级卡 → 底部主题和语言）加主区，主区不要顶栏，只在右上角放“升级 / 登录”。手机上侧栏收进抽屉，顶栏只剩打开侧栏、新对话、登录三个按钮。访客的历史先存在本机，标题从第一句话自动生成。（1、15）
2. **一个输入框服务所有工具**：每个工具页就是“工具名 H1 + 同一个输入框 + 预选好的工具胶囊”，`+` 菜单里随时换工具（上传、画图、练习测试、视频）。CurvG 的解题、画图、练习测试、做视频都可以这样共用一个输入框。（01、02）
3. **空状态放一份能直接操作的成品**：练习测试页不提交就能做一份例卷（进度条、Check、Show Steps）。CurvG 可以放一道做好的函数题答案和一张能拖动的图。（01）
4. **先提交、后设置**：提交主题之后才弹设置窗（题数 / 难度 / 题型 / 计时 / 计算器），默认值都选好，一键 Create，把首屏输入框的门槛降到最低。（03）
5. **生成物 = 对话里的卡片 + 右侧面板**：网址带 `?openArtifactId=`，面板能全屏、能关，侧栏自动收成图标栏。CurvG 的图、练习卷、视频都适合放进这个面板，网址可以分享。（04、13）
6. **答案的固定骨架**：一句开场 → Step 1/2/3（标题 + 分隔线）→ Final Answer 展示公式 → 3 个下一步胶囊 → 复制 / 分享 / 重试 → 底部一行“可能出错”免责声明。CurvG 在这个骨架上加图和验算标记。（06、07）
7. **访客先免费用，用完了才要求登录**：不注册也能解几道题。额度用完时，答案位置放“模糊占位 + 解锁按钮”，同时弹登录窗；关掉弹窗后解锁按钮还在，用户随时能点回来。墙要的是登录，不是付钱。（17、18）
8. **贵的功能单独设门槛**：视频一点就弹登录窗，横幅写“登录拿更多免费次数”，解题本身还能继续免费用。CurvG 的视频是付费单位，可以照这个位置放墙。（08）
9. **付费弹窗不依赖定价页**：三张卡并排、周付放中间高亮、年付挂划线价和折扣标签，下面一列权益；访客点升级先登录（“Sign in to continue upgrading”），登录后接着付款。CurvG 的价格按 Mathos 定，但弹窗的位置和登录接付款的顺序可以照搬。（09）
10. **登录窗尽量短**：只有第三方登录按钮，加一行“没有账号？注册”。CurvG 可以把 Google 登录放第一位，邮箱登录收到次要位置。（08）
11. **考试中心的层级**：科目页（单元按钮 + 整套模考 + 可打印复习单）→ 点单元进对话，右侧面板放单元总结 / 练习卷 / 闪卡 / 视频。正好对上 CurvG 的 `/practice-tests/<考试>`。（12、13）
12. **侧栏促销卡和付费弹窗口径一致**：卡上写“年付 5 折”，弹窗里年付就挂“50% Off”，可以关掉。（15、09）
13. **计算器页只照搬骨架**：H1 + 说明 + “用 AI 解”按钮 → 为什么用 / 怎么用 → 全部计算器网格互链。它缺的（页面上不能算、没有例题、没有 FAQ、没有结构化数据）CurvG 要补上。（10）
14. **工具页首屏以下接 SEO 长文和 FAQ**：放在同一个滚动容器里，首屏仍然只有工具。math-gpt 只在首页这么做，练习测试页下面什么都没有；CurvG 每个工具页都应该接。（05、16）

### 不照搬的

- 用和题目无关的假答案做模糊占位：被用户看穿就伤信任。CurvG 要么用题目本身加骨架屏，要么老实写“登录后继续”。
- 没有定价页：价格只在弹窗里，搜索和 ChatGPT 都读不到，CurvG 保留 `/pricing`。
- 同一个站里写着两个学生数（首页 2M+、弹窗 15M+），首页卡片的文案还是复制粘贴的。
- 解题不出图、不验算：这正是 CurvG 要比它做得好的地方。
