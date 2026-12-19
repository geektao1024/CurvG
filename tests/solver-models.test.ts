import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ChatProviderError,
  type ChatCompletionInput,
  type ChatCompletionResult,
  type ChatProvider,
} from '../src/core/ai/chat';
import {
  failureCode,
  SolverFallbackProvider,
  solverTargets,
} from '../src/core/ai/solver-models';

const timeouts = { requestTimeoutMs: 1_000, overallTimeoutMs: 2_000 };

test('DeepSeek leads every solver path, Kie follows', () => {
  const configs = { deepseek_api_key: 'ds', kie_api_key: 'kie' };
  const solve = solverTargets(configs, 'solve', timeouts);
  assert.deepEqual(
    solve.map((t) => [t.provider.name, t.model, t.reasoningEffort]),
    [
      ['deepseek', 'deepseek-flash', 'low'],
      ['kie', 'gpt-6-1-sol', 'low'],
    ]
  );
  const practice = solverTargets(configs, 'practice', timeouts);
  assert.deepEqual(
    practice.map((t) => [t.model, t.reasoningEffort]),
    [
      ['deepseek-flash', 'low'],
      ['gpt-5-2', 'medium'],
    ]
  );
});

test('a Kie model in solver_model puts Kie first (outage switch)', () => {
  const targets = solverTargets(
    { deepseek_api_key: 'ds', kie_api_key: 'kie', solver_model: 'gpt-5-2' },
    'solve',
    timeouts
  );
  assert.deepEqual(
    targets.map((t) => [t.provider.name, t.model]),
    [
      ['kie', 'gpt-5-2'],
      ['deepseek', 'deepseek-flash'],
    ]
  );
});

test('a single key gives a single target; none gives none', () => {
  assert.deepEqual(
    solverTargets({ kie_api_key: 'kie' }, 'match', timeouts).map(
      (t) => t.model
    ),
    ['gpt-6-1-sol']
  );
  assert.deepEqual(solverTargets({}, 'solve', timeouts), []);
});

function fakeProvider(
  name: string,
  behave: (
    input: ChatCompletionInput,
    onDelta: (d: string) => void
  ) => Promise<ChatCompletionResult>
): ChatProvider & { calls: ChatCompletionInput[] } {
  const calls: ChatCompletionInput[] = [];
  return {
    name,
    calls,
    complete: (input) => {
      calls.push(input);
      return behave(input, () => undefined);
    },
    stream: (input, onDelta) => {
      calls.push(input);
      return behave(input, onDelta);
    },
  };
}

const down = (provider: string) =>
  new ChatProviderError('upstream 500', {
    code: 'upstream_unavailable',
    retryable: true,
    provider,
  });

test('a target that fails before any text hands over to the next', async () => {
  const first = fakeProvider('deepseek', async () => {
    throw down('deepseek');
  });
  const second = fakeProvider('kie', async (input, onDelta) => {
    onDelta('x = 2');
    return { content: 'x = 2', model: input.model, provider: 'kie' };
  });
  const handovers: string[] = [];
  const provider = new SolverFallbackProvider(
    [
      { provider: first, model: 'deepseek-flash', reasoningEffort: 'low' },
      { provider: second, model: 'gpt-6-1-sol', reasoningEffort: 'low' },
    ],
    ({ from, to }) => handovers.push(`${from} -> ${to}`)
  );
  const deltas: string[] = [];
  const result = await provider.stream(
    {
      model: 'ignored',
      reasoningEffort: 'high',
      messages: [{ role: 'user', content: 'x^2 = 4' }],
    },
    (d) => deltas.push(d)
  );
  assert.equal(result.content, 'x = 2');
  assert.deepEqual(deltas, ['x = 2']);
  assert.equal(first.calls[0].model, 'deepseek-flash');
  assert.equal(second.calls[0].model, 'gpt-6-1-sol');
  assert.equal(second.calls[0].reasoningEffort, 'low');
  assert.deepEqual(handovers, ['deepseek/deepseek-flash -> kie/gpt-6-1-sol']);
});

test('once answer text is on screen a failure is final', async () => {
  const first = fakeProvider('deepseek', async (_input, onDelta) => {
    onDelta('x = ');
    throw down('deepseek');
  });
  const second = fakeProvider('kie', async (input) => ({
    content: 'never',
    model: input.model,
    provider: 'kie',
  }));
  const provider = new SolverFallbackProvider([
    { provider: first, model: 'deepseek-flash', reasoningEffort: 'low' },
    { provider: second, model: 'gpt-6-1-sol', reasoningEffort: 'low' },
  ]);
  await assert.rejects(
    provider.stream(
      { model: 'm', messages: [{ role: 'user', content: 'q' }] },
      () => undefined
    ),
    (error: unknown) => failureCode(error) === 'upstream_unavailable'
  );
  assert.equal(second.calls.length, 0);
});

test('a canceled request does not fall back', async () => {
  const controller = new AbortController();
  const first = fakeProvider('deepseek', async () => {
    controller.abort();
    throw down('deepseek');
  });
  const second = fakeProvider('kie', async (input) => ({
    content: 'never',
    model: input.model,
    provider: 'kie',
  }));
  const provider = new SolverFallbackProvider([
    { provider: first, model: 'deepseek-flash', reasoningEffort: 'low' },
    { provider: second, model: 'gpt-6-1-sol', reasoningEffort: 'low' },
  ]);
  await assert.rejects(
    provider.complete({
      model: 'm',
      messages: [{ role: 'user', content: 'q' }],
      signal: controller.signal,
    })
  );
  assert.equal(second.calls.length, 0);
});
