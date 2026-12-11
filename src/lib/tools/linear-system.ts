import type { BoardSpecInput } from '@/lib/board/spec';

import { EquationParseError, parseEquation } from './equation-parse';
import {
  approx,
  div,
  isZero,
  mul,
  neg,
  q,
  sub,
  tex,
  value,
  ZERO,
  type Q,
} from './rational';

/**
 * The system of equations calculator
 * (/calculators/system-of-equations-calculator): 2 or 3 linear equations,
 * solved exactly by Cramer's rule with every determinant written out; when
 * the main determinant is 0, elimination decides between "no solution"
 * and "infinitely many". Two-variable systems get a graph of both lines.
 */

export type LinearSystemSolution = {
  variables: string[];
  equations: string[];
  kind: 'unique' | 'none' | 'infinite';
  /** Exact values in `variables` order (unique only). */
  values: Q[];
  steps: { title: string; body: string }[];
  graph?: BoardSpecInput;
};

export type LinearSystemResult =
  | { ok: true; solution: LinearSystemSolution }
  | { ok: false; error: string };

function det(m: Q[][]): Q {
  if (m.length === 1) return m[0][0];
  if (m.length === 2) return sub(mul(m[0][0], m[1][1]), mul(m[0][1], m[1][0]));
  let total = ZERO;
  for (let j = 0; j < m.length; j += 1) {
    const minor = m.slice(1).map((row) => row.filter((_, k) => k !== j));
    const term = mul(m[0][j], det(minor));
    total = j % 2 === 0 ? sub(total, neg(term)) : sub(total, term);
  }
  return total;
}

function matrixTex(m: Q[][]): string {
  return `\\begin{vmatrix} ${m.map((row) => row.map(tex).join(' & ')).join(' \\\\ ')} \\end{vmatrix}`;
}

function rank(rows: Q[][]): number {
  const m = rows.map((row) => [...row]);
  let r = 0;
  const cols = m[0]?.length ?? 0;
  for (let c = 0; c < cols && r < m.length; c += 1) {
    const pivot = m.findIndex((row, i) => i >= r && !isZero(row[c]));
    if (pivot === -1) continue;
    [m[r], m[pivot]] = [m[pivot], m[r]];
    for (let i = 0; i < m.length; i += 1) {
      if (i === r || isZero(m[i][c])) continue;
      const f = div(m[i][c], m[r][c]);
      m[i] = m[i].map((v, k) => sub(v, mul(f, m[r][k])));
    }
    r += 1;
  }
  return r;
}

function linearTex(coeffs: Q[], vars: string[], constant: Q): string {
  const parts: string[] = [];
  coeffs.forEach((c, i) => {
    if (isZero(c)) return;
    const abs = c.n < 0 ? neg(c) : c;
    const body = `${abs.n === 1 && abs.d === 1 ? '' : tex(abs)}${vars[i]}`;
    parts.push(
      parts.length === 0
        ? c.n < 0
          ? `-${body}`
          : body
        : c.n < 0
          ? `- ${body}`
          : `+ ${body}`
    );
  });
  return `${parts.length ? parts.join(' ') : '0'} = ${tex(constant)}`;
}

