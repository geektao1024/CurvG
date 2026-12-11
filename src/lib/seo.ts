import { envConfigs } from '@/config';
import { CONTACT_EMAIL } from '@/config/contact';
import {
  pricingCatalog,
  PUBLIC_SUBSCRIPTION_PRODUCT_IDS,
} from '@/config/pricing';
import { baseLocale, locales, localizeUrl } from '@/paraglide/runtime.js';

/**
 * Brand share images (`pnpm og:brand`): `social` is the default (the solver),
 * `video` the video pages'. Chinese pages get the `.zh` copy.
 */
export function brandImage(name: 'social' | 'video', locale: string): string {
  return `/og/curvg-${name}${locale === 'zh' ? '.zh' : ''}.png`;
}

/** `zh` when a canonical URL sits under /zh, else `en`. */
function urlLocale(url: string): string {
  const { pathname } = new URL(url, 'https://curvg.com');
  return pathname === '/zh' || pathname.startsWith('/zh/') ? 'zh' : 'en';
}

type SupportedLocale = (typeof locales)[number];

function normalizePath(path: string): string {
  if (!path || path === '/') return '/';
  return path.startsWith('/') ? path : `/${path}`;
}

export function absoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return new URL(
    normalizePath(pathOrUrl),
    `${envConfigs.app_url.replace(/\/+$/, '')}/`
  ).href;
}

export function localizedUrl(path: string, locale: string): string {
  return localizeUrl(absoluteUrl(path), {
    locale: locale as SupportedLocale,
  }).href;
}

export function localizedLinks({
  path,
  locale,
  availableLocales = [...locales],
}: {
  path: string;
  locale: string;
  availableLocales?: readonly string[];
}) {
  const supportedLocales = locales.filter((candidate) =>
    availableLocales.includes(candidate)
  );
  const fallbackLocale = supportedLocales.includes(baseLocale)
    ? baseLocale
    : (supportedLocales[0] ?? baseLocale);
  const canonicalLocale = supportedLocales.includes(locale as SupportedLocale)
    ? locale
    : fallbackLocale;

  return {
    canonical: localizedUrl(path, canonicalLocale),
    canonicalLocale,
    links: [
      { rel: 'canonical', href: localizedUrl(path, canonicalLocale) },
      ...supportedLocales.map((candidate) => ({
        rel: 'alternate',
        hrefLang: candidate,
        href: localizedUrl(path, candidate),
      })),
      {
        rel: 'alternate',
        hrefLang: 'x-default',
        href: localizedUrl(path, fallbackLocale),
      },
    ],
  };
}

export function socialMeta({
  title,
  description,
  url,
  type = 'website',
  image = brandImage('social', urlLocale(url)),
  imageAlt = title,
}: {
  title: string;
  description: string;
  url: string;
  type?: 'website' | 'article';
  image?: string;
  imageAlt?: string;
}) {
  const imageUrl = absoluteUrl(image);

  return [
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    { property: 'og:type', content: type },
    { property: 'og:url', content: url },
    { property: 'og:site_name', content: envConfigs.app_name },
    { property: 'og:image', content: imageUrl },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { property: 'og:image:alt', content: imageAlt },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: title },
    { name: 'twitter:description', content: description },
    { name: 'twitter:image', content: imageUrl },
    { name: 'twitter:image:alt', content: imageAlt },
  ];
}

export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

/**
 * BreadcrumbList for a page (docs/NAVIGATION.md §4). Pass the same items as
 * the visible breadcrumb, home first; paths are locale-free.
 */
export function breadcrumbJsonLd(
  items: readonly { name: string; path: string }[],
  locale: string
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: localizedUrl(item.path, locale),
    })),
  };
}

/**
 * Display width of a title as search results measure it, roughly: CJK and
 * full-width characters count double. Google shows about 60 units.
 */
export function titleWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    width += /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/.test(ch)
      ? 2
      : 1;
  }
  return width;
}

/**
 * Search results cut a description near 160 units of `titleWidth` (about 160
 * Latin letters or 80 Chinese characters).
 */
export const DESCRIPTION_MAX = 160;

/**
 * The leading whole sentences of `text` that fit a search result, so the
 * description stays a quote of the page. When whole sentences would leave
 * less than 60% of the room (a short hook before a long sentence), the text
 * is cut at the last clause (or word) that fits instead and ends with "…".
 */
