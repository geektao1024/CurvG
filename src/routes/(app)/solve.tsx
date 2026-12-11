import { createFileRoute } from '@tanstack/react-router';

import { findExam } from '@/lib/practice/exams';
import {
  PRACTICE_COUNTS,
  PRACTICE_DIFFICULTIES,
  type PracticeDifficulty,
} from '@/lib/practice/types';
import { m } from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { SolveWorkspace } from '@/blocks/solve-workspace';
import type { PracticeStart } from '@/components/solver/solve-app';

/**
 * /solve — the solver workspace (docs/SOLVER_PLAN.md §3). The home page and
 * every tool page send their question here as `?q=`; `?t=` reopens a thread;
 * `?practice=` (a topic) or `?exam=&units=` start a practice test.
 * An app screen, not a landing page: noindex.
 */
function SolvePage() {
  const { q, t, practice, exam, units, n, d } = Route.useSearch();
  const start: PracticeStart | undefined =
    practice || exam
      ? {
          topic: practice,
          exam,
          units: units ? units.split(',') : undefined,
          count: n,
          difficulty: d,
          label: m['solve.practice.label_topic']({
            topic: practice || findExam(exam)?.name || '',
          }),
        }
      : undefined;
  return <SolveWorkspace question={q} practice={start} threadId={t} />;
}

export const Route = createFileRoute('/(app)/solve')({
  validateSearch: (search: Record<string, unknown>) => ({
    q:
      typeof search.q === 'string' && search.q.trim() && search.q.length <= 2000
        ? search.q
        : undefined,
    t:
      typeof search.t === 'string' && /^[0-9a-f-]{36}$/.test(search.t)
        ? search.t
        : undefined,
    // A practice test from /practice-tests: a topic, or an exam and units.
    practice:
      typeof search.practice === 'string' &&
      search.practice.trim() &&
      search.practice.length <= 500
        ? search.practice
        : undefined,
    exam:
      typeof search.exam === 'string' && findExam(search.exam)
        ? search.exam
        : undefined,
    units:
      typeof search.units === 'string' && /^[a-z,-]{1,300}$/.test(search.units)
        ? search.units
        : undefined,
    n: PRACTICE_COUNTS.includes(Number(search.n) as 5)
      ? Number(search.n)
      : undefined,
    d: PRACTICE_DIFFICULTIES.includes(search.d as PracticeDifficulty)
      ? (search.d as PracticeDifficulty)
      : undefined,
  }),
  loader: () => {
    const locale = getLocale();
    return {
      title: m['solve.meta.title']({}, { locale }),
      description: m['solve.meta.description']({}, { locale }),
    };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData?.title ?? 'CurvG' },
      { name: 'description', content: loaderData?.description ?? '' },
      { name: 'robots', content: 'noindex, follow' },
    ],
  }),
  component: SolvePage,
});
