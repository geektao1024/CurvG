import { createFileRoute } from '@tanstack/react-router';

import { getSolveQuota, listSolveThreads } from '@/modules/solver/service';
import { respData } from '@/lib/resp';

import { resolveSolveViewer, withCookie } from './-viewer';

/** GET /api/solve/threads — the sidebar: recent threads and today's quota. */
async function GET({ request }: { request: Request }) {
  const { viewer, setCookie } = await resolveSolveViewer(request);
  const [threads, quota] = await Promise.all([
    listSolveThreads(viewer),
    getSolveQuota(viewer),
  ]);
  return withCookie(
    respData({ threads, quota, signedIn: !!viewer.userId }),
    setCookie
  );
}

export const Route = createFileRoute('/api/solve/threads')({
  server: { handlers: { GET } },
});
