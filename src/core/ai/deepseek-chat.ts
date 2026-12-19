import {
  ChatProviderError,
  type ChatCompletionInput,
  type ChatCompletionResult,
  type ChatFailureCode,
  type ChatProvider,
  type ChatTurn,
} from './chat';

/**
 * DeepSeek official API adapter (https://api.deepseek.com).
 *
 * - `deepseek-flash` (DeepSeek-V4.1-Flash, 2026-12-14 build) runs on Chat
 *   Completions with streaming, streamed reasoning and image input. It is the
 *   solver's model since 2026-12-19: 100/100 on the solver eval, 36/36
 *   practice questions through the gate, 208/210 photos read, 28/28 video
 *   template matches (scripts/solver-eval/results/2026-12-19T07-*-deepseek-*).
 * - `deepseek-v4-flash` is the retired name the 2026-08 animation pipeline
 *   used on the Responses endpoint; DeepSeek now serves it with V4.1-Flash.
 *
 * The allowlist fails closed, exactly like the Kie adapter, so a credential
 * can never be turned into an arbitrary upstream proxy.
 */
export const deepseekChatModels = [
  'deepseek-flash',
  'deepseek-v4-flash',
] as const;

export type DeepSeekChatModel = (typeof deepseekChatModels)[number];

export function isDeepSeekChatModel(model: string): model is DeepSeekChatModel {
  return (deepseekChatModels as readonly string[]).includes(model);
}

/** Models served on Chat Completions (streaming, reasoning, images). */
const CHAT_COMPLETIONS_MODELS: ReadonlySet<string> = new Set([
  'deepseek-flash',
]);

/**
 * Peak list price, USD per 1M tokens (api-docs.deepseek.com/quick_start/pricing,
 * read 2026-12-19; off-peak is half). Peak is the conservative estimate.
 */
const DEEPSEEK_FLASH_PRICE = { cacheHit: 0.006, cacheMiss: 0.3, output: 1.2 };

/**
 * CurvG stores model cost as Kie credits ($0.005 each) in
 * `provider_millicredits`; DeepSeek cost is converted to the same unit so
 * cost queries stay comparable across providers.
 */
export const USD_PER_COST_CREDIT = 0.005;

export function deepseekCostCredits(usage: {
  prompt_cache_hit_tokens?: number;
  prompt_cache_miss_tokens?: number;
  prompt_tokens?: number;
  completion_tokens?: number;
}): number {
  const hit = usage.prompt_cache_hit_tokens ?? 0;
  const miss =
    usage.prompt_cache_miss_tokens ??
    Math.max(0, (usage.prompt_tokens ?? 0) - hit);
  const usd =
    (hit * DEEPSEEK_FLASH_PRICE.cacheHit +
      miss * DEEPSEEK_FLASH_PRICE.cacheMiss +
      (usage.completion_tokens ?? 0) * DEEPSEEK_FLASH_PRICE.output) /
    1_000_000;
  return usd / USD_PER_COST_CREDIT;
}

/** DeepSeek's thinking levels are low / high / max (2026-08-13 change log). */
function chatEffort(
  effort: ChatCompletionInput['reasoningEffort']
): 'low' | 'high' | 'max' | undefined {
  if (!effort) return undefined;
  if (effort === 'low') return 'low';
  if (effort === 'medium' || effort === 'high') return 'high';
  return 'max';
}

/** One image plus a prompt (the solver's photo reader). */
export interface DeepSeekImageInput {
  model?: DeepSeekChatModel;
  systemPrompt?: string;
  prompt: string;
  /** HTTP(S) URL or an inline `data:image/...;base64,` URL. */
  imageUrl: string;
  maxTokens?: number;
  reasoningEffort?: ChatCompletionInput['reasoningEffort'];
  signal?: AbortSignal;
}

export interface DeepSeekChatProviderConfig {
  apiKey: string;
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
  maxAttempts?: number;
  requestTimeoutMs?: number;
  overallTimeoutMs?: number;
}

function normalizeRootUrl(value: string): string {
  const url = new URL(
    (value || 'https://api.deepseek.com').replace(/\/+$/, '')
  );
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('DeepSeek base URL must use HTTP or HTTPS');
  }
  return url.toString().replace(/\/+$/, '');
}

