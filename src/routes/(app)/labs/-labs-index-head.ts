import {
  breadcrumbJsonLd,
  localizedLinks,
  localizedUrl,
  serializeJsonLd,
  socialMeta,
} from '@/lib/seo';
import { m } from '@/paraglide/messages.js';
import {
  chapterPath,
  labOgImage,
  publicLabs,
  publicSubjects,
  suitesForSubject,
} from '@/content/labs';
import { contentLocale, localeText } from '@/content/text';

/** Head tags of /labs. */
export function labsIndexHead(locale: string) {
  const lang = contentLocale(locale);
  const opts = { locale: locale as never };
  const title = m['labs.index.meta_title']({}, opts);
  const description = m['labs.index.meta_description']({}, opts);
  const seoLinks = localizedLinks({ path: '/labs', locale });
  // Every chapter, grouped the way the page groups them.
  const items = publicSubjects().flatMap((subject) =>
    suitesForSubject(subject.id).flatMap((suite) =>
      suite.chapters.map((chapter) => ({
        name: `${localeText(suite.name, lang)} · ${localeText(chapter.chapterTitle, lang)}`,
        url: localizedUrl(chapterPath(suite, chapter), locale),
      }))
    )
  );
  const structuredData = [
    breadcrumbJsonLd(
      [
        { name: m['common.nav.home']({}, opts), path: '/' },
        { name: m['labs.breadcrumb']({}, opts), path: '/labs' },
      ],
      locale
    ),
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: title,
      description,
      url: seoLinks.canonical,
      inLanguage: lang === 'zh' ? 'zh-CN' : 'en',
      mainEntity: {
        '@type': 'ItemList',
        name: m['labs.index.title']({}, opts),
        numberOfItems: items.length,
        itemListElement: items.map((item, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: item.name,
          url: item.url,
        })),
      },
    },
  ];
  return {
    meta: [
      { title },
      { name: 'description', content: description },
      ...socialMeta({
        title,
        description,
        url: seoLinks.canonical,
        // The hub shows the first chapter's board, not the solver image.
        image: labOgImage(publicLabs()[0], lang),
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
