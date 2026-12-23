import {
  breadcrumbJsonLd,
  localizedLinks,
  localizedUrl,
  serializeJsonLd,
  socialMeta,
} from '@/lib/seo';
import { m } from '@/paraglide/messages.js';
import { curveOgImage, CURVES } from '@/content/curves';

/** Head tags of /curves. */
export function curvesIndexHead(locale: string) {
  const lang = locale === 'zh' ? 'zh' : 'en';
  const title = m['curves.meta.title']({}, { locale: locale as never });
  const description = m['curves.meta.description'](
    { count: CURVES.length },
    { locale: locale as never }
  );
  const seoLinks = localizedLinks({ path: '/curves', locale });
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    '@id': `${seoLinks.canonical}#curves`,
    name: title,
    numberOfItems: CURVES.length,
    itemListElement: CURVES.map((curve, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: curve.name[lang],
      url: localizedUrl(`/curves/${curve.slug}`, locale),
    })),
  };
  return {
    meta: [
      { title },
      { name: 'description', content: description },
      ...socialMeta({
        title,
        description,
        url: seoLinks.canonical,
        image: curveOgImage(CURVES[0].slug, lang),
      }),
    ],
    links: seoLinks.links,
    scripts: [
      {
        type: 'application/ld+json',
        children: serializeJsonLd([
          breadcrumbJsonLd(
            [
              {
                name: m['common.nav.home']({}, { locale: locale as never }),
                path: '/',
              },
              {
                name: m['curves.breadcrumb']({}, { locale: locale as never }),
                path: '/curves',
              },
            ],
            locale
          ),
          structuredData,
        ]),
      },
    ],
  };
}
