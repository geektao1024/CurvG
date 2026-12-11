import {
  breadcrumbJsonLd,
  localizedLinks,
  serializeJsonLd,
  socialMeta,
} from '@/lib/seo';

/**
 * head() for the English-only tool pages (practice tests, unit circle,
 * calculators; docs/SOLVER_SITE_ARCHITECTURE.md §2): the canonical and
 * hreflang list name `en` alone. Breadcrumbs, FAQPage and any extra
 * structured data as JSON-LD.
 */
export function englishPageHead({
  path,
  title,
  description,
  crumbs,
  faq,
  jsonLd = [],
}: {
  path: string;
  title: string;
  description: string;
  crumbs: { name: string; path: string }[];
  faq: { question: string; answer: string }[];
  /** More structured data, e.g. a WebApplication. */
  jsonLd?: object[];
}) {
  const seo = localizedLinks({ path, locale: 'en', availableLocales: ['en'] });
  return {
    meta: [
      { title },
      { name: 'description', content: description },
      ...socialMeta({ title, description, url: seo.canonical }),
    ],
    links: seo.links,
    scripts: [
      {
        type: 'application/ld+json',
        children: serializeJsonLd([
          breadcrumbJsonLd(crumbs, 'en'),
          {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            '@id': `${seo.canonical}#faq`,
            mainEntity: faq.map(({ question, answer }) => ({
              '@type': 'Question',
              name: question,
              acceptedAnswer: { '@type': 'Answer', text: answer },
            })),
          },
          ...jsonLd,
        ]),
      },
    ],
  };
}
