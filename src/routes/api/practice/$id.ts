import { createFileRoute } from '@tanstack/react-router';

import { getPracticeTest } from '@/modules/solver/practice';
import { respData, respErr } from '@/lib/resp';

/** GET /api/practice/:id — a stored test; the id is the share link. */
async function GET({ params }: { params: { id: string } }) {
  if (!/^[0-9a-f-]{36}$/.test(params.id))
    return respErr('Not found', { status: 404 });
  const test = await getPracticeTest(params.id);
  if (!test) return respErr('Not found', { status: 404 });
  return respData(test);
}

export const Route = createFileRoute('/api/practice/$id')({
  server: { handlers: { GET } },
});
