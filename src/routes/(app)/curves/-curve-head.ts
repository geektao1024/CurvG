import { plainMath } from '@/lib/plain-math';
import {
  absoluteUrl,
  breadcrumbJsonLd,
  DESCRIPTION_MAX,
  fitDescription,
  localizedLinks,
  serializeJsonLd,
  socialMeta,
  titleWidth,
} from '@/lib/seo';
import { m } from '@/paraglide/messages.js';
import { curveFaq } from '@/blocks/curve-facts';
import {
  curveGraphImage,
  curveOgImage,
  defaultValues,
  getCurve,
} from '@/content/curves';
import { curveVideoTemplate } from '@/content/curves/video';

/** Head tags of one curve page; undefined for a curve that does not exist. */
export function curveHead(slug: string, locale: string) {
  const curve = getCurve(slug);
  if (!curve) return undefined;
  const lang = locale === 'zh' ? 'zh' : 'en';
  const title = m['curves.detail.meta_title'](
    { name: curve.name[lang] },
    { locale: locale as never }
  );
  // Lead with what the searcher asked for (the curve and its formula),
  // then one concrete fact (arc length, area…) if it still fits a snippet.
  const opts = { locale: locale as never };
  const short = plainMath(curve.short[lang]);
  const fact = plainMath(curve.properties[lang][0] ?? '');
  const tag = m['curves.detail.meta_tag']({}, opts);
  // The suffix promises a video; only curves a template draws have one.
  const suffix = curveVideoTemplate(slug, defaultValues(curve))
    ? m['curves.detail.meta_suffix']({}, opts)
    : tag;
  // Chinese sentences run on without spaces.
  const join = (...parts: string[]) => parts.join(lang === 'zh' ? '' : ' ');
  const description =
    [join(short, fact, tag), join(short, suffix), join(short, tag)].find(
      (text) => titleWidth(text) <= DESCRIPTION_MAX
    ) ?? fitDescription(short);
  const image = curveOgImage(slug, lang);
  const seoLinks = localizedLinks({ path: `/curves/${slug}`, locale });
  const breadcrumb = breadcrumbJsonLd(
    [
      {
        name: m['common.nav.home']({}, { locale: locale as never }),
        path: '/',
      },
      {
        name: m['curves.breadcrumb']({}, { locale: locale as never }),
        path: '/curves',
      },
      { name: curve.name[lang], path: `/curves/${slug}` },
    ],
    locale
  );
  const resource = {
    '@context': 'https://schema.org',
    '@type': 'LearningResource',
    name: curve.name[lang],
    description,
    url: seoLinks.canonical,
    image: absoluteUrl(curveGraphImage(slug)),
    inLanguage: lang === 'zh' ? 'zh-CN' : 'en',
    learningResourceType: ['Interactive simulation', 'Reference'],
    isAccessibleForFree: true,
    teaches: curve.properties[lang].map(plainMath),
  };
  const faq = curveFaq(curve, locale);
  const faqPage = faq.length
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faq.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: { '@type': 'Answer', text: item.answer },
        })),
      }
    : null;
  const structuredData = faqPage
    ? [breadcrumb, resource, faqPage]
    : [breadcrumb, resource];
  return {
    meta: [
      { title },
      { name: 'description', content: description },
      ...socialMeta({
        title,
        description,
        url: seoLinks.canonical,
        image,
        imageAlt: m['curves.detail.graph_alt'](
          { name: curve.name[lang] },
          opts
        ),
      }),
    ],
    links: seoLinks.links,
    scripts: [
      {
        type: 'application/ld+json',
        children: serializeJsonLd(structuredData),
      },
    ],
  };
}
