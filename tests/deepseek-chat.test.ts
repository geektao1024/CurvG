import assert from 'node:assert/strict';
import test from 'node:test';

import { ChatProviderError } from '../src/core/ai/chat';
import {
  deepseekChatModels,
  DeepSeekChatProvider,
} from '../src/core/ai/deepseek-chat';

function successResponse(payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function providerWith(
  fetchImpl: typeof globalThis.fetch,
  overrides: Partial<ConstructorParameters<typeof DeepSeekChatProvider>[0]> = {}
) {
  return new DeepSeekChatProvider({
    apiKey: 'test-deepseek-key',
    fetch: fetchImpl,
    maxAttempts: 1,
    ...overrides,
  });
}

const input = {
  model: 'deepseek-v4-flash',
  messages: [
    { role: 'system' as const, content: 'Only the artifact.' },
    { role: 'user' as const, content: 'Hi' },
  ],
};

test('the DeepSeek allowlist holds the solver model and the legacy one', () => {
  assert.deepEqual(deepseekChatModels, ['deepseek-flash', 'deepseek-v4-flash']);
});

function sseResponse(events: unknown[]) {
  const body = events
    .map((e) => `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`)
    .join('');
  return new Response(body, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  });
}

const chunk = (delta: Record<string, unknown>, extra = {}) => ({
  model: 'deepseek-flash',
  choices: [{ index: 0, delta, ...extra }],
});

test('deepseek-flash streams over /chat/completions: reasoning and answer split', async () => {
  let requestUrl = '';
  let body: Record<string, unknown> = {};
  const provider = providerWith((async (url, init) => {
    requestUrl = String(url);
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return sseResponse([
      chunk({ reasoning_content: 'Factor ' }),
      chunk({ reasoning_content: 'first.' }),
      chunk({ content: 'x = ' }),
      chunk({ content: '2' }, { finish_reason: 'stop' }),
      {
        choices: [],
        usage: {
          prompt_tokens: 1000,
          prompt_cache_hit_tokens: 0,
          prompt_cache_miss_tokens: 1000,
          completion_tokens: 500,
        },
      },
      '[DONE]',
    ]);
  }) as typeof globalThis.fetch);

  const reasoning: string[] = [];
  const deltas: string[] = [];
  const result = await provider.stream(
    {
      model: 'deepseek-flash',
      messages: [{ role: 'user', content: 'Solve x^2 = 4' }],
      reasoningEffort: 'low',
      maxTokens: 4000,
      onReasoning: (d) => reasoning.push(d),
    },
    (d) => deltas.push(d)
  );

  assert.equal(requestUrl, 'https://api.deepseek.com/chat/completions');
  assert.equal(body.model, 'deepseek-flash');
  assert.equal(body.stream, true);
  assert.equal(body.reasoning_effort, 'low');
  assert.equal(body.max_tokens, 4000);
  assert.deepEqual(reasoning, ['Factor ', 'first.']);
  assert.deepEqual(deltas, ['x = ', '2']);
  assert.equal(result.content, 'x = 2');
  // 1000 miss tokens at $0.3/M + 500 output at $1.2/M = $0.0009 = 0.18 credits.
  assert.ok(Math.abs((result.usage?.providerCredits ?? 0) - 0.18) < 1e-9);
});

test('medium and high map to DeepSeek high; xhigh and max map to max', async () => {
  const efforts: unknown[] = [];
  const provider = providerWith((async (_url, init) => {
    efforts.push(
      (JSON.parse(String(init?.body)) as Record<string, unknown>)
        .reasoning_effort
    );
    return sseResponse([chunk({ content: 'ok' }, { finish_reason: 'stop' })]);
  }) as typeof globalThis.fetch);
  for (const reasoningEffort of ['medium', 'high', 'xhigh', 'max'] as const) {
    await provider.complete({
      model: 'deepseek-flash',
      messages: [{ role: 'user', content: 'hi' }],
      reasoningEffort,
    });
  }
  assert.deepEqual(efforts, ['high', 'high', 'max', 'max']);
});

