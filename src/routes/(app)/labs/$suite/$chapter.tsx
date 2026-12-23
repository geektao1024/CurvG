import { createFileRoute, notFound, redirect } from '@tanstack/react-router';

import { getLocale } from '@/paraglide/runtime.js';

import { resolveWorkspace, WorkspacePage } from '../-labs-page';

function ChapterPage() {
  const { locale, suite, chapter } = Route.useLoaderData();
  const target = resolveWorkspace(suite, chapter);
  return target ? <WorkspacePage target={target} locale={locale} /> : null;
}

export const Route = createFileRoute('/(app)/labs/$suite/$chapter')({
  // A wide workspace: the app frame shows its sidebar as the icon rail.
  staticData: { appRail: true },
  // The content is loaded here, not imported at the top: what a route file
  // imports for its loader or head ships with every page of the site.
  loader: async ({ params }) => {
    const locale = getLocale();
    const { chapterPath } = await import('@/content/labs');
    const page = await import('../-labs-page');
    const target = page.resolveWorkspace(params.suite, params.chapter);
    if (!target) throw notFound();
    // The opening chapter is served at the suite URL; keep one canonical page.
    const canonical = chapterPath(target.suite, target.lab);
    if (canonical === `/labs/${params.suite}`) {
      throw redirect({ to: canonical as never, statusCode: 301 });
    }
    return {
      locale,
      suite: params.suite,
      chapter: params.chapter,
      head: page.workspaceHead(target, locale),
    };
  },
  head: ({ loaderData }) => loaderData?.head ?? {},
  component: ChapterPage,
});
