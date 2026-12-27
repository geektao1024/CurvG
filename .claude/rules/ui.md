---
paths:
  - 'src/routes/**/*.tsx'
  - 'src/routes/**/-*.ts'
  - 'src/router.tsx'
  - 'src/blocks/**'
  - 'src/components/**'
  - 'src/hooks/**'
  - 'src/styles/**'
  - 'src/content/pages/**'
  - 'messages/**'
---

# 页面和界面

## 文案和语言

- 文案在 `messages/en.json` 和 `messages/zh.json`，平铺的点号键，新键两个文件都要加；用 `@/paraglide/messages.js` 的 `m['ns.key']()` 读。`tDynamic(key)`（`@/core/i18n/dynamic`）只用于运行时才拼出来的键，它会让整包文案无法裁剪。
- 文案里的 `{名字}` 是参数，所以 LaTeX 不能带花括号：写 `\frac43`、`\frac13 x^3`，复杂公式放代码里。
- 练习卷、计算器、单位圆只有英文，`/zh/...` 返回 404，站点地图只列英文（`docs/SOLVER_SITE_ARCHITECTURE.md` §2）。
- 路由文件和站内链接不带语言前缀，由 `src/router.tsx` 加。链接用 `@/core/i18n/navigation` 的 `Link`、`useRouter`、`usePathname`；切换语言用 `setLocale()`。
- 应用名用 `envConfigs.app_name`，不写死。

## 路由

- 布局是带 `<Outlet />` 的 `route.tsx`；不是路由的文件以 `-` 开头。
- 标题和描述写在路由的 `head`，要翻译的在 `loader` 里用 `getLocale()` 取好。
- **内容不要进公共包**：路由文件顶部为 `loader` / `head` 静态引用的东西，每个页面都要下载。内容多的 `head` 放在 `-*-head.ts`，在 `loader` 里 `await import(...)`，`head` 只返回 `loaderData.head`。导航和页脚读 `src/content/nav.generated.ts`，不引用内容模块。
- 服务端的活放在 `loader`、`createServerFn` 或 API 路由；组件不引用 `@/modules/*`、`@/core/db`（例外：后台的 `settings-test-dialog.tsx` 引用纯数据文件 `settings-test-specs.ts`）。
- 账户和后台新增页面，要在 `src/routes/settings/route.tsx` 或 `src/routes/admin/route.tsx` 的 `navItems` 加一项。静态页是 `src/content/pages/<slug>.{en,zh}.mdx` 加一个用 `staticPageRouteOptions` 的路由。

## 页面框架（`docs/NAVIGATION.md` §3）

- 公开页都放进 `SitePage`（`@/blocks/site-page`），只有实验工作台、奇观舞台和 `/solve` 例外。路由里不要再写一遍页头页脚。
- 解题、视频、练习卷、计算器、单位圆、实验、曲线、奇观在 `src/routes/(app)/` 里，共用 `@/blocks/app-shell` 的左侧栏；登录墙和付费弹窗也由它统一管。在这个框架里 `SitePage` 会自动去掉页头。
- 宽工作台在路由上写 `staticData: { appRail: true }`，运行时才知道的用 `useSidebarRail`，侧栏会收成图标栏。
- 导航链接只来自 `src/blocks/site-nav.ts` 的 `siteNavLinks()`。总览页用 `PageHero`，内页用 `PageBreadcrumbs` 加 `breadcrumbJsonLd`。404 和出错页用 `StatusPage`，FAQ 用 `FaqList`。

## block 和 component

- 读翻译的是 block（`src/blocks/`）；内容全从 props 进来的是 component（`src/components/`）。页面只拼 block。
- `site-*` 是公开站的外壳，`app-*` 是登录后和应用框架的外壳，不要合并。
- shadcn/ui 是 Base Nova，没有 `asChild`：在 `Link` 上写 `className={cn(buttonVariants())}`。
- 颜色用 `src/styles/globals.css` 里的变量。

## 取数和表单

- 用 TanStack Query 加 `@/lib/api-client`（`apiGet`、`apiPost`、`apiPostEventStream`、`pageQuery`），不直接写 `fetch`。它会拆开 `{ code, message, data }`，`code !== 0` 时抛 `ApiError`。
- 分页列表用 `placeholderData: keepPreviousData` 配 `@/components/data-table`；写操作成功后让对应的 query key 失效。
- 公共取数在 `src/hooks/`：`usePublicConfig()`、`useUserPermissions()`。
- 表单用 TanStack Form + zod，输入框用 `@/components/form-field` 的 `TextField`，写法参考 `src/routes/(auth)/sign-in.tsx`。
