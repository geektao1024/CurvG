import { createFileRoute, notFound, redirect } from '@tanstack/react-router';

import { getLocale } from '@/paraglide/runtime.js';

import { resolveWorkspace, WorkspacePage } from '../-labs-page';

function SuitePage() {
  const { locale, suite } = Route.useLoaderData();
  const target = resolveWorkspace(suite);
  return target ? <WorkspacePage target={target} locale={locale} /> : null;
}

export const Route = createFileRoute('/(app)/labs/$suite/')({
  // A wide workspace: the app frame shows its sidebar as the icon rail.
  staticData: { appRail: true },
  // The content is loaded here, not imported at the top: what a route file
  // imports for its loader or head ships with every page of the site.
  loader: async ({ params }) => {
    const locale = getLocale();
    const { getLab, labPath, suiteForLab } = await import('@/content/labs');
    // Old single-lab URLs (/labs/<chapter>) move to their place in a suite.
    const lab = getLab(params.suite);
    if (lab && suiteForLab(lab.slug)) {
      throw redirect({ to: labPath(lab) as never, statusCode: 301 });
    }
    const page = await import('../-labs-page');
    const target = page.resolveWorkspace(params.suite);
    if (!target) throw notFound();
    return {
      locale,
      suite: params.suite,
      head: page.workspaceHead(target, locale),
    };
  },
  head: ({ loaderData }) => loaderData?.head ?? {},
  component: SuitePage,
});
