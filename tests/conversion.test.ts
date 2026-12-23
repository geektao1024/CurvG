import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { CALCULATORS } from '../src/content/calculators';
import { CURVES, defaultValues } from '../src/content/curves';
import { curveVideoTemplate } from '../src/content/curves/video';
import { getLab, labVideoHref, publicLabs } from '../src/content/labs';
import {
  CALCULATOR_EXAMS,
  calculatorPractice,
  CURVE_EXAMS,
  curvePractice,
  LAB_EXAMS,
  labPractice,
  unitCirclePractice,
} from '../src/content/practice-links';
import type { ChatProvider } from '../src/core/ai/chat';
import { alertEmail, shouldAlert } from '../src/lib/failure-alert';
import {
  clearPending,
  PENDING_MAX_AGE_MS,
  pendingReturnTo,
  savePending,
  takePending,
} from '../src/lib/pending-action';
import { asksForVideo } from '../src/lib/solver/video-request';
import { matchVideoForProblem } from '../src/modules/animations/template-match';

// ------------------------------------------------ what sign-in picks up again

const memory = new Map<string, string>();
beforeEach(() => {
  memory.clear();
  (globalThis as any).window = {
    localStorage: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => void memory.set(key, value),
      removeItem: (key: string) => void memory.delete(key),
    },
  };
});
afterEach(() => {
  delete (globalThis as any).window;
});

test('a saved action is used once, by its own page, while fresh', () => {
  savePending({ kind: 'question', question: '2x = 4' }, '/solve?t=1', 1_000);
  assert.equal(pendingReturnTo(1_000), '/solve?t=1');
  // The studio does not take the solver's question.
  assert.equal(takePending('render', 1_000), undefined);
  assert.deepEqual(takePending('question', 2_000), {
    kind: 'question',
    question: '2x = 4',
  });
  assert.equal(takePending('question', 2_000), undefined);
});

test('a stale, cleared or broken saved action does nothing', () => {
  savePending({ kind: 'checkout', plan: 'weekly' }, '/pricing', 0);
  assert.equal(pendingReturnTo(PENDING_MAX_AGE_MS + 1), undefined);
  assert.equal(takePending('checkout', PENDING_MAX_AGE_MS + 1), undefined);
  savePending({ kind: 'checkout', plan: 'weekly' }, undefined, 0);
  clearPending();
  assert.equal(takePending('checkout', 1), undefined);
  memory.set('curvg.pending', '{not json');
  assert.equal(takePending('checkout', 1), undefined);
  assert.equal(memory.size, 0);
});

// ------------------------------------------------------------ failure alerts

test('alerts need more than bad luck', () => {
  assert.equal(shouldAlert('solve', { failures: 1, successes: 0 }), false);
  assert.equal(shouldAlert('solve', { failures: 2, successes: 0 }), true);
  assert.equal(shouldAlert('solve', { failures: 2, successes: 40 }), false);
  assert.equal(shouldAlert('render', { failures: 1, successes: 60 }), true);
  assert.equal(shouldAlert('fallback', { failures: 0, successes: 0 }), false);
});

test('the alert email says what failed and what to check', () => {
  const mail = alertEmail({
    area: 'solve',
    failures: 5,
    successes: 1,
    codes: [['provider_402', 5]],
    appName: 'CurvG',
  });
  assert.match(mail.subject, /解题.*5\/6/);
  assert.match(mail.text, /provider_402 × 5/);
  assert.match(mail.text, /DeepSeek 余额/);
});

// ------------------------------------------- does this text ask for a video?

test('requests for a video are told from math problems', () => {
  for (const text of [
    'make an animation of the unit circle',
    'Create a short video explaining derivatives',
    'animate y = sin(x)',
    'manim code for a parabola',
    '帮我做一个讲解导数的视频',
    '生成傅里叶级数动画',
    'создай анимацию производной',
    'haz un video de la parábola',
  ])
    assert.equal(asksForVideo(text), true, text);
  for (const text of [
    'x^2 - 5x + 6 = 0',
    'A video game costs $40 and is on sale for 25% off. What is the price?',
    'An animated film sold 300 tickets on Friday and 450 on Saturday.',
    'Make y the subject of 2x + 3y = 6',
    '一个视频网站有 300 个会员，每人每月 20 元，一年收入多少？',
    'Draw the graph of y = 2x + 1',
  ])
    assert.equal(asksForVideo(text), false, text);
});

// -------------------------------------------- the film under a solved problem

const replies = (...contents: string[]): ChatProvider =>
  ({
    name: 'scripted',
    complete: async () => ({ content: contents.shift() ?? '' }),
  }) as unknown as ChatProvider;

const matchProblem = (reply: Record<string, unknown>) =>
  matchVideoForProblem({
    provider: replies(JSON.stringify(reply)),
    model: 'm',
    problem: 'x^2 - 5x + 6 = 0',
    locale: 'en',
  });

test('a solved problem gets the film with its own numbers', async () => {
  const video = await matchProblem({
    templateId: 'quadratic-function',
    params: { a: 1, b: -5, c: 6 },
    confidence: 'high',
    reason: 'See the parabola cross the x-axis at x = 2 and x = 3.',
  });
  assert.equal(video?.templateId, 'quadratic-function');
  assert.equal(video?.params.b, -5);
  assert.match(video?.note ?? '', /x = 2/);
});

test('no film rather than a stand-in', async () => {
  // Nothing fits.
  assert.equal(
    await matchProblem({ templateId: null, params: {}, reason: 'none' }),
    null
  );
  // Unsure.
  assert.equal(
    await matchProblem({
      templateId: 'quadratic-function',
      params: { a: 1, b: -5, c: 6 },
      confidence: 'low',
      reason: '',
    }),
    null
  );
  // The function was left out: the template's default is not this problem.
  assert.equal(
    await matchProblem({
      templateId: 'derivative-tangent',
      params: { a: 1 },
      confidence: 'high',
      reason: '',
    }),
    null
  );
});

// ------------------------------------------------- learn pages: next steps

test('a lab offers its video only when a template films it', () => {
  for (const lab of publicLabs()) {
    const href = labVideoHref(lab);
    if (href) assert.match(href, /^\/creator\?template=/, lab.slug);
  }
  assert.ok(labVideoHref(getLab('riemann-sum-area')!));
  assert.equal(labVideoHref(getLab('normal-distribution')!), undefined);
  assert.ok(
    CURVES.some(
      (curve) => !curveVideoTemplate(curve.slug, defaultValues(curve))
    )
  );
});

test('practice links point at real labs, curves, calculators and units', () => {
  for (const slug of Object.keys(LAB_EXAMS)) {
    assert.ok(getLab(slug), slug);
    assert.ok(labPractice(slug), slug);
  }
  for (const slug of Object.keys(CALCULATOR_EXAMS)) {
    assert.ok(
      CALCULATORS.some((calculator) => calculator.slug === slug),
      slug
    );
    assert.ok(calculatorPractice(slug), slug);
  }
  for (const category of Object.keys(CURVE_EXAMS))
    assert.ok(curvePractice(category as never), category);
  assert.equal(unitCirclePractice()?.href, '/practice-tests/ap-precalculus');
  assert.equal(labPractice('pythagorean-theorem-rearrangement'), undefined);
});

test('a saved return address never leaves the site', () => {
  const action = { kind: 'question', question: 'x' } as const;
  savePending(action, '/solve?q=x');
  assert.equal(pendingReturnTo(), '/solve?q=x');
  for (const bad of ['//evil.example', 'https://evil.example']) {
    savePending(action, bad);
    assert.equal(pendingReturnTo(), undefined, bad);
  }
});
