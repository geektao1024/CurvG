import { createFileRoute, notFound } from '@tanstack/react-router';

import { envConfigs } from '@/config';
import { getLocale } from '@/paraglide/runtime.js';
import { PracticeTestsHub } from '@/blocks/practice-tests';
import { practiceHubCopy } from '@/content/practice-tests';

import { englishPageHead } from '../-english-head';

export const Route = createFileRoute('/(app)/practice-tests/')({
  loader: () => {
    // English only (docs/SOLVER_SITE_ARCHITECTURE.md §2).
    if (getLocale() !== 'en') throw notFound();
    return {};
  },
  head: () => {
    const copy = practiceHubCopy(envConfigs.app_name);
    return englishPageHead({
      path: '/practice-tests',
      title: copy.metaTitle,
      description: copy.metaDescription,
      crumbs: [
        { name: 'Home', path: '/' },
        { name: 'Practice tests', path: '/practice-tests' },
      ],
      faq: copy.faq,
    });
  },
  component: PracticeTestsHub,
});
