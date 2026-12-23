import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/library/')({
  beforeLoad: async () => {
    const { redirectFromLibrary } = await import('./-redirects');
    redirectFromLibrary('');
  },
});
