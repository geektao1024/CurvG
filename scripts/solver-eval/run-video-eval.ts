/**
 * Video-card evaluation (docs/SOLVER_PLAN.md §3): which film, if any, the
 * matcher offers under a solved problem. A wrong card is worse than none, so
 * the null cases matter as much as the hits.
 *
 * Usage:
 *   DEEPSEEK_API_KEY=... node --import tsx scripts/solver-eval/run-video-eval.ts
 *
 * The key also comes from the local database's `deepseek_api_key` row when
 * the variable is unset (never printed).
 */
import { DatabaseSync } from 'node:sqlite';

import { DeepSeekChatProvider } from '../../src/core/ai/deepseek-chat';
import { SOLVER_PRIMARY_MODEL } from '../../src/core/ai/solver-models';
import { matchVideoForProblem } from '../../src/modules/animations/template-match';

type Case = {
  problem: string;
  previous?: string;
  /** Accepted template ids; null when no card is the right answer. */
  want: (string | null)[];
  locale?: 'en' | 'zh';
  /** Parameters that must come out exactly. */
  params?: Record<string, string | number>;
};

const CASES: Case[] = [
  {
    problem: 'x^2 - 5x + 6= 0',
    want: ['quadratic-function'],
    params: { a: 1, b: -5, c: 6 },
  },
  {
    problem: 'Solve 2x^2 + 3x = 5',
    want: ['quadratic-function'],
    params: { a: 2, b: 3, c: -5 },
  },
  {
    problem: 'vertex of y = x^2 - 4x + 1',
    want: ['quadratic-function'],
    params: { a: 1, b: -4, c: 1 },
  },
  {
    problem: '解方程 x² − 5x + 6 = 0',
    want: ['quadratic-function'],
    locale: 'zh',
  },
  { problem: 'integrate 1/(x ln x) from 1 to 2', want: [null] },
  {
    problem: 'integrate x^2 from 0 to 3',
    want: ['integral-accumulation', 'riemann-sum'],
  },
  {
    problem: 'Derivative of x^3 - 3x at x = 2',
    want: ['derivative-tangent'],
  },
  {
    problem: 'Differentiate y = x³ - 6x² + 9x + 5 and explain every rule',
    want: ['derivative-tangent', 'function-graph'],
  },
  { problem: 'graph of the y=sin(sinh(x))', want: ['function-graph'] },
  {
    problem: 'Sketch y = 2 sin(3x) + 1',
    want: ['function-graph', 'function-transform'],
  },
  {
    problem: 'F (x)＝lg（ 1－2x）／（1＋2x）的所有信息',
    want: ['function-graph', null],
    locale: 'zh',
  },
  {
    problem: '逻辑斯谛分布函数曲线',
    want: ['function-graph', null],
    locale: 'zh',
  },
  {
    problem: 'Taylor series of e^x around 0 up to degree 5',
    want: ['taylor-series'],
  },
  {
    problem: 'Transform the unit square by the matrix [[2, 1], [0, 1]]',
    want: ['linear-transformation'],
  },
  {
    problem: 'Graph r = 1 + cos(theta) in polar coordinates',
    want: ['polar-curve'],
  },
  { problem: 'What is sin(5π/6)?', want: ['unit-circle-trig', null] },
  { problem: 'z(t) = ∑ cₖ eⁱᵏᵗ', want: ['fourier-series', null] },
  {
    problem: 'Find the area between y = 2x and y = x²',
    want: [null],
  },
  { problem: 'Solve the system x + y = 5, 2x - y = 1', want: [null] },
  { problem: '3/4 + 5/6', want: [null] },
  { problem: 'Find the integral of 89', want: [null, 'integral-accumulation'] },
  { problem: 'sinalpha= -12/13', want: [null, 'unit-circle-trig'] },
  { problem: 'y^2=x^3-x+1', want: [null] },
  { problem: 'i need a circle graph', want: [null, 'parametric-curve'] },
  {
    problem:
      'The curve F (x, y) = (x^2y − xy^2). Determine the value of F_y (3, 2)',
    want: [null],
  },
  {
    problem:
      'Three points are located at the vertices of an equilateral triangle whose side equals a. They all start moving simultaneously with velocity v. How soon will the points converge?',
    want: [null],
  },
  {
    problem:
      'A ladder 10 ft long rests against a wall. The bottom slides away at 1 ft/s. How fast is the top sliding down when the bottom is 6 ft away?',
    want: [null],
  },
  {
    problem: 'What is the probability of rolling two sixes in a row?',
    want: [null],
  },
  { problem: 'Prove that sqrt(2) is irrational', want: [null] },
  { problem: 'next', want: [null] },
  {
    problem: 'why is it positive there?',
    previous: 'Solve x^2 - 5x + 6 = 0',
    want: [null, 'quadratic-function'],
  },
  { problem: 'Factor 360 into primes', want: [null] },
  { problem: 'Simplify (x^2 - 9)/(x + 3)', want: [null, 'function-graph'] },
  {
    problem: 'Limit of sin(x)/x as x goes to 0',
    want: [null, 'function-graph'],
  },
  {
    problem:
      'Қазақ тілінде «Интеграл» тақырыбына арналған қысқа оқу анимациясын жаса. Анықталған интеграл ∫₀³ x² dx, парабола, аудан, Риман қосындысы 3 → 6 → 12 → 30',
    want: ['riemann-sum', 'integral-accumulation'],
  },
  { problem: 'Make a video explaining the chain rule', want: [null] },
  { problem: 'Make a video of the unit circle', want: ['unit-circle-trig'] },
  { problem: 'log base 2 of 32', want: [null] },
  {
    problem: 'Solve sin(x) = 1/2 on [0, 2π]',
    want: ['unit-circle-trig', 'function-graph', null],
  },
  {
    problem: 'Tangent line to y = ln(x) at x = 1',
    want: ['derivative-tangent'],
  },
];

