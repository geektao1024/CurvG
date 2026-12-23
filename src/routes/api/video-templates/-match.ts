import {
  failureCode,
  SolverFallbackProvider,
  solverTargets,
} from '@/core/ai/solver-models';
import { alertOnFailures } from '@/modules/alerts/service';
import {
  matchVideoForProblem,
  matchVideoTemplate,
} from '@/modules/animations/template-match';
import { logFunnelEvent, type SolveViewer } from '@/modules/solver/service';
import type { SolveVideo } from '@/lib/solver/types';

import { logFallback } from '../solve/-viewer';

/**
 * The matcher as routes use it: DeepSeek first, Kie as the backup, one
 * funnel row per failure. Shared by /api/video-templates/match (a request
 * typed into the video maker) and /api/solve (the card under an answer).
 */

type Caller = {
  configs: Record<string, string>;
  viewer: SolveViewer;
  signal?: AbortSignal;
};

/** undefined when no model is configured. */
function matcher({ configs, viewer }: Caller) {
  const targets = solverTargets(configs, 'match', {
    requestTimeoutMs: 30_000,
    overallTimeoutMs: 45_000,
  });
  if (targets.length === 0) return undefined;
  return {
    provider: new SolverFallbackProvider(targets, (info) =>
      logFallback('match', viewer, info)
    ),
    model: targets[0].model,
  };
}

async function logMatchError(
  { configs, viewer }: Caller,
  path: string,
  error: unknown
) {
  await logFunnelEvent({
    name: 'video_match_error',
    userId: viewer.userId,
    guestId: viewer.guestId,
    path,
    meta: { code: failureCode(error) },
  }).catch(() => undefined);
  await alertOnFailures('video_match', configs);
}

export async function matchRequest(
  caller: Caller,
  prompt: string,
  locale: string
) {
  const target = matcher(caller);
  if (!target) return undefined;
  try {
    return await matchVideoTemplate({
      ...target,
      prompt,
      locale,
      signal: caller.signal,
    });
  } catch (error) {
    if (!caller.signal?.aborted) await logMatchError(caller, '/creator', error);
    throw error;
  }
}

/** For the solver; rejects on failure, which only costs the card. */
export async function matchProblem(
  caller: Caller,
  problem: string,
  previous: string | undefined,
  locale: string
): Promise<SolveVideo | null> {
  const target = matcher(caller);
  if (!target) throw new Error('Template matching is not configured');
  try {
    return await matchVideoForProblem({
      ...target,
      problem,
      previous,
      locale,
      signal: caller.signal,
    });
  } catch (error) {
    if (!caller.signal?.aborted) await logMatchError(caller, '/solve', error);
    throw error;
  }
}
