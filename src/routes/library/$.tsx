import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/library/$')({
  beforeLoad: async ({ params }) => {
    const { redirectFromLibrary } = await import('./-redirects');
    redirectFromLibrary(params._splat ?? '');
  },
});
