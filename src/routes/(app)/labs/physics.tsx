import { createFileRoute, notFound } from '@tanstack/react-router';

import { getLocale } from '@/paraglide/runtime.js';

import { SubjectPage } from './-subject-page';

function PhysicsLabsPage() {
  return <SubjectPage id="physics" />;
}

export const Route = createFileRoute('/(app)/labs/physics')({
  // The content is loaded here, not imported at the top: what a route file
  // imports for its loader or head ships with every page of the site.
  loader: async () => {
    const locale = getLocale();
    const { subjectHead } = await import('./-subject-page');
    const head = subjectHead('physics', locale);
    if (!head) throw notFound();
    return { head };
  },
  head: ({ loaderData }) => loaderData?.head ?? {},
  component: PhysicsLabsPage,
});
