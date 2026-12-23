import { createFileRoute } from '@tanstack/react-router';

import { m } from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { curveCategoryLabel } from '@/blocks/curve-categories';
import { SitePage } from '@/blocks/site-page';
import { CurveIndex } from '@/components/curve-index';
import { CurveDrawingLoop } from '@/components/curve-preview';
import { PageHero } from '@/components/page-hero';
import {
  CURVE_CATEGORY_ORDER,
  CURVES,
  getCurve,
  getCurvesByCategory,
} from '@/content/curves';

const CATEGORY_DESCRIPTION = {
  parametric: () => m['curves.category_desc.parametric'](),
  polar: () => m['curves.category_desc.polar'](),
  roulette: () => m['curves.category_desc.roulette'](),
  spiral: () => m['curves.category_desc.spiral'](),
  conic: () => m['curves.category_desc.conic'](),
  cartesian: () => m['curves.category_desc.cartesian'](),
  fractal: () => m['curves.category_desc.fractal'](),
} as const;

/** The curve drawing itself beside the hero: a spirograph pattern. */
const HERO_CURVE = 'hypotrochoid';

function CurvesIndexPage() {
  const { locale } = Route.useLoaderData();
  const lang = locale === 'zh' ? 'zh' : 'en';
  const hero = getCurve(HERO_CURVE);
  const groups = CURVE_CATEGORY_ORDER.map((category) => ({
    id: category,
    title: curveCategoryLabel(category),
    description: CATEGORY_DESCRIPTION[category](),
    curves: getCurvesByCategory(category),
  })).filter((group) => group.curves.length > 0);

  return (
    <SitePage>
      <PageHero
        crumbs={[
          { href: '/', label: m['common.nav.home']() },
          { href: '/curves', label: m['curves.breadcrumb']() },
        ]}
        crumbLabel={m['common.nav.breadcrumb']()}
        eyebrow={m['curves.index.eyebrow']()}
        title={m['curves.index.h1']()}
        lead={m['curves.index.intro']({ count: CURVES.length })}
        aside={
          hero ? (
            <div className="aspect-[4/3] w-full">
              <CurveDrawingLoop curve={hero} />
            </div>
          ) : undefined
        }
      />
      <CurveIndex
        groups={groups}
        locale={lang}
        labels={{
          search: m['curves.index.search'](),
          clear: m['curves.index.clear'](),
          results: (count) => m['curves.index.results']({ count }),
          empty: m['curves.index.empty'](),
          jump: m['curves.index.jump'](),
          previewAria: (name) => m['curves.detail.preview_aria']({ name }),
        }}
      />
    </SitePage>
  );
}

export const Route = createFileRoute('/(app)/curves/')({
  // The content is loaded here, not imported at the top: what a route file
  // imports for its loader or head ships with every page of the site.
  loader: async () => {
    const locale = getLocale();
    const { curvesIndexHead } = await import('./-curves-index-head');
    return { locale, head: curvesIndexHead(locale) };
  },
  head: ({ loaderData }) => loaderData?.head ?? {},
  component: CurvesIndexPage,
});
