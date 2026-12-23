import { createFileRoute, notFound } from '@tanstack/react-router';

import { getLocale } from '@/paraglide/runtime.js';

import { SubjectPage } from './-subject-page';

function MathLabsPage() {
  return <SubjectPage id="math" />;
}

export const Route = createFileRoute('/(app)/labs/math')({
  // The content is loaded here, not imported at the top: what a route file
  // imports for its loader or head ships with every page of the site.
  loader: async () => {
    const locale = getLocale();
    const { subjectHead } = await import('./-subject-page');
    const head = subjectHead('math', locale);
    if (!head) throw notFound();
    return { head };
  },
  head: ({ loaderData }) => loaderData?.head ?? {},
  component: MathLabsPage,
});
