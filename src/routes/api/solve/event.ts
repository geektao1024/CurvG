import { createFileRoute } from '@tanstack/react-router';

import { logFunnelEvent } from '@/modules/solver/service';
import { enforceMinIntervalRateLimit } from '@/lib/rate-limit';
import { readJsonBodyCapped } from '@/lib/request-body';
import { respErr, respOk } from '@/lib/resp';

import { resolveSolveViewer, withCookie } from './-viewer';

/**
 * POST /api/solve/event — funnel steps only the page sees (a wall shown, a
 * paywall card clicked, a video card opened). Names are allowlisted so this is not a write-anything
 * endpoint.
 */
const EVENTS = new Set([
  'home_submit',
  'wall_signin_view',
  'wall_signin_click',
  'paywall_view',
  'paywall_click',
  'chip_similar',
  'chip_explain',
  'chip_video',
  'chip_practice',
  'practice_mistakes',
  'warmup_answer',
  'solve_retry',
  // Sign-in picked the visitor's action up again.
  'resume_question',
  'resume_practice',
  'resume_render',
  'resume_checkout',
  // The video card under an answer, and the studio.
  'video_card_view',
  'video_card_make',
  'video_card_adjust',
  'video_render',
  'video_hd_click',
  'video_upgrade_click',
  'practice_another',
]);

async function POST({ request }: { request: Request }) {
  let body: { name?: unknown; path?: unknown; meta?: unknown };
  try {
    body = (await readJsonBodyCapped(request, 4 * 1024)) as typeof body;
  } catch {
    return respErr('Invalid request', { status: 400 });
  }
  const name = typeof body?.name === 'string' ? body.name : '';
  if (!EVENTS.has(name)) return respErr('Unknown event', { status: 400 });
  const { viewer, setCookie } = await resolveSolveViewer(request);
  // One row per event name per viewer per second: enough for real funnels,
  // not a free write path into the database.
  const limited = enforceMinIntervalRateLimit(request, {
    intervalMs: 1_000,
    keyPrefix: `solve-event-${name}`,
    extraKey: viewer.userId ?? viewer.guestId,
  });
  if (limited) return withCookie(limited, setCookie);
  await logFunnelEvent({
    name,
    userId: viewer.userId,
    guestId: viewer.guestId,
    path: typeof body.path === 'string' ? body.path : '',
    meta:
      body.meta && typeof body.meta === 'object'
        ? (body.meta as Record<string, unknown>)
        : undefined,
  });
  return withCookie(respOk(), setCookie);
}

export const Route = createFileRoute('/api/solve/event')({
  server: { handlers: { POST } },
});
