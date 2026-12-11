import { createFileRoute, notFound } from '@tanstack/react-router';

import { envConfigs } from '@/config';
import { getLocale } from '@/paraglide/runtime.js';
import { PracticeExamTests } from '@/blocks/practice-tests';
import { practiceExamCopy } from '@/content/practice-tests';

import { englishPageHead } from '../-english-head';

function ExamPage() {
  const { exam } = Route.useParams();
  return <PracticeExamTests slug={exam} />;
}

export const Route = createFileRoute('/(app)/practice-tests/$exam')({
  loader: ({ params }) => {
    // English only (docs/SOLVER_SITE_ARCHITECTURE.md §2).
    if (getLocale() !== 'en') throw notFound();
    if (!practiceExamCopy(params.exam, envConfigs.app_name)) throw notFound();
    return {};
  },
  head: ({ params }) => {
    const copy = practiceExamCopy(params.exam, envConfigs.app_name);
    if (!copy) return {};
    return englishPageHead({
      path: `/practice-tests/${copy.slug}`,
      title: copy.metaTitle,
      description: copy.metaDescription,
      crumbs: [
        { name: 'Home', path: '/' },
        { name: 'Practice tests', path: '/practice-tests' },
        { name: copy.name, path: `/practice-tests/${copy.slug}` },
      ],
      faq: copy.faq,
    });
  },
  component: ExamPage,
});