export function fitDescription(text: string, max = DESCRIPTION_MAX): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (titleWidth(clean) <= max) return clean;
  // A Latin sentence ends at . ! ? before a space; a Chinese one at 。！？
  const sentences = clean.split(/(?<=[.!?]["”’)]?)\s+|(?<=[。！？])/);
  let fit = '';
  for (const sentence of sentences) {
    const next = fit
      ? `${fit}${/[。！？]$/.test(fit) ? '' : ' '}${sentence}`
      : sentence;
    if (titleWidth(next) > max) break;
    fit = next;
  }
  if (titleWidth(fit) >= max * 0.6) return fit;

  let cut = '';
  for (const ch of clean) {
    if (titleWidth(cut + ch) > max - 1) break;
    cut += ch;
  }
  // A clause ends at , ; : — (Chinese ，、；：), but not at the comma of a
  // number list such as "k = 1, 2, 3".
  let clause = -1;
  for (const match of cut.matchAll(/[,;:，、；：]|\s—/g)) {
    const at = match.index;
    const numberList =
      /[,，、]/.test(match[0]) &&
      /\d/.test(cut[at - 1] ?? '') &&
      /^\s*\d/.test(clean.slice(at + 1));
    if (!numberList && titleWidth(cut.slice(0, at)) >= max * 0.6) clause = at;
  }
  if (clause > 0) {
    cut = cut.slice(0, clause);
  } else if (cut.lastIndexOf(' ') > cut.length / 2) {
    cut = cut.slice(0, cut.lastIndexOf(' '));
    // Do not end on "…is the…".
    cut = cut.replace(
      /(\s+(a|an|the|and|or|of|to|in|on|at|by|for|with|is|are|it|its|that|then|from|into))+$/i,
      ''
    );
  }
  return `${cut.replace(/[\s,;:，、；：—–-]+$/, '')}…`;
}

/** The first candidate that fits in a search result, else the shortest. */
export function fitTitle(candidates: readonly string[], max = 62): string {
  const fit = candidates.find((title) => titleWidth(title) <= max);
  if (fit) return fit;
  return [...candidates].sort((a, b) => titleWidth(a) - titleWidth(b))[0];
}

/**
 * The site and its publisher, for the home page (Google reads the site name
 * from WebSite on the home page). Other pages reference them by `@id`.
 */
export function siteJsonLd(locale: string) {
  const home = absoluteUrl('/');
  return [
    {
      '@type': 'Organization',
      '@id': `${home}#organization`,
      name: envConfigs.app_name,
      url: home,
      logo: absoluteUrl('/icon-512.png'),
      email: CONTACT_EMAIL,
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: CONTACT_EMAIL,
        availableLanguage: ['en', 'zh'],
      },
    },
    {
      '@type': 'WebSite',
      '@id': `${home}#website`,
      name: envConfigs.app_name,
      alternateName: new URL(home).hostname.replace(/^www\./, ''),
      url: home,
      inLanguage: locale === 'zh' ? 'zh-CN' : 'en',
      publisher: { '@id': `${home}#organization` },
    },
  ];
}

/**
 * Schema.org Offers straight from `src/config/pricing.ts`, the file checkout
 * charges from, so prices in structured data cannot drift from the real ones.
 * Used by /pricing and the homepage WebApplication.
 */
export function pricingOffers(url: string) {
  const paid = PUBLIC_SUBSCRIPTION_PRODUCT_IDS.map((id) => {
    const product = pricingCatalog[id];
    const price = (product.priceInCents / 100).toFixed(2);
    const currency = product.currency.toUpperCase();
    const interval = product.plan?.interval ?? 'month';
    const period =
      interval === 'year'
        ? 'yearly'
        : interval === 'week'
          ? 'weekly'
          : 'monthly';
    const duration =
      interval === 'year' ? 'P1Y' : interval === 'week' ? 'P1W' : 'P1M';
    return {
      '@type': 'Offer',
      name: `${product.planName} (${period})`,
      price,
      priceCurrency: currency,
      url,
      priceSpecification: {
        '@type': 'UnitPriceSpecification',
        price,
        priceCurrency: currency,
        billingDuration: duration,
      },
    };
  });
  return [
    { '@type': 'Offer', name: 'Free', price: '0', priceCurrency: 'USD', url },
    ...paid,
  ];
}
