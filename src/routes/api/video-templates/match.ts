import { createFileRoute } from '@tanstack/react-router';

import { getAllConfigs } from '@/modules/config/service';
import {
  countVideoMatchesToday,
  logFunnelEvent,
  type SolveViewer,
} from '@/modules/solver/service';
import { enforceMinIntervalRateLimit } from '@/lib/rate-limit';
import {
  isRequestBodyTooLargeError,
  readJsonBodyCapped,
  REQUEST_BODY_LIMITS,
} from '@/lib/request-body';
import { respData, respErr, respJson } from '@/lib/resp';
import type { SolveBlockReason } from '@/lib/solver/types';
import { getLocale } from '@/paraglide/runtime.js';

import {
  animationErrorInit,
  animationErrorResponse,
} from '../animations/-shared';
import { resolveSolveViewer, withCookie } from '../solve/-viewer';
import { matchRequest } from './-match';

/**
 * Free text → a verified template with its parameters filled. One small
 * model call (a few seconds, a fraction of a cent); nothing is created or
 * charged until the user presses render.
 *
 * Open to guests, like the solver: they see their own film sketched before
 * the sign-in wall asks for anything. A few matches a day per guest and per
 * address keep it from being a free model endpoint; past that, 402 with a
 * `reason` opens the same walls as solving.
 */

const DAILY_MATCHES: Record<SolveViewer['plan'], number> = {
  guest: 5,
  free: 40,
  paid: 100,
};
/** Guests behind one address (a school) share this. */
const GUEST_IP_DAILY_MATCHES = 25;

async function blockReason(
  viewer: SolveViewer
): Promise<SolveBlockReason | undefined> {
  const used = await countVideoMatchesToday(viewer);
  if (viewer.plan !== 'guest')
    return used.own >= DAILY_MATCHES[viewer.plan] ? 'DAILY_LIMIT' : undefined;
  return used.own >= DAILY_MATCHES.guest || used.ip >= GUEST_IP_DAILY_MATCHES
    ? 'SIGN_IN_REQUIRED'
    : undefined;
}

async function POST({ request }: { request: Request }) {
  let setCookie: string | undefined;
  try {
    const resolved = await resolveSolveViewer(request);
    const { viewer } = resolved;
    setCookie = resolved.setCookie;
    const limited = enforceMinIntervalRateLimit(request, {
      intervalMs: 2_000,
      keyPrefix: 'video-template-match',
      extraKey: viewer.userId ?? viewer.guestId,
    });
    if (limited) return withCookie(limited, setCookie);
    const body = await readJsonBodyCapped<Record<string, unknown>>(
      request,
      REQUEST_BODY_LIMITS.animationCreate
    );
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt)
      return withCookie(
        respErr('Prompt is required', { status: 400 }),
        setCookie
      );
    if (prompt.length > 2000)
      return withCookie(
        respErr('Prompt is too long', { status: 400 }),
        setCookie
      );
    const reason = await blockReason(viewer);
    if (reason) {
      return withCookie(
        respJson(-1, 'Daily limit reached', { reason }, { status: 402 }),
        setCookie
      );
    }
    const configs = await getAllConfigs();
    const started = Date.now();
    const result = await matchRequest(
      { configs, viewer, signal: request.signal },
      prompt,
      typeof body.locale === 'string' ? body.locale : getLocale()
    );
    if (!result)
      return withCookie(
        respErr('Template matching is not configured', { status: 503 }),
        setCookie
      );
    await logFunnelEvent({
      name: 'video_match',
      userId: viewer.userId,
      guestId: viewer.guestId,
      path: '/creator',
      meta: {
        ip: viewer.ipHash,
        template: result.match?.templateId ?? null,
        confidence: result.match?.confidence,
        ms: Date.now() - started,
        // What people want and no template answers: the next templates.
        ...(result.match ? {} : { prompt: prompt.slice(0, 300) }),
      },
    }).catch(() => undefined);
    return withCookie(respData(result), setCookie);
  } catch (error) {
    if (isRequestBodyTooLargeError(error)) {
      return withCookie(
        respErr('Request body is too large', { status: 413 }),
        setCookie
      );
    }
    const failure = animationErrorResponse(error);
    return withCookie(
      respErr(failure.message, animationErrorInit(failure)),
      setCookie
    );
  }
}

export const Route = createFileRoute('/api/video-templates/match')({
  server: { handlers: { POST } },
});
