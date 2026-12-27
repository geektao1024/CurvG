---
paths:
  - 'src/content/**'
  - 'src/lib/board/**'
  - 'src/lib/wonders/**'
  - 'src/lib/lab-video/**'
  - 'src/lib/video-templates/**'
  - 'src/lib/llms.ts'
  - 'src/modules/animations/**'
  - 'src/blocks/{faq,site-nav,curve-categories,video-studio}.ts*'
  - 'src/components/{lab,curve,wonder}-*.tsx'
  - 'src/components/*-wonder.tsx'
  - 'src/components/video-studio/**'
  - 'src/routes/**/{labs,wonders,curves}/**'
  - 'renderer/**'
  - 'scripts/{lab,wonder,curve,brand}-*'
  - 'public/og/**'
---

# 内容栏目、视频模板和生成的素材

## 改哪类先读哪份

| 改什么 | 文档 | 要点 |
| --- | --- | --- |
| 实验 `/labs` | `docs/LABS_PLAN.md`，§5 是新增章节检查表 | 学科 → 实验集 → 章节；旧地址 301；每章有自己的标题、H1、结构化数据和分享图；讲解里的数字由测试钉住 |
| 奇观 `/wonders` | `docs/WONDERS_PLAN.md` | 固定深色，和实验分开。故事是时间的纯函数，所以能逐帧出片；文案里的数字由 `tests/wonders.test.ts` 钉住 |
| 曲线 `/curves` | `docs/CURVE_ENCYCLOPEDIA.md`，§8 是“看、玩、导出” | 一级栏目；关键值由 `tests/curves-seo.test.ts` 重算 |
| 视频模板和渲染 | `docs/VIDEO_TEMPLATES.md`，§4、§5 是加模板的要求和步骤 | 模型只选模板、填参数，画面上的数都在 TypeScript 里算好；免费预览是 720p 带水印，高清扣积分 |
| 首页和实验页 FAQ、`llms.txt` | `docs/GPT_TRAFFIC_CHECKLIST.md` | 首页和每个实验章节的 FAQ 不少于 10 条；同一件事各页说法一致 |

题目该不该做、放实验还是奇观，看 `docs/POSITIONING.md` §2、§3：数学优先，物理只收数学是主角的，其他学科不做。

## 生成的素材

位图和图标都由脚本从站内画面生成，不手工做：

| 命令 | 什么时候跑 |
| --- | --- |
| `pnpm nav:data` | 改了栏目、分类、实验或奇观的标题和地址（`tests/nav-data.test.ts` 会查） |
| `pnpm og:labs`、`pnpm og:wonders` | 改了画板、加了章节或奇观；要先开着 `pnpm dev` |
| `pnpm og:curves [slug …]` | 加了曲线或改了默认形状 |
| `pnpm og:brand` | 改了品牌 SVG，或加了、改名了文章 |
| `pnpm icons` | 改了 `public/favicon.svg` |