function messageFrom(data: Record<string, unknown>, fallback: string) {
  const error = data.error;
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object') {
    const message = (error as Record<string, unknown>).message;
    if (typeof message === 'string') return message;
  }
  for (const key of ['msg', 'message', 'detail']) {
    if (typeof data[key] === 'string') return data[key];
  }
  return fallback;
}

function classifyFailure(
  status: number | undefined,
  message: string
): { code: ChatFailureCode; retryable: boolean } {
  const normalized = message.toLowerCase();
  if (
    (status === 400 || status === 404) &&
    /(?:model|模型).*(?:not found|does not exist|unavailable|不存在|不可用)|invalid model|model[_ -]?not[_ -]?found/.test(
      normalized
    )
  ) {
    return { code: 'model_unavailable', retryable: false };
  }
  if (/quota|insufficient.+(balance|credit)|余额|额度不足/.test(normalized)) {
    return { code: 'upstream_quota', retryable: false };
  }
  if (status === 401 || status === 403) {
    return { code: 'upstream_auth', retryable: false };
  }
  if (
    status === 429 ||
    /saturat|capacity|too many requests|rate.?limit/.test(normalized)
  ) {
    return { code: 'upstream_saturated', retryable: true };
  }
  if (status === 408 || /timed?\s*out|timeout/.test(normalized)) {
    return { code: 'upstream_timeout', retryable: true };
  }
  if (status !== undefined && status >= 500) {
    return { code: 'upstream_unavailable', retryable: true };
  }
  if (status !== undefined && status >= 400) {
    return { code: 'upstream_invalid_request', retryable: false };
  }
  return { code: 'invalid_response', retryable: false };
}

function responsesInput(messages: ChatTurn[]) {
  return messages.map((message) => ({
    role: message.role === 'system' ? 'developer' : message.role,
    content: [
      {
        // Strict Responses semantics: assistant turns are model output and
        // must use output_text; everything else is caller input.
        type: message.role === 'assistant' ? 'output_text' : 'input_text',
        text: message.content,
      },
    ],
  }));
}

function parseResponses(data: Record<string, unknown>) {
  if (typeof data.output_text === 'string') return data.output_text.trim();
  const output = Array.isArray(data.output) ? data.output : [];
  return output
    .flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const content = (item as Record<string, unknown>).content;
      if (!Array.isArray(content)) return [];
      return content.flatMap((part) => {
        if (!part || typeof part !== 'object') return [];
        const record = part as Record<string, unknown>;
        return record.type === 'output_text' && typeof record.text === 'string'
          ? [record.text]
          : [];
      });
    })
    .join('')
    .trim();
}

/**
 * DeepSeek documents `reasoning.effort` but not the above-"high" tiers that
 * the KIE codex route accepts. Normalize proactively instead of burning a
 * round trip on a 4xx: "thinking maxed out" on this route is `high`.
 */
function normalizeEffort(
  effort: ChatCompletionInput['reasoningEffort']
): 'low' | 'medium' | 'high' | undefined {
  if (!effort) return undefined;
  return effort === 'xhigh' || effort === 'max' ? 'high' : effort;
}

/**
 * DeepSeek counts chain-of-thought tokens against `max_output_tokens`
 * (usage reports them under output_tokens_details.reasoning_tokens). A
 * caller's stage budget sizes only the visible artifact, so with thinking
 * active the budget must be inflated or nearly every call ends
 * `status: "incomplete"` before the artifact starts — exactly what
 * production telemetry showed on 2026-08-04 (every planning attempt
 * output_truncated in 20-60s). parseResponses reads only output_text items,
 * so the headroom never leaks reasoning into the artifact.
 */
const REASONING_OUTPUT_HEADROOM_TOKENS = 24_000;

export class DeepSeekChatProvider implements ChatProvider {
  readonly name = 'deepseek';
  private readonly apiKey: string;
  private readonly rootUrl: string;
  private readonly fetchImpl: typeof globalThis.fetch;
  private readonly maxAttempts: number;
  private readonly requestTimeoutMs: number;
  private readonly overallTimeoutMs: number;

  constructor(config: DeepSeekChatProviderConfig) {
    if (!config.apiKey.trim()) throw new Error('DeepSeek API key is required');
    this.apiKey = config.apiKey.trim();
    this.rootUrl = normalizeRootUrl(
      config.baseUrl || 'https://api.deepseek.com'
    );
    this.fetchImpl = (config.fetch || globalThis.fetch).bind(globalThis);
    this.maxAttempts = Math.max(1, Math.min(config.maxAttempts ?? 1, 3));
    this.requestTimeoutMs = Math.max(config.requestTimeoutMs ?? 300_000, 1_000);
    this.overallTimeoutMs = Math.max(config.overallTimeoutMs ?? 600_000, 1_000);
  }