test('finish_reason length on chat completions is output_truncated', async () => {
  const provider = providerWith((async () =>
    sseResponse([
      chunk({ content: 'partial' }, { finish_reason: 'length' }),
    ])) as typeof globalThis.fetch);
  await assert.rejects(
    provider.complete({
      model: 'deepseek-flash',
      messages: [{ role: 'user', content: 'hi' }],
    }),
    (error: unknown) =>
      error instanceof ChatProviderError && error.code === 'output_truncated'
  );
});

test('a stream that dies before any answer text is retried', async () => {
  let calls = 0;
  const provider = providerWith(
    (async () => {
      calls += 1;
      if (calls === 1) {
        const stream = new ReadableStream({
          start(controller) {
            controller.error(new Error('socket hang up'));
          },
        });
        return new Response(stream, { status: 200 });
      }
      return sseResponse([chunk({ content: 'ok' }, { finish_reason: 'stop' })]);
    }) as typeof globalThis.fetch,
    { maxAttempts: 2 }
  );
  const result = await provider.stream(
    { model: 'deepseek-flash', messages: [{ role: 'user', content: 'hi' }] },
    () => undefined
  );
  assert.equal(calls, 2);
  assert.equal(result.content, 'ok');
});

test('photos go to deepseek-flash as an image_url content part', async () => {
  let body: Record<string, unknown> = {};
  const provider = providerWith((async (_url, init) => {
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return sseResponse([
      chunk({ content: '1. x+1=2' }, { finish_reason: 'stop' }),
    ]);
  }) as typeof globalThis.fetch);
  const result = await provider.completeWithImage({
    prompt: 'Read the problems.',
    imageUrl: 'data:image/png;base64,AAAA',
    reasoningEffort: 'low',
  });
  assert.equal(result.content, '1. x+1=2');
  assert.equal(body.model, 'deepseek-flash');
  const messages = body.messages as { content: unknown }[];
  assert.deepEqual(messages[0].content, [
    { type: 'text', text: 'Read the problems.' },
    { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } },
  ]);
});

test('requests hit /responses with the documented body shape', async () => {
  let requestUrl = '';
  let requestBody: Record<string, unknown> | undefined;
  let authorization = '';
  const provider = providerWith((async (url, init) => {
    requestUrl = String(url);
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    authorization = new Headers(init?.headers).get('authorization') || '';
    return successResponse({
      status: 'completed',
      model: 'deepseek-v4-flash',
      output_text: 'DeepSeek OK',
    });
  }) as typeof globalThis.fetch);

  const result = await provider.complete({
    ...input,
    messages: [
      ...input.messages,
      { role: 'assistant' as const, content: '{"draft":1}' },
      { role: 'user' as const, content: 'Fix it' },
    ],
    maxTokens: 9_000,
    temperature: 0.1,
    reasoningEffort: 'high',
  });

  assert.equal(requestUrl, 'https://api.deepseek.com/responses');
  assert.equal(authorization, 'Bearer test-deepseek-key');
  assert.equal(requestBody?.model, 'deepseek-v4-flash');
  assert.equal(requestBody?.stream, false);
  // Thinking is active, so the stage budget gains the reasoning headroom —
  // DeepSeek counts chain-of-thought against max_output_tokens.
  assert.equal(requestBody?.max_output_tokens, 9_000 + 24_000);
  assert.deepEqual(requestBody?.reasoning, { effort: 'high' });
  const items = requestBody?.input as Array<Record<string, unknown>>;
  assert.deepEqual(
    items.map((item) => item.role),
    ['developer', 'user', 'assistant', 'user']
  );
  // Assistant turns are model output; every other turn is caller input.
  assert.deepEqual(
    items.map(
      (item) =>
        (item.content as Array<Record<string, unknown>>)[0].type as string
    ),
    ['input_text', 'input_text', 'output_text', 'input_text']
  );
  assert.equal(result.content, 'DeepSeek OK');
  assert.equal(result.provider, 'deepseek');
});

test('above-high reasoning tiers are normalized before the request', async () => {
  const efforts: unknown[] = [];
  const provider = providerWith((async (_url, init) => {
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    efforts.push(
      (body.reasoning as Record<string, unknown> | undefined)?.effort
    );
    return successResponse({ status: 'completed', output_text: 'OK' });
  }) as typeof globalThis.fetch);

  await provider.complete({ ...input, reasoningEffort: 'max' });
  await provider.complete({ ...input, reasoningEffort: 'xhigh' });
  await provider.complete({ ...input, reasoningEffort: 'medium' });
  await provider.complete({ ...input });

  assert.deepEqual(efforts, ['high', 'high', 'medium', undefined]);
});

