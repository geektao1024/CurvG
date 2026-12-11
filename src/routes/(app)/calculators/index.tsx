import { createFileRoute, notFound } from '@tanstack/react-router';

import { envConfigs } from '@/config';
import { fitTitle } from '@/lib/seo';
import { getLocale } from '@/paraglide/runtime.js';
import { CalculatorsHub } from '@/blocks/calculators';
import { calculatorsHubCopy } from '@/content/calculators';

import { englishPageHead } from '../-english-head';

export const Route = createFileRoute('/(app)/calculators/')({
  loader: () => {
    // English only (docs/SOLVER_SITE_ARCHITECTURE.md §2).
    if (getLocale() !== 'en') throw notFound();
    return {};
  },
  head: () => {
    const copy = calculatorsHubCopy();
    return englishPageHead({
      path: '/calculators',
      title: fitTitle([
        `${copy.metaTitle} | ${envConfigs.app_name}`,
        copy.metaTitle,
      ]),
      description: copy.metaDescription,
      crumbs: [
        { name: 'Home', path: '/' },
        { name: 'Calculators', path: '/calculators' },
      ],
      faq: copy.faq,
    });
  },
  component: CalculatorsHub,
});