  private providerError(
    message: string,
    model: string,
    status?: number,
    cause?: unknown
  ): ChatProviderError {
    const { code, retryable } = classifyFailure(status, message);
    return new ChatProviderError(message, {
      code,
      retryable,
      status,
      provider: this.name,
      model,
      cause,
    });
  }

  private async attempt(
    model: DeepSeekChatModel,
    input: ChatCompletionInput,
    deadlineAt: number
  ): Promise<ChatCompletionResult> {
    const remaining = deadlineAt - Date.now();
    if (remaining <= 0) {
      throw this.providerError(
        'DeepSeek request deadline exceeded',
        model,
        408
      );
    }
    const effort = normalizeEffort(input.reasoningEffort);
    const maxOutputTokens =
      input.maxTokens === undefined
        ? undefined
        : effort
          ? input.maxTokens + REASONING_OUTPUT_HEADROOM_TOKENS
          : input.maxTokens;
    const body: Record<string, unknown> = {
      model,
      input: responsesInput(input.messages),
      stream: false,
      ...(maxOutputTokens === undefined
        ? {}
        : { max_output_tokens: maxOutputTokens }),
      // Ignored by the upstream while thinking is active; harmless otherwise.
      ...(input.temperature === undefined
        ? {}
        : { temperature: input.temperature }),
      ...(effort ? { reasoning: { effort } } : {}),
    };
    const timeoutSignal = AbortSignal.timeout(
      Math.max(1, Math.min(this.requestTimeoutMs, remaining))
    );
    const signal = input.signal
      ? AbortSignal.any([input.signal, timeoutSignal])
      : timeoutSignal;

    let response: Response;
    try {
      response = await this.fetchImpl(`${this.rootUrl}/responses`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(body),
        signal,
      });
    } catch (error) {
      if (input.signal?.aborted) {
        throw new ChatProviderError('DeepSeek request was canceled', {
          code: 'stream_interrupted',
          retryable: false,
          provider: this.name,
          model,
          cause: error,
        });
      }
      const message = error instanceof Error ? error.message : String(error);
      const timedOut =
        (error instanceof Error &&
          (error.name === 'AbortError' || error.name === 'TimeoutError')) ||
        /timed?\s*out|timeout/i.test(message);
      throw this.providerError(
        timedOut
          ? 'DeepSeek request timed out'
          : message || 'DeepSeek request failed',
        model,
        timedOut ? 408 : 503,
        error
      );
    }

    const data = (await response.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    if (!response.ok) {
      throw this.providerError(
        messageFrom(data, `DeepSeek request failed (${response.status})`),
        model,
        response.status
      );
    }
    // Non-streaming Responses objects carry a terminal status field. An
    // in-body `failed` on HTTP 200 is a definitive upstream verdict, not a
    // transport flake: surface it non-retryable so the failover advances to
    // the next vendor instead of burning retries on the same request.
    if (data.status === 'failed') {
      const detail =
        typeof data.error === 'string'
          ? data.error
          : messageFrom(data, 'DeepSeek response failed');
      throw new ChatProviderError(detail, {
        code: 'invalid_response',
        retryable: false,
        status: response.status,
        provider: this.name,
        model,
      });
    }
    if (data.status === 'incomplete') {
      throw new ChatProviderError('DeepSeek response was truncated', {
        code: 'output_truncated',
        retryable: false,
        status: response.status,
        provider: this.name,
        model,
      });
    }

    const content = parseResponses(data);
    if (!content) {
      throw new ChatProviderError('DeepSeek returned an empty response', {
        code: 'empty_response',
        retryable: true,
        status: response.status,
        provider: this.name,
        model,
      });
    }
    return {
      content,
      model: typeof data.model === 'string' ? data.model : model,
      provider: this.name,
    };
  }

