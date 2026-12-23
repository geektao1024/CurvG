import { createFileRoute } from '@tanstack/react-router';

import { SolverFallbackProvider, solverTargets } from '@/core/ai/solver-models';
import { alertOnFailures } from '@/modules/alerts/service';
import { getAllConfigs } from '@/modules/config/service';
import {
  countPracticeToday,
  practiceBlockReason,
  runPractice,
} from '@/modules/solver/practice';
import { logFunnelEvent } from '@/modules/solver/service';
import { eventStreamResponse } from '@/lib/event-stream';
import { findExam } from '@/lib/practice/exams';
import {
  PRACTICE_COUNTS,
  PRACTICE_DIFFICULTIES,
  type PracticeDifficulty,
  type PracticeEvent,
  type PracticeRequest,
} from '@/lib/practice/types';
import { enforceMinIntervalRateLimit } from '@/lib/rate-limit';
import {
  isRequestBodyTooLargeError,
  readJsonBodyCapped,
} from '@/lib/request-body';
import { respErr, respJson } from '@/lib/resp';

import { logFallback, resolveSolveViewer, withCookie } from './solve/-viewer';

/**
 * POST /api/practice — a topic (or an exam and units, or "this problem")
 * in, a checked multiple-choice test out (docs/SOLVER_PLAN.md §3, §6 step
 * 2). Server-sent events: start → progress* → done, or error. The day's
 * tests are capped per plan; a refusal comes back before the stream as 402
 * `{ reason }`, which opens the same walls as solving.
 */

async function POST({ request }: { request: Request }) {
  let body: PracticeRequest;
  try {
    body = await readJsonBodyCapped<PracticeRequest>(request, 8 * 1024);
  } catch (error) {
    return respErr(
      isRequestBodyTooLargeError(error)
        ? 'Request is too long'
        : 'Invalid request',
      { status: 400 }
    );
  }
  const topic = typeof body?.topic === 'string' ? body.topic.trim() : '';
  const exam = findExam(typeof body?.exam === 'string' ? body.exam : undefined);
  const fromThread = body?.fromThread === true;
  const threadId =
    typeof body?.threadId === 'string' && /^[0-9a-f-]{36}$/.test(body.threadId)
      ? body.threadId
      : undefined;
  const units = Array.isArray(body?.units)
    ? body.units.filter((u): u is string => typeof u === 'string').slice(0, 12)
    : [];
  const count = PRACTICE_COUNTS.includes(body?.count as 5)
    ? (body.count as number)
    : 10;
  const difficulty: PracticeDifficulty = PRACTICE_DIFFICULTIES.includes(
    body?.difficulty as PracticeDifficulty
  )
    ? (body.difficulty as PracticeDifficulty)
    : 'mixed';
  if (topic.length > 500) return respErr('Topic is too long', { status: 400 });
  if (fromThread && !threadId)
    return respErr('Nothing to practice yet', { status: 400 });
  if (!topic && !exam && !fromThread)
    return respErr('Type a topic first', { status: 400 });

  const { viewer, setCookie } = await resolveSolveViewer(request);
  const limited = enforceMinIntervalRateLimit(request, {
    intervalMs: 5_000,
    keyPrefix: 'practice',
    extraKey: viewer.userId ?? viewer.guestId,
  });
  if (limited) return withCookie(limited, setCookie);

  const used = await countPracticeToday(viewer);
  const reason = practiceBlockReason(viewer, used);
  if (reason) {
    await logFunnelEvent({
      name: `practice_blocked_${reason.toLowerCase()}`,
      userId: viewer.userId,
      guestId: viewer.guestId,
      path: '/practice',
    }).catch(() => undefined);
    return withCookie(
      respJson(-1, 'Daily practice limit reached', { reason }, { status: 402 }),
      setCookie
    );
  }

  const configs = await getAllConfigs();
  const targets = solverTargets(configs, 'practice', {
    requestTimeoutMs: 100_000,
    overallTimeoutMs: 150_000,
  });
  if (targets.length === 0) {
    return withCookie(
      respErr('Practice tests are not configured', { status: 503 }),
      setCookie
    );
  }
  const provider = new SolverFallbackProvider(targets, (info) =>
    logFallback('practice', viewer, info)
  );

  return eventStreamResponse<PracticeEvent>(
    (send, signal) =>
      runPractice({
        viewer,
        provider,
        // Same targets as /api/solve: DeepSeek first, Kie as the backup.
        model: targets[0].model,
        threadId,
        topic,
        fromThread,
        exam: exam?.slug,
        units,
        count,
        difficulty,
        label: typeof body?.label === 'string' ? body.label : undefined,
        send,
        signal,
      }),
    {
      setCookie,
      afterError: () => alertOnFailures('practice', configs),
      onError: (error) => {
        console.error('[practice] failed', error);
        return {
          type: 'error',
          message:
            'CurvG could not build this practice test. Please try again.',
        };
      },
    }
  );
}

export const Route = createFileRoute('/api/practice')({
  server: { handlers: { POST } },
});