export function solveLinearSystem(inputs: string[]): LinearSystemResult {
  const lines = inputs.map((s) => s.trim()).filter(Boolean);
  if (lines.length < 2 || lines.length > 3)
    return { ok: false, error: 'Enter 2 or 3 equations.' };
  let parsed;
  try {
    parsed = lines.map(parseEquation);
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof EquationParseError
          ? error.message
          : 'Could not read the equations.',
    };
  }
  const vars = [
    ...new Set(parsed.flatMap((t) => [...t.keys()].filter(Boolean))),
  ].sort();
  if (vars.some((v) => v.includes('^')))
    return { ok: false, error: 'These must be linear equations (no squares).' };
  if (vars.length !== lines.length)
    return {
      ok: false,
      error: `${lines.length} equations need ${lines.length} unknowns; found ${vars.length || 'none'}.`,
    };
  // a·vars = rhs, with the constant moved to the right.
  const A = parsed.map((t) => vars.map((v) => t.get(v) ?? ZERO));
  const rhs = parsed.map((t) => neg(t.get('') ?? ZERO));
  const equations = A.map((row, i) => linearTex(row, vars, rhs[i]));
  const steps: LinearSystemSolution['steps'] = [
    {
      title: 'Write the system in standard form',
      body: `$\\begin{cases} ${equations.join(' \\\\ ')} \\end{cases}$`,
    },
  ];
  const D = det(A);
  steps.push({
    title: 'Main determinant',
    body: `$D = ${matrixTex(A)} = ${tex(D)}$`,
  });

  let kind: LinearSystemSolution['kind'] = 'unique';
  const values: Q[] = [];
  if (!isZero(D)) {
    vars.forEach((v, j) => {
      const Aj = A.map((row, i) =>
        row.map((cell, k) => (k === j ? rhs[i] : cell))
      );
      const Dj = det(Aj);
      const x = div(Dj, D);
      values.push(x);
      steps.push({
        title: `Solve for ${v}`,
        body: `Replace the ${v}-column with the constants: $D_${v} = ${matrixTex(Aj)} = ${tex(Dj)}$, so $${v} = \\frac{D_${v}}{D} = \\frac{${tex(Dj)}}{${tex(D)}} = ${tex(x)}$.`,
      });
    });
    steps.push({
      title: 'Check',
      body: `Substituting ${vars.map((v, i) => `$${v} = ${tex(values[i])}$`).join(', ')} into every equation makes both sides equal.`,
    });
  } else {
    const rA = rank(A);
    const rAug = rank(A.map((row, i) => [...row, rhs[i]]));
    kind = rA === rAug ? 'infinite' : 'none';
    steps.push({
      title: kind === 'none' ? 'No solution' : 'Infinitely many solutions',
      body:
        kind === 'none'
          ? '$D = 0$ and elimination leaves a contradiction such as $0 = 1$: the equations are inconsistent (parallel lines or planes), so no values satisfy all of them.'
          : `$D = 0$ and elimination leaves only ${rA} independent equation${rA === 1 ? '' : 's'}: the equations describe the same line or meet along a line, so there are infinitely many solutions.`,
    });
  }

  return {
    ok: true,
    solution: {
      variables: vars,
      equations,
      kind,
      values,
      steps,
      graph: vars.length === 2 ? linesGraph(A, rhs, values) : undefined,
    },
  };
}

function linesGraph(A: Q[][], rhs: Q[], values: Q[]): BoardSpecInput {
  const center = values.length === 2 ? values.map(value) : [0, 0];
  const half = Math.max(5, ...center.map((v) => Math.abs(v) * 0.6 + 3));
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const view = {
    x: [round(center[0] - half), round(center[0] + half)] as [number, number],
    y: [round(center[1] - half * 0.7), round(center[1] + half * 0.7)] as [
      number,
      number,
    ],
    equal: false,
  };
  const colors = ['blue', 'red'] as const;
  const objects: BoardSpecInput['objects'] = A.map((row, i) => {
    const [a, b] = row.map(value);
    const c = value(rhs[i]);
    // a·x + b·y = c → a point on the line and its direction (b, −a).
    const p: [number, number] = Math.abs(b) > 1e-12 ? [0, c / b] : [c / a, 0];
    return {
      type: 'line' as const,
      through: [round(p[0]), round(p[1])] as [number, number],
      to: [round(p[0] + b), round(p[1] - a)] as [number, number],
      color: colors[i],
      width: 3,
    };
  });
  if (values.length === 2) {
    objects.push({
      type: 'point',
      at: [round(center[0]), round(center[1])],
      color: 'primary',
      size: 6,
      label: `(${approx(center[0])}, ${approx(center[1])})`,
    });
  }
  return { view, objects };
}