test('models outside the allowlist fail closed', async () => {
  const provider = providerWith((async () =>
    successResponse({ output_text: 'never' })) as typeof globalThis.fetch);

  await assert.rejects(
    provider.complete({ ...input, model: 'deepseek-v4-pro' }),
    (error: unknown) =>
      error instanceof ChatProviderError &&
      error.code === 'model_unavailable' &&
      error.retryable === false
  );
});

test('an in-body failed status is a non-retryable upstream verdict', async () => {
  const provider = providerWith((async () =>
    successResponse({
      status: 'failed',
      error: { message: 'content rejected' },
    })) as typeof globalThis.fetch);

  await assert.rejects(
    provider.complete(input),
    (error: unknown) =>
      error instanceof ChatProviderError &&
      error.code === 'invalid_response' &&
      error.retryable === false &&
      error.message === 'content rejected'
  );
});

test('a truncated response maps to output_truncated', async () => {
  const provider = providerWith((async () =>
    successResponse({
      status: 'incomplete',
      output_text: 'partial…',
    })) as typeof globalThis.fetch);

  await assert.rejects(
    provider.complete(input),
    (error: unknown) =>
      error instanceof ChatProviderError &&
      error.code === 'output_truncated' &&
      error.retryable === false
  );
});

test('HTTP errors classify by status: 429 retryable, 401 terminal', async () => {
  const saturated = providerWith(
    (async () =>
      new Response(
        JSON.stringify({ error: { message: 'Rate limit reached' } }),
        {
          status: 429,
        }
      )) as typeof globalThis.fetch
  );
  await assert.rejects(
    saturated.complete(input),
    (error: unknown) =>
      error instanceof ChatProviderError &&
      error.code === 'upstream_saturated' &&
      error.retryable === true
  );

  const unauthorized = providerWith(
    (async () =>
      new Response(JSON.stringify({ error: { message: 'invalid api key' } }), {
        status: 401,
      })) as typeof globalThis.fetch
  );
  await assert.rejects(
    unauthorized.complete(input),
    (error: unknown) =>
      error instanceof ChatProviderError &&
      error.code === 'upstream_auth' &&
      error.retryable === false
  );
});

test('an aborted caller signal is not misreported as a timeout', async () => {
  const controller = new AbortController();
  const provider = providerWith((async (_url, init) => {
    controller.abort();
    throw Object.assign(new Error('The operation was aborted'), {
      name: 'AbortError',
      signal: init?.signal,
    });
  }) as typeof globalThis.fetch);

  await assert.rejects(
    provider.complete({ ...input, signal: controller.signal }),
    (error: unknown) =>
      error instanceof ChatProviderError &&
      error.code === 'stream_interrupted' &&
      error.retryable === false
  );
});

test('empty output is retryable so the failover can advance', async () => {
  const provider = providerWith((async () =>
    successResponse({
      status: 'completed',
      output: [],
    })) as typeof globalThis.fetch);

  await assert.rejects(
    provider.complete(input),
    (error: unknown) =>
      error instanceof ChatProviderError &&
      error.code === 'empty_response' &&
      error.retryable === true
  );
});

test('a custom base URL keeps its path and gains /responses', async () => {
  let requestUrl = '';
  const provider = providerWith(
    (async (url) => {
      requestUrl = String(url);
      return successResponse({ status: 'completed', output_text: 'OK' });
    }) as typeof globalThis.fetch,
    { baseUrl: 'https://proxy.example.com/deepseek/' }
  );

  await provider.complete(input);
  assert.equal(requestUrl, 'https://proxy.example.com/deepseek/responses');
});

test('without thinking the stage budget passes through untouched', async () => {
  const budgets: unknown[] = [];
  const provider = providerWith((async (_url, init) => {
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    budgets.push(body.max_output_tokens);
    return successResponse({ status: 'completed', output_text: 'OK' });
  }) as typeof globalThis.fetch);

  await provider.complete({ ...input, maxTokens: 2_400 });
  await provider.complete({
    ...input,
    maxTokens: 2_400,
    reasoningEffort: 'high',
  });

  assert.deepEqual(budgets, [2_400, 26_400]);
});
