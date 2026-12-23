import { createFileRoute } from '@tanstack/react-router';

import { SolverFallbackProvider, solverTargets } from '@/core/ai/solver-models';
import { alertOnFailures } from '@/modules/alerts/service';
import { getAllConfigs } from '@/modules/config/service';
import {
  getSolveQuota,
  logFunnelEvent,
  runSolve,
  solveBlockReason,
} from '@/modules/solver/service';
import { eventStreamResponse } from '@/lib/event-stream';
import { enforceMinIntervalRateLimit } from '@/lib/rate-limit';
import {
  isRequestBodyTooLargeError,
  readJsonBodyCapped,
} from '@/lib/request-body';
import { respErr, respJson } from '@/lib/resp';
import {
  SOLVE_INTENTS,
  type SolveEvent,
  type SolveIntent,
  type SolveRequest,
} from '@/lib/solver/types';
import { getLocale } from '@/paraglide/runtime.js';

import { logFallback, resolveSolveViewer, withCookie } from './solve/-viewer';
import { matchProblem } from './video-templates/-match';

/**
 * POST /api/solve — one question in, a streamed and checked answer out
 * (docs/SOLVER_PLAN.md §1, §3). Server-sent events: start → thinking* →
 * delta* → done, or error. While the answer is written, a second small call
 * looks for a video template that pictures the problem (the card under the
 * answer). DeepSeek answers, Kie is the automatic backup
 * (src/core/ai/solver-models.ts). Quota refusals come back before the stream as JSON
 * `{ code: -1, message, data: { reason, quota } }`.
 */

const MAX_QUESTION = 2000;

async function POST({ request }: { request: Request }) {
  let body: SolveRequest;
  try {
    body = (await readJsonBodyCapped(request, 16 * 1024)) as SolveRequest;
  } catch (error) {
    return respErr(
      isRequestBodyTooLargeError(error)
        ? 'Question is too long'
        : 'Invalid request',
      { status: 400 }
    );
  }
  const intent: SolveIntent = SOLVE_INTENTS.includes(
    body?.intent as SolveIntent
  )
    ? (body.intent as SolveIntent)
    : 'solve';
  const question =
    typeof body?.question === 'string' ? body.question.trim() : '';
  const threadId =
    typeof body?.threadId === 'string' && body.threadId.length <= 64
      ? body.threadId
      : undefined;
  if (intent === 'solve' && !question)
    return respErr('Type a problem first', { status: 400 });
  if (question.length > MAX_QUESTION)
    return respErr('Question is too long', { status: 400 });
  if (intent !== 'solve' && !threadId)
    return respErr('Nothing to follow up on', { status: 400 });

  const { viewer, setCookie } = await resolveSolveViewer(request);
  const limited = enforceMinIntervalRateLimit(request, {
    intervalMs: 2_000,
    keyPrefix: 'solve',
    extraKey: viewer.userId ?? viewer.guestId,
  });
  if (limited) return withCookie(limited, setCookie);

  const quota = await getSolveQuota(viewer);
  const reason = await solveBlockReason(viewer, quota);
  if (reason) {
    await logFunnelEvent({
      name: `solve_blocked_${reason.toLowerCase()}`,
      userId: viewer.userId,
      guestId: viewer.guestId,
      path: '/solve',
    }).catch(() => undefined);
    return withCookie(
      respJson(-1, 'Daily limit reached', { reason, quota }, { status: 402 }),
      setCookie
    );
  }

  const configs = await getAllConfigs();
  const targets = solverTargets(configs, 'solve', {
    requestTimeoutMs: 90_000,
    overallTimeoutMs: 120_000,
  });
  if (targets.length === 0) {
    return withCookie(
      respErr('Solver is not configured', { status: 503 }),
      setCookie
    );
  }
  let fellBack = false;
  const provider = new SolverFallbackProvider(targets, (info) => {
    fellBack = true;
    logFallback('solve', viewer, info);
  });
  // Read before streaming: the locale store is gone inside the stream.
  const locale = getLocale();

  return eventStreamResponse<SolveEvent>(
    async (send, signal) => {
      await runSolve({
        viewer,
        provider,
        model: targets[0].model,
        threadId,
        question:
          question ||
          (intent === 'similar' ? 'Similar problem' : 'Explain more'),
        intent,
        quota,
        matchVideo: (problem, previous) =>
          matchProblem({ configs, viewer, signal }, problem, previous, locale),
        send,
        signal,
      });
      if (fellBack) await alertOnFailures('fallback', configs);
    },
    {
      setCookie,
      afterError: () => alertOnFailures('solve', configs),
      onError: (error) => {
        console.error('[solve] failed', error);
        return {
          type: 'error',
          message: 'CurvG could not finish this answer. Please try again.',
        };
      },
    }
  );
}

export const Route = createFileRoute('/api/solve')({
  server: { handlers: { POST } },
});
