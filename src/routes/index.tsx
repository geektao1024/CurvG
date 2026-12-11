import { createFileRoute } from '@tanstack/react-router';

import { envConfigs } from '@/config';
import {
  localizedLinks,
  localizedUrl,
  pricingOffers,
  serializeJsonLd,
  siteJsonLd,
  socialMeta,
} from '@/lib/seo';
import { m } from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { FAQ, homeFaqEntries } from '@/blocks/faq';
import { HomeExplore } from '@/blocks/home-explore';
import {
  HomeHero,
  HomeSolveExample,
  HomeSolveTopics,
} from '@/blocks/home-hero';
import { HomeLabIndex } from '@/blocks/home-lab-index';
import { HomeLabVideo } from '@/blocks/home-lab-video';
import { HomePricing } from '@/blocks/home-pricing';
import { HomeTeachers } from '@/blocks/home-teachers';
import { SitePage } from '@/blocks/site-page';
import { getBlogPostsFn } from '@/content/posts/server';

/**
 * Homepage, solver first (docs/SOLVER_PLAN.md §2, 2026-12-10): the question
 * box and a solved example up top, one worked example, what it solves
 * (example problems by area), then the labs, explainer videos, the teacher
 * pitch, what's new, a pricing summary and the FAQ.
 */
function HomePage() {
  const { posts } = Route.useLoaderData();

  return (
    <SitePage>
      <HomeHero />
      <HomeSolveExample />
      <HomeSolveTopics />
      <HomeLabIndex />
      <HomeLabVideo />
      <HomeTeachers />
      <HomeExplore posts={posts} />
      <HomePricing />
      <FAQ />
    </SitePage>
  );
}

export const Route = createFileRoute('/')({
  loader: async () => {
    const locale = getLocale();
    const posts = await getBlogPostsFn({ data: { locale, limit: 5 } });
    return { locale, posts };
  },
  head: ({ loaderData }) => {
    const locale = loaderData?.locale ?? 'en';
    const title = m['common.metadata.title']({}, { locale: locale as any });
    const description = m['common.metadata.description'](
      {},
      { locale: locale as any }
    );
    const urlFor = (loc: string) => localizedUrl('/', loc);
    const seoLinks = localizedLinks({ path: '/', locale });
    const faqEntries = homeFaqEntries(locale);
    const structuredData = {
      '@context': 'https://schema.org',
      '@graph': [
        ...siteJsonLd(locale),
        {
          '@type': 'WebApplication',
          '@id': `${urlFor(locale)}#app`,
          name: envConfigs.app_name,
          url: seoLinks.canonical,
          description,
          applicationCategory: 'EducationalApplication',
          operatingSystem: 'Web',
          isAccessibleForFree: true,
          offers: pricingOffers(localizedUrl('/pricing', locale)),
        },
        {
          '@type': 'FAQPage',
          '@id': `${urlFor(locale)}#faq`,
          mainEntity: faqEntries.map(({ question, answer }) => ({
            '@type': 'Question',
            name: question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: answer,
            },
          })),
        },
      ],
    };
    return {
      meta: [
        { title },
        {
          name: 'description',
          content: description,
        },
        ...socialMeta({
          title,
          description,
          url: seoLinks.canonical,
          imageAlt: `${envConfigs.app_name} — ${title}`,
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
  },
  component: HomePage,
});
