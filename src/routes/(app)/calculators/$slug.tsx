import { createFileRoute, notFound } from '@tanstack/react-router';

import { envConfigs } from '@/config';
import { absoluteUrl, fitTitle } from '@/lib/seo';
import { getLocale } from '@/paraglide/runtime.js';
import { CalculatorPage } from '@/blocks/calculators';
import { findCalculator } from '@/content/calculators';

import { englishPageHead } from '../-english-head';

function SlugPage() {
  const { slug } = Route.useParams();
  return <CalculatorPage slug={slug} />;
}

export const Route = createFileRoute('/(app)/calculators/$slug')({
  loader: ({ params }) => {
    // English only (docs/SOLVER_SITE_ARCHITECTURE.md §2).
    if (getLocale() !== 'en') throw notFound();
    if (!findCalculator(params.slug)) throw notFound();
    return {};
  },
  head: ({ params }) => {
    const calculator = findCalculator(params.slug);
    if (!calculator) return {};
    const path = `/calculators/${calculator.slug}`;
    return englishPageHead({
      path,
      title: fitTitle([
        `${calculator.metaTitle} | ${envConfigs.app_name}`,
        calculator.metaTitle,
      ]),
      description: calculator.metaDescription,
      crumbs: [
        { name: 'Home', path: '/' },
        { name: 'Calculators', path: '/calculators' },
        { name: calculator.name, path },
      ],
      faq: calculator.faq,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          '@id': `${absoluteUrl(path)}#app`,
          name: calculator.name,
          url: absoluteUrl(path),
          description: calculator.metaDescription,
          applicationCategory: 'EducationalApplication',
          operatingSystem: 'Any',
          isAccessibleForFree: true,
          offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
        },
      ],
    });
  },
  component: SlugPage,
});
