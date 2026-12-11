import { createFileRoute } from '@tanstack/react-router';

import { KieChatProvider } from '@/core/ai/kie-chat';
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

import { resolveSolveViewer, withCookie } from './solve/-viewer';

/**
 * POST /api/solve — one question in, a streamed and checked answer out
 * (docs/SOLVER_PLAN.md §1, §3). Server-sent events: start → delta* → done,
 * or error. Quota refusals come back before the stream as JSON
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
  if (!configs.kie_api_key) {
    return withCookie(
      respErr('Solver is not configured', { status: 503 }),
      setCookie
    );
  }
  const provider = new KieChatProvider({
    apiKey: configs.kie_api_key,
    baseUrl: configs.kie_base_url || 'https://api.kie.ai',
    maxAttempts: 2,
    requestTimeoutMs: 90_000,
    overallTimeoutMs: 120_000,
  });
  const effort = configs.solver_reasoning_effort;

  return eventStreamResponse<SolveEvent>(
    (send, signal) =>
      runSolve({
        viewer,
        provider,
        model: configs.solver_model || undefined,
        // Low by default: in the 100-problem eval (2026-12-10) it kept 100%
        // accuracy and cut first-token time 7.8 s → 5.6 s and cost by 30%.
        reasoningEffort:
          effort === 'low' || effort === 'medium' || effort === 'high'
            ? effort
            : 'low',
        threadId,
        question:
          question ||
          (intent === 'similar' ? 'Similar problem' : 'Explain more'),
        intent,
        quota,
        send,
        signal,
      }),
    {
      setCookie,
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