function deepseekKey(): string {
  if (process.env.DEEPSEEK_API_KEY) return process.env.DEEPSEEK_API_KEY;
  const row = new DatabaseSync('data/local.db', { readOnly: true })
    .prepare("select value from config where name = 'deepseek_api_key'")
    .get() as { value?: string } | undefined;
  if (!row?.value) throw new Error('No DeepSeek key');
  return row.value;
}

async function main() {
  const provider = new DeepSeekChatProvider({
    apiKey: deepseekKey(),
    maxAttempts: 2,
    requestTimeoutMs: 30_000,
    overallTimeoutMs: 45_000,
  });
  const times: number[] = [];
  let right = 0;
  let next = 0;
  const only = process.env.ONLY ? Number(process.env.ONLY) : undefined;
  const cases = only === undefined ? CASES : [CASES[only]];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (next < cases.length) {
        const item = cases[next++];
        const started = Date.now();
        let line = '';
        let ok = false;
        try {
          const video = await matchVideoForProblem({
            provider,
            model: SOLVER_PRIMARY_MODEL,
            problem: item.problem,
            previous: item.previous,
            locale: item.locale ?? 'en',
          });
          ok =
            item.want.includes(video?.templateId ?? null) &&
            (!video ||
              Object.entries(item.params ?? {}).every(
                ([key, value]) => String(video.params[key]) === String(value)
              ));
          line = video
            ? `${video.templateId} ${JSON.stringify(video.params)} | ${video.note}`
            : 'no card';
        } catch (error) {
          line = `ERROR ${error instanceof Error ? error.message : error}`;
        }
        const ms = Date.now() - started;
        times.push(ms);
        if (ok) right += 1;
        console.log(
          `${ok ? 'ok  ' : 'MISS'} ${(ms / 1000).toFixed(1)}s  ${item.problem.slice(0, 60)}  ->  ${line}`
        );
      }
    })
  );
  times.sort((a, b) => a - b);
  console.log(
    `\n${right}/${cases.length} right · median ${times[Math.floor(times.length / 2)]} ms · p90 ${times[Math.floor(times.length * 0.9)]} ms`
  );
}

void main();
