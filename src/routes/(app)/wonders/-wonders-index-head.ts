import {
  breadcrumbJsonLd,
  localizedLinks,
  localizedUrl,
  serializeJsonLd,
  socialMeta,
} from '@/lib/seo';
import { m } from '@/paraglide/messages.js';
import { localeText } from '@/content/text';
import { publicWonders, wonderOgImage, wonderPath } from '@/content/wonders';

/** Head tags of /wonders. */
export function wondersIndexHead(locale: string) {
  const opts = { locale: locale as never };
  const title = m['wonders.index.meta_title']({}, opts);
  const description = m['wonders.index.meta_description']({}, opts);
  const seo = localizedLinks({ path: '/wonders', locale });
  const lang = locale === 'zh' ? 'zh' : 'en';
  const collection = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: title,
    description,
    url: seo.canonical,
    hasPart: publicWonders().map((wonder) => ({
      '@type': 'LearningResource',
      name: localeText(wonder.question, lang),
      url: localizedUrl(wonderPath(wonder), locale),
    })),
  };
  return {
    meta: [
      { title },
      { name: 'description', content: description },
      ...socialMeta({
        title,
        description,
        url: seo.canonical,
        image: wonderOgImage(publicWonders()[0], lang),
      }),
    ],
    links: seo.links,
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
                name: m['wonders.breadcrumb']({}, { locale: locale as never }),
                path: '/wonders',
              },
            ],
            locale
          ),
          collection,
        ]),
      },
    ],
  };
}
