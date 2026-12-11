import { createFileRoute } from '@tanstack/react-router';

import { deleteSolveThread, getSolveThread } from '@/modules/solver/service';
import { respData, respErr, respOk } from '@/lib/resp';

import { resolveSolveViewer, withCookie } from '../-viewer';

/** GET/DELETE /api/solve/threads/:id — one thread, owner only. */
async function GET({
  request,
  params,
}: {
  request: Request;
  params: { id: string };
}) {
  const { viewer, setCookie } = await resolveSolveViewer(request);
  const thread = await getSolveThread(viewer, params.id);
  return withCookie(
    thread ? respData(thread) : respErr('Not found', { status: 404 }),
    setCookie
  );
}

async function DELETE({
  request,
  params,
}: {
  request: Request;
  params: { id: string };
}) {
  const { viewer, setCookie } = await resolveSolveViewer(request);
  const deleted = await deleteSolveThread(viewer, params.id);
  return withCookie(
    deleted ? respOk() : respErr('Not found', { status: 404 }),
    setCookie
  );
}

export const Route = createFileRoute('/api/solve/threads/$id')({
  server: { handlers: { GET, DELETE } },
});