  /**
   * One streamed Chat Completions call. `onDelta` gets answer text only;
   * `reasoning_content` goes to `input.onReasoning`. A failure after the
   * first answer delta is never retried (the caller already showed text).
   */
  private async chatAttempt(
    model: string,
    messages: unknown[],
    input: Pick<
      ChatCompletionInput,
      'maxTokens' | 'reasoningEffort' | 'temperature' | 'signal' | 'onReasoning'
    >,
    deadlineAt: number,
    onDelta: (delta: string) => void
  ): Promise<ChatCompletionResult> {
    const remaining = deadlineAt - Date.now();
    if (remaining <= 0) {
      throw this.providerError(
        'DeepSeek request deadline exceeded',
        model,
        408
      );
    }
    const effort = chatEffort(input.reasoningEffort);
    const body: Record<string, unknown> = {
      model,
      messages,
      stream: true,
      stream_options: { include_usage: true },
      ...(input.maxTokens === undefined ? {} : { max_tokens: input.maxTokens }),
      ...(effort ? { reasoning_effort: effort } : {}),
      // Ignored by the upstream while thinking is active; harmless otherwise.
      ...(input.temperature === undefined
        ? {}
        : { temperature: input.temperature }),
    };
    const timeoutSignal = AbortSignal.timeout(
      Math.max(1, Math.min(this.requestTimeoutMs, remaining))
    );
    const signal = input.signal
      ? AbortSignal.any([input.signal, timeoutSignal])
      : timeoutSignal;
    const canceled = (cause: unknown) =>
      new ChatProviderError('DeepSeek request was canceled', {
        code: 'stream_interrupted',
        retryable: false,
        provider: this.name,
        model,
        cause,
      });

    let response: Response;
    try {
      response = await this.fetchImpl(`${this.rootUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(body),
        signal,
      });
    } catch (error) {
      if (input.signal?.aborted) throw canceled(error);
      const message = error instanceof Error ? error.message : String(error);
      const timedOut =
        (error instanceof Error &&
          (error.name === 'AbortError' || error.name === 'TimeoutError')) ||
        /timed?\s*out|timeout/i.test(message);
      throw this.providerError(
        timedOut
          ? 'DeepSeek request timed out'
          : message || 'DeepSeek request failed',
        model,
        timedOut ? 408 : 503,
        error
      );
    }
    if (!response.ok || !response.body) {
      const data = (await response.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      throw this.providerError(
        messageFrom(data, `DeepSeek request failed (${response.status})`),
        model,
        response.ok ? 502 : response.status
      );
    }

    let content = '';
    let finishReason = '';
    let upstreamModel = model;
    let usage: Record<string, number> | undefined;
    let emitted = false;
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    const handleLine = (raw: string) => {
      const line = raw.trim();
      if (!line.startsWith('data:')) return;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') return;
      let event: Record<string, unknown>;
      try {
        event = JSON.parse(data) as Record<string, unknown>;
      } catch {
        return;
      }
      if (event.error) {
        throw this.providerError(
          messageFrom(event, 'DeepSeek stream failed'),
          model,
          502
        );
      }
      if (typeof event.model === 'string') upstreamModel = event.model;
      if (event.usage && typeof event.usage === 'object') {
        usage = event.usage as Record<string, number>;
      }
      const choice = (
        event.choices as Record<string, unknown>[] | undefined
      )?.[0];
      if (!choice) return;
      if (typeof choice.finish_reason === 'string') {
        finishReason = choice.finish_reason;
      }
      const delta = (choice.delta ?? {}) as Record<string, unknown>;
      if (
        typeof delta.reasoning_content === 'string' &&
        delta.reasoning_content
      ) {
        try {
          input.onReasoning?.(delta.reasoning_content);
        } catch {}
      }
      if (typeof delta.content === 'string' && delta.content) {
        content += delta.content;
        emitted = true;
        onDelta(delta.content);
      }
    };
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newline: number;
        while ((newline = buffer.indexOf('\n')) >= 0) {
          handleLine(buffer.slice(0, newline));
          buffer = buffer.slice(newline + 1);
        }
      }
      buffer += decoder.decode();
      if (buffer) handleLine(buffer);
    } catch (error) {
      if (error instanceof ChatProviderError) throw error;
      if (input.signal?.aborted) throw canceled(error);
      throw new ChatProviderError('DeepSeek stream was interrupted', {
        code: 'stream_interrupted',
        retryable: !emitted,
        partialOutput: emitted,
        provider: this.name,
        model,
        cause: error,
      });
    }

    if (finishReason === 'length') {
      throw new ChatProviderError('DeepSeek response was truncated', {
        code: 'output_truncated',
        retryable: false,
        partialOutput: emitted,
        provider: this.name,
        model,
      });
    }
    if (!content.trim()) {
      throw new ChatProviderError('DeepSeek returned an empty response', {
        code: 'empty_response',
        retryable: true,
        provider: this.name,
        model,
      });
    }
    return {
      content,
      model: upstreamModel,
      provider: this.name,
      diagnostic: { finishReason, outputChars: content.length },
      usage: usage
        ? {
            inputTokens: usage.prompt_tokens,
            outputTokens: usage.completion_tokens,
            providerCredits: deepseekCostCredits(usage),
          }
        : undefined,
    };
  }

  /** Retries a failed call only while no answer text has been shown. */
  private async chatWithRetry(
    model: string,
    messages: unknown[],
    input: Pick<
      ChatCompletionInput,
      | 'maxTokens'
      | 'reasoningEffort'
      | 'temperature'
      | 'signal'
      | 'onReasoning'
      | 'deadlineAt'
    >,
    onDelta: (delta: string) => void
  ): Promise<ChatCompletionResult> {
    const deadlineAt = input.deadlineAt ?? Date.now() + this.overallTimeoutMs;
    let lastError: ChatProviderError | undefined;
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      let emitted = false;
      try {
        return await this.chatAttempt(
          model,
          messages,
          input,
          deadlineAt,
          (d) => {
            emitted = true;
            onDelta(d);
          }
        );
      } catch (error) {
        lastError =
          error instanceof ChatProviderError
            ? error
            : this.providerError(String(error), model, 503, error);
        if (
          emitted ||
          input.signal?.aborted ||
          !lastError.retryable ||
          attempt === this.maxAttempts
        ) {
          throw lastError;
        }
        const delay = Math.min(250 * 2 ** (attempt - 1), 1_000);
        if (Date.now() + delay >= deadlineAt) throw lastError;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
    throw lastError!;
  }

  private assertModel(model: string): asserts model is DeepSeekChatModel {
    if (!isDeepSeekChatModel(model)) {
      throw new ChatProviderError('DeepSeek chat model is not allowlisted', {
        code: 'model_unavailable',
        retryable: false,
        provider: this.name,
        model,
      });
    }
  }

  async stream(
    input: ChatCompletionInput,
    onDelta: (delta: string) => void
  ): Promise<ChatCompletionResult> {
    this.assertModel(input.model);
    if (!CHAT_COMPLETIONS_MODELS.has(input.model)) {
      const result = await this.complete(input);
      onDelta(result.content);
      return result;
    }
    return this.chatWithRetry(input.model, input.messages, input, onDelta);
  }

  /** One image plus a prompt; non-streaming for the caller. */
  async completeWithImage(
    input: DeepSeekImageInput
  ): Promise<ChatCompletionResult> {
    const model = input.model ?? 'deepseek-flash';
    this.assertModel(model);
    const imageUrl = input.imageUrl.trim();
    if (!/^(https?:|data:image\/)/i.test(imageUrl)) {
      throw new Error('DeepSeek image must be an HTTP(S) or data:image URL');
    }
    const messages = [
      ...(input.systemPrompt
        ? [{ role: 'system', content: input.systemPrompt }]
        : []),
      {
        role: 'user',
        content: [
          { type: 'text', text: input.prompt },
          { type: 'image_url', image_url: { url: imageUrl } },
        ],
      },
    ];
    return this.chatWithRetry(model, messages, input, () => undefined);
  }

  async complete(input: ChatCompletionInput): Promise<ChatCompletionResult> {
    this.assertModel(input.model);
    if (CHAT_COMPLETIONS_MODELS.has(input.model)) {
      return this.chatWithRetry(
        input.model,
        input.messages,
        input,
        () => undefined
      );
    }
    const deadlineAt = input.deadlineAt ?? Date.now() + this.overallTimeoutMs;
    let lastError: ChatProviderError | undefined;
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      try {
        return await this.attempt(input.model, input, deadlineAt);
      } catch (error) {
        lastError =
          error instanceof ChatProviderError
            ? error
            : this.providerError(String(error), input.model, 503, error);
        if (!lastError.retryable || attempt === this.maxAttempts)
          throw lastError;
        const delay = Math.min(250 * 2 ** (attempt - 1), 1_000);
        if (Date.now() + delay >= deadlineAt) throw lastError;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
    throw lastError!;
  }
}
