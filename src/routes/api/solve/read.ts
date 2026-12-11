import { createFileRoute } from '@tanstack/react-router';

import { KieChatProvider } from '@/core/ai/kie-chat';
import { getAllConfigs } from '@/modules/config/service';
import {
  countPhotoReadsToday,
  getSolveQuota,
  logFunnelEvent,
  solveBlockReason,
} from '@/modules/solver/service';
import { enforceMinIntervalRateLimit } from '@/lib/rate-limit';
import {
  isRequestBodyTooLargeError,
  readJsonBodyCapped,
} from '@/lib/request-body';
import { respData, respErr, respJson } from '@/lib/resp';
import {
  parsePhotoRead,
  PHOTO_DAILY_LIMITS,
  PHOTO_MAX_DATA_URL,
  PHOTO_READ_PROMPT,
  type PhotoReadResult,
} from '@/lib/solver/photo';

import { resolveSolveViewer, withCookie } from './-viewer';

/**
 * POST /api/solve/read — a photo in, the problems on it out as text
 * (docs/SOLVER_PLAN.md §6 step 1.5). The student confirms or edits the text
 * and then solves it through /api/solve, which is what uses the quota. The
 * photo is passed to the model inline and never stored.
 *
 * Refusals: 402 `{ reason, quota }` like /api/solve when no problems are
 * left today (so the wall opens before a pointless read), 429 when the
 * day's photo reads are used up.
 */

const DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

async function POST({ request }: { request: Request }) {
  let image = '';
  try {
    const body = await readJsonBodyCapped<{ image?: unknown }>(
      request,
      PHOTO_MAX_DATA_URL + 1024
    );
    image = typeof body?.image === 'string' ? body.image : '';
  } catch (error) {
    return respErr(
      isRequestBodyTooLargeError(error)
        ? 'Photo is too large'
        : 'Invalid request',
      { status: isRequestBodyTooLargeError(error) ? 413 : 400 }
    );
  }
  if (!DATA_URL.test(image))
    return respErr('Send a JPEG, PNG or WebP photo', { status: 400 });

  const { viewer, setCookie } = await resolveSolveViewer(request);
  const limited = enforceMinIntervalRateLimit(request, {
    intervalMs: 3_000,
    keyPrefix: 'solve-read',
    extraKey: viewer.userId ?? viewer.guestId,
  });
  if (limited) return withCookie(limited, setCookie);

  const quota = await getSolveQuota(viewer);
  const reason = await solveBlockReason(viewer, quota);
  if (reason) {
    return withCookie(
      respJson(-1, 'Daily limit reached', { reason, quota }, { status: 402 }),
      setCookie
    );
  }
  const reads = await countPhotoReadsToday(viewer);
  if (reads >= PHOTO_DAILY_LIMITS[viewer.plan]) {
    return withCookie(
      respErr(
        'You have read enough photos for today. Type the problem instead.',
        {
          status: 429,
        }
      ),
      setCookie
    );
  }

  const configs = await getAllConfigs();
  if (!configs.kie_api_key) {
    return withCookie(
      respErr('Photo reading is not configured', { status: 503 }),
      setCookie
    );
  }
  const provider = new KieChatProvider({
    apiKey: configs.kie_api_key,
    baseUrl: configs.kie_base_url || 'https://api.kie.ai',
    maxAttempts: 2,
    requestTimeoutMs: 45_000,
    overallTimeoutMs: 60_000,
  });

  const started = Date.now();
  try {
    const result = await provider.completeWithImage({
      // Follows the solver_model outage switch, but only Gemini reads
      // images here, so anything else stays on flash.
      model:
        configs.solver_model === 'gemini-3.1-pro'
          ? 'gemini-3.1-pro'
          : 'gemini-3.6-flash',
      prompt: PHOTO_READ_PROMPT,
      imageUrl: image,
      reasoningEffort: 'low',
      // Same heavy tail as solving: race a twin after 8 s.
      hedgeAfterMs: 8_000,
      signal: request.signal,
    });
    const problems = parsePhotoRead(result.content);
    await logFunnelEvent({
      name: 'photo_read',
      userId: viewer.userId,
      guestId: viewer.guestId,
      path: '/solve',
      meta: {
        found: problems.length,
        ms: Date.now() - started,
        credits: result.usage?.providerCredits,
      },
    }).catch(() => undefined);
    const data: PhotoReadResult = { problems };
    return withCookie(respData(data), setCookie);
  } catch (error) {
    console.error('[solve/read] failed', error);
    return withCookie(
      respErr('CurvG could not read this photo. Please try again.', {
        status: 502,
      }),
      setCookie
    );
  }
}

export const Route = createFileRoute('/api/solve/read')({
  server: { handlers: { POST } },
});
