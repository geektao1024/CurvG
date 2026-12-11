/**
 * Shared by run-eval.ts and run-photo-eval.ts: the KIE key loader and the
 * grader that compares a parsed solver answer with the expected one.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { SolverAnswer } from '../../src/lib/solver/answer';
import { close } from '../../src/lib/solver/check';
import { evalConstant, tryCompile } from '../../src/lib/solver/expr';

export const here = dirname(fileURLToPath(import.meta.url));
export const root = join(here, '..', '..');

export type Expected =
  | { type: 'number'; value: number }
  | { type: 'set'; values: number[] }
  | { type: 'vars'; values: Record<string, number> }
  | { type: 'expr'; var: string; expr: string; domain?: [number, number] }
  | {
      type: 'antiderivative';
      var: string;
      expr: string;
      domain?: [number, number];
    };

export type Problem = {
  id: string;
  topic: string;
  level: string;
  prompt: string;
  expected: Expected;
};

export function apiKey(): string {
  if (process.env.KIE_API_KEY) return process.env.KIE_API_KEY.trim();
  const line = readFileSync(join(root, '.env.development'), 'utf8')
    .split('\n')
    .find((l) => l.startsWith('KIE_API_KEY='));
  if (!line) throw new Error('KIE_API_KEY not found');
  return line
    .slice('KIE_API_KEY='.length)
    .trim()
    .replace(/^['"]|['"]$/g, '');
}

const TOL = 2e-3;

function numbersOf(answer: SolverAnswer): number[] | undefined {
  if (answer.kind === 'number') return [evalConstant(answer.value)];
  if (answer.kind === 'set') return answer.values.map(evalConstant);
  return undefined;
}

function samePoints(
  f: (x: number) => number,
  g: (x: number) => number,
  domain: [number, number],
  upToConstant: boolean
): boolean {
  const [lo, hi] = domain;
  const xs = Array.from(
    { length: 9 },
    (_, i) => lo + ((hi - lo) * (i + 0.37)) / 9
  ).filter((x) => Number.isFinite(f(x)) && Number.isFinite(g(x)));
  if (xs.length < 5) return false;
  const offset = upToConstant ? f(xs[0]) - g(xs[0]) : 0;
  return xs.every((x) => close(f(x), g(x) + offset, 1e-4, 1e-6));
}

export function grade(
  answer: SolverAnswer | undefined,
  expected: Expected
): boolean {
  if (!answer) return false;
  switch (expected.type) {
    case 'number': {
      const got = numbersOf(answer);
      return (
        !!got && got.length === 1 && close(got[0], expected.value, TOL, 1e-4)
      );
    }
    case 'set': {
      const got = numbersOf(answer);
      if (!got || got.length !== expected.values.length) return false;
      const rest = [...expected.values];
      return got.every((v) => {
        const i = rest.findIndex((e) => close(e, v, TOL, 1e-4));
        if (i === -1) return false;
        rest.splice(i, 1);
        return true;
      });
    }
    case 'vars': {
      if (answer.kind !== 'vars') return false;
      return Object.entries(expected.values).every(([k, v]) =>
        close(evalConstant(answer.values[k] ?? Number.NaN), v, TOL, 1e-4)
      );
    }
    case 'expr':
    case 'antiderivative': {
      if (answer.kind !== 'expr' && answer.kind !== 'antiderivative')
        return false;
      const got = tryCompile(answer.expr);
      const want = tryCompile(expected.expr);
      if (!got || !want) return false;
      return samePoints(
        (x) => got.at({ [answer.var]: x }),
        (x) => want.at({ [expected.var]: x }),
        expected.domain ?? [-2.7, 2.9],
        expected.type === 'antiderivative'
      );
    }
  }
}

export function pct(n: number, d: number) {
  return d ? `${((100 * n) / d).toFixed(1)}%` : '—';
}
export function quantile(values: number[], q: number) {
  const s = [...values].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : NaN;
}
