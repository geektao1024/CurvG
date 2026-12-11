import { createFileRoute, notFound } from '@tanstack/react-router';

import { envConfigs } from '@/config';
import { getLocale } from '@/paraglide/runtime.js';
import { UnitCirclePage } from '@/blocks/unit-circle';
import { unitCircleCopy } from '@/content/unit-circle';

import { englishPageHead } from './-english-head';

export const Route = createFileRoute('/(app)/unit-circle')({
  loader: () => {
    // English only (docs/SOLVER_SITE_ARCHITECTURE.md §2).
    if (getLocale() !== 'en') throw notFound();
    return {};
  },
  head: () => {
    const copy = unitCircleCopy(envConfigs.app_name);
    return englishPageHead({
      path: '/unit-circle',
      title: copy.metaTitle,
      description: copy.metaDescription,
      crumbs: [
        { name: 'Home', path: '/' },
        { name: 'Unit circle', path: '/unit-circle' },
      ],
      faq: copy.faq,
    });
  },
  component: UnitCirclePage,
});
