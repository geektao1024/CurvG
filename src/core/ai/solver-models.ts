import {
  ChatProviderError,
  type ChatCompletionInput,
  type ChatCompletionResult,
  type ChatProvider,
} from './chat';
import { DeepSeekChatProvider, isDeepSeekChatModel } from './deepseek-chat';
import { kieChatModelRoutes, KieChatProvider } from './kie-chat';

/**
 * Which model answers each solver path (docs/SOLVER_PLAN.md, 2026-12-19).
 *
 * DeepSeek's own API leads everywhere: `deepseek-flash` scored best on every
 * eval run on 2026-12-19 (solve 100/100 with answers streaming in ~2 s,
 * practice 36/36, photos 208/210, template match 28/28). Kie follows as an
 * automatic backup for the text paths, with the model that passed the same
 * eval for that path. Kie took the whole solver down between 2026-12-11 and
 * 2026-12-19 (Gemini flash and pro both answering `code 500`), which is why
 * the backup is a different vendor, not a second Kie model.
 *
 * `solver_model` in the config table stays an outage switch: set it to a Kie
 * chat model and Kie leads, DeepSeek follows. Empty means DeepSeek leads.
 */

export type SolverTask = 'solve' | 'practice' | 'match';

export const SOLVER_PRIMARY_MODEL = 'deepseek-flash';

type Effort = NonNullable<ChatCompletionInput['reasoningEffort']>;

export type SolverTarget = {
  provider: ChatProvider;
  model: string;
  reasoningEffort: Effort;
};

/** Kie backups per path, from the 2026-12-19 evals. */
const KIE_BACKUP: Record<SolverTask, { model: string; effort: Effort }> = {
  // 100/100, ~9 s, answer arrives in one piece (no streaming on this route).
  solve: { model: 'gpt-6-1-sol', effort: 'low' },
  // 62% of questions pass the gate (refills cover the rest); gpt-6-1-sol
  // returned parseable tests only 12% of the time.
  practice: { model: 'gpt-5-2', effort: 'medium' },
  // 28/28 on the matcher check.
  match: { model: 'gpt-6-1-sol', effort: 'low' },
};

/** DeepSeek thinking level per path: low won every eval it was run in. */
const DEEPSEEK_EFFORT: Record<SolverTask, Effort> = {
  solve: 'low',
  // `high` left a third of the batches unparseable; `low` passed 36/36.
  practice: 'low',
  match: 'low',
};

type ConfigMap = Record<string, string | undefined>;

export type SolverTimeouts = {
  requestTimeoutMs: number;
  overallTimeoutMs: number;
};

export function deepseekProvider(configs: ConfigMap, timeouts: SolverTimeouts) {
  if (!configs.deepseek_api_key) return undefined;
  return new DeepSeekChatProvider({
    apiKey: configs.deepseek_api_key,
    baseUrl: configs.deepseek_base_url || undefined,
    maxAttempts: 2,
    ...timeouts,
  });
}

export function kieProvider(configs: ConfigMap, timeouts: SolverTimeouts) {
  if (!configs.kie_api_key) return undefined;
  return new KieChatProvider({
    apiKey: configs.kie_api_key,
    baseUrl: configs.kie_base_url || 'https://api.kie.ai',
    maxAttempts: 2,
    ...timeouts,
  });
}

function isKieModel(model: string) {
  return Object.prototype.hasOwnProperty.call(kieChatModelRoutes, model);
}

/** Ordered targets for one path; empty when no key is configured. */
export function solverTargets(
  configs: ConfigMap,
  task: SolverTask,
  timeouts: SolverTimeouts
): SolverTarget[] {
  const deepseek = deepseekProvider(configs, timeouts);
  const kie = kieProvider(configs, timeouts);
  const override = configs.solver_model?.trim() || '';
  const deepseekTarget: SolverTarget | undefined = deepseek
    ? {
        provider: deepseek,
        model:
          override && isDeepSeekChatModel(override)
            ? override
            : SOLVER_PRIMARY_MODEL,
        reasoningEffort: DEEPSEEK_EFFORT[task],
      }
    : undefined;
  const kieTarget: SolverTarget | undefined = kie
    ? {
        provider: kie,
        model:
          override && isKieModel(override) ? override : KIE_BACKUP[task].model,
        reasoningEffort: KIE_BACKUP[task].effort,
      }
    : undefined;
  const ordered =
    override && isKieModel(override)
      ? [kieTarget, deepseekTarget]
      : [deepseekTarget, kieTarget];
  return ordered.filter((t): t is SolverTarget => !!t);
}

/**
 * Tries each target in order. A target that fails before it has shown any
 * answer text hands over to the next one, so the user sees an answer
 * instead of an error; once text is on screen, a failure is final.
 */
export class SolverFallbackProvider implements ChatProvider {
  readonly name: string;

  constructor(
    private readonly targets: SolverTarget[],
    private readonly onFallback?: (info: {
      from: string;
      to: string;
      error: unknown;
    }) => void
  ) {
    if (targets.length === 0) throw new Error('No solver model configured');
    this.name = targets[0].provider.name;
  }

  private async run(
    input: ChatCompletionInput,
    onDelta?: (delta: string) => void
  ): Promise<ChatCompletionResult> {
    let lastError: unknown;
    for (let i = 0; i < this.targets.length; i += 1) {
      const target = this.targets[i];
      const call: ChatCompletionInput = {
        ...input,
        model: target.model,
        reasoningEffort: target.reasoningEffort,
      };
      let emitted = false;
      try {
        if (!onDelta) return await target.provider.complete(call);
        if (target.provider.stream) {
          return await target.provider.stream(call, (delta) => {
            emitted = true;
            onDelta(delta);
          });
        }
        const result = await target.provider.complete(call);
        emitted = true;
        onDelta(result.content);
        return result;
      } catch (error) {
        lastError = error;
        const next = this.targets[i + 1];
        if (emitted || input.signal?.aborted || !next) throw error;
        try {
          this.onFallback?.({
            from: `${target.provider.name}/${target.model}`,
            to: `${next.provider.name}/${next.model}`,
            error,
          });
        } catch {}
      }
    }
    throw lastError;
  }

  complete(input: ChatCompletionInput) {
    return this.run(input);
  }

  stream(input: ChatCompletionInput, onDelta: (delta: string) => void) {
    return this.run(input, onDelta);
  }
}

/** A short, safe label for logs and funnel events. */
export function failureCode(error: unknown): string {
  if (error instanceof ChatProviderError) return error.code;
  if (error instanceof Error && error.name === 'AbortError') return 'aborted';
  return 'unknown';
}
