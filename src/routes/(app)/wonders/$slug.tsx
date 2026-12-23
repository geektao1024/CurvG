import { createFileRoute, notFound } from '@tanstack/react-router';

import { getLocale } from '@/paraglide/runtime.js';
import { getWonder } from '@/content/wonders';

import { WonderPage } from './-wonder-page';

function WonderRoute() {
  const { locale, slug } = Route.useLoaderData();
  const wonder = getWonder(slug);
  return wonder ? <WonderPage wonder={wonder} locale={locale} /> : null;
}

export const Route = createFileRoute('/(app)/wonders/$slug')({
  // A wide workspace: the app frame shows its sidebar as the icon rail.
  staticData: { appRail: true },
  // The content is loaded here, not imported at the top: what a route file
  // imports for its loader or head ships with every page of the site.
  loader: async ({ params }) => {
    const locale = getLocale();
    const { getWonder: find } = await import('@/content/wonders');
    const wonder = find(params.slug);
    if (!wonder) throw notFound();
    const { wonderHead } = await import('./-wonder-page');
    return { locale, slug: params.slug, head: wonderHead(wonder, locale) };
  },
  head: ({ loaderData }) => loaderData?.head ?? {},
  component: WonderRoute,
});
