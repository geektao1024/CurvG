import type { BoardSpecInput } from '@/lib/board/spec';

import { EquationParseError, parseEquation } from './equation-parse';
import {
  approx,
  div,
  gcd,
  isZero,
  lcmDen,
  mul,
  neg,
  q,
  splitSquare,
  sub,
  tex,
  texParen,
  value,
  type Q,
} from './rational';

/**
 * The quadratic equation solver (/calculators/quadratic-equation-solver):
 * exact roots by the quadratic formula, with every step written out, the
 * factored form when the roots are rational, the vertex and a graph. All
 * of it is computed here; no model is involved.
 */

export type QuadraticSolution = {
  /** The equation as TeX, `2x^2 - 3x - 5 = 0`. */
  equation: string;
  variable: string;
  a: Q;
  b: Q;
  c: Q;
  kind: 'two-rational' | 'two-irrational' | 'double' | 'complex' | 'linear';
  /** Each root as TeX, real or complex. */
  roots: string[];
  /** Real roots as numbers, for the graph. */
  realRoots: number[];
  steps: { title: string; body: string }[];
  graph?: BoardSpecInput;
};

export type QuadraticResult =
  | { ok: true; solution: QuadraticSolution }
  | { ok: false; error: string };

function polyTex(coeffs: [Q, Q, Q], v: string): string {
  const parts: string[] = [];
  const powers = [`${v}^2`, v, ''];
  coeffs.forEach((c, i) => {
    if (isZero(c)) return;
    const abs = c.n < 0 ? neg(c) : c;
    const showCoef = !(powers[i] && abs.n === 1 && abs.d === 1);
    const body = `${showCoef ? tex(abs) : ''}${powers[i]}`;
    if (parts.length === 0) parts.push(c.n < 0 ? `-${body}` : body);
    else parts.push(c.n < 0 ? `- ${body}` : `+ ${body}`);
  });
  return parts.length ? parts.join(' ') : '0';
}

/** (B ± K√m · i?) / den, reduced, as TeX. */
function radicalRoot(
  bInt: number,
  k: number,
  m: number,
  den: number,
  sign: '+' | '-' | '\\pm',
  imaginary: boolean
): string {
  let B = -bInt;
  let K = k;
  let D = den;
  const g = gcd(gcd(B, K), D);
  B /= g;
  K /= g;
  D /= g;
  if (D < 0) {
    B = -B;
    D = -D;
  }
  const rad = `${K === 1 && (m !== 1 || !imaginary) ? '' : K}${m === 1 ? '' : `\\sqrt{${m}}`}${imaginary ? (m === 1 && K === 1 ? 'i' : '\\,i') : ''}`;
  const radical = rad === '' ? '1' : rad;
  const numerator =
    B === 0
      ? `${sign === '\\pm' ? '\\pm ' : sign === '-' ? '-' : ''}${radical}`
      : `${B} ${sign} ${radical}`;
  return D === 1 ? numerator : `\\frac{${numerator}}{${D}}`;
}

export function solveQuadratic(input: string): QuadraticResult {
  let terms;
  try {
    terms = parseEquation(input);
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof EquationParseError
          ? error.message
          : 'Could not read the equation.',
    };
  }
  const vars = new Set(
    [...terms.keys()].filter(Boolean).map((key) => key.replace('^2', ''))
  );
  if (vars.size > 1) return { ok: false, error: 'Use one variable, like x.' };
  const v = [...vars][0] ?? 'x';
  const a0 = terms.get(`${v}^2`) ?? q(0);
  const b0 = terms.get(v) ?? q(0);
  const c0 = terms.get('') ?? q(0);
  const steps: QuadraticSolution['steps'] = [];
  const original = `${polyTex([a0, b0, c0], v)} = 0`;
  steps.push({
    title: 'Write it in standard form',
    body: `Move every term to one side: $${original}$.`,
  });

  if (isZero(a0)) {
    if (isZero(b0))
      return {
        ok: false,
        error: isZero(c0)
          ? 'Every number is a solution: both sides are equal.'
          : 'There is no solution: the equation reduces to a false statement.',
      };
    const root = div(neg(c0), b0);
    steps.push({
      title: 'Solve the linear equation',
      body: `There is no $${v}^2$ term, so $${tex(b0)}${v} = ${tex(neg(c0))}$ and $${v} = ${tex(root)}$.`,
    });
    return {
      ok: true,
      solution: {
        equation: original,
        variable: v,
        a: a0,
        b: b0,
        c: c0,
        kind: 'linear',
        roots: [tex(root)],
        realRoots: [value(root)],
        steps,
      },
    };
  }

  // Integer coefficients with no common factor, leading term positive.
  const L = lcmDen([a0, b0, c0]);
  let [a, b, c] = [a0, b0, c0].map((x) => mul(x, q(L)).n);
  const g = gcd(gcd(a, b), c) * (a < 0 ? -1 : 1);
  [a, b, c] = [a / g, b / g, c / g];
  const scaled = L !== 1 || g !== 1;
  if (scaled) {
    steps.push({
      title: 'Simplify the coefficients',
      body: `Multiply both sides by $${tex(q(L, g))}$ to get whole numbers with no common factor: $${polyTex([q(a), q(b), q(c)], v)} = 0$.`,
    });
  }
  steps.push({
    title: 'Identify a, b and c',
    body: `$a = ${a}$, $b = ${b}$, $c = ${c}$.`,
  });
  const disc = b * b - 4 * a * c;
  steps.push({
    title: 'Compute the discriminant',
    body: `$\\Delta = b^2 - 4ac = ${texParen(q(b))}^2 - 4\\cdot ${texParen(q(a))}\\cdot ${texParen(q(c))} = ${disc}$.`,
  });

  const roots: string[] = [];
  const realRoots: number[] = [];
  let kind: QuadraticSolution['kind'];
  const formula = `${v} = \\frac{-b \\pm \\sqrt{\\Delta}}{2a} = \\frac{${-b} \\pm \\sqrt{${disc}}}{${2 * a}}`;
  if (disc === 0) {
    kind = 'double';
    const r = q(-b, 2 * a);
    roots.push(tex(r));
    realRoots.push(value(r));
    steps.push({
      title: 'One repeated root',
      body: `$\\Delta = 0$, so both roots are the same: $${v} = \\frac{-b}{2a} = ${tex(r)}$.`,
    });
  } else {
    const { k, m } = splitSquare(disc);
    if (disc > 0 && m === 1) {
      kind = 'two-rational';
      const r1 = q(-b + k, 2 * a);
      const r2 = q(-b - k, 2 * a);
      roots.push(tex(r1), tex(r2));
      realRoots.push(value(r1), value(r2));
      steps.push({
        title: 'Apply the quadratic formula',
        body: `$\\Delta = ${disc} = ${k}^2$ is a perfect square, so the roots are rational: $${formula} = \\frac{${-b} \\pm ${k}}{${2 * a}}$.`,
      });
      steps.push({
        title: 'Split the ±',
        body: `$${v}_1 = \\frac{${-b} + ${k}}{${2 * a}} = ${tex(r1)}$ and $${v}_2 = \\frac{${-b} - ${k}}{${2 * a}} = ${tex(r2)}$.`,
      });
      // a(x − r1)(x − r2) with integer factors (q·x − p).
      const f1 = `(${polyTex([q(0), q(r1.d), q(-r1.n)], v)})`;
      const f2 = `(${polyTex([q(0), q(r2.d), q(-r2.n)], v)})`;
      const lead = q(a, r1.d * r2.d);
      const leadTex =
        lead.n === 1 && lead.d === 1
          ? ''
          : lead.n === -1 && lead.d === 1
            ? '-'
            : tex(lead);
      steps.push({
        title: 'Factored form',
        body: `$${polyTex([q(a), q(b), q(c)], v)} = ${leadTex}${f1}${f2}$.`,
      });
    } else if (disc > 0) {
      kind = 'two-irrational';
      const simplified = radicalRoot(b, k, m, 2 * a, '\\pm', false);
      roots.push(
        radicalRoot(b, k, m, 2 * a, '+', false),
        radicalRoot(b, k, m, 2 * a, '-', false)
      );
      const r1 = (-b + Math.sqrt(disc)) / (2 * a);
      const r2 = (-b - Math.sqrt(disc)) / (2 * a);
      realRoots.push(r1, r2);
      steps.push({
        title: 'Apply the quadratic formula',
        body: `$${formula}$.${k > 1 ? ` Simplify the radical: $\\sqrt{${disc}} = ${k}\\sqrt{${m}}$.` : ''}`,
      });
      steps.push({
        title: 'Simplify',
        body: `$${v} = ${simplified}$, so $${v}_1 \\approx ${approx(r1)}$ and $${v}_2 \\approx ${approx(r2)}$.`,
      });
    } else {
      kind = 'complex';
      roots.push(
        radicalRoot(b, k, m, 2 * a, '+', true),
        radicalRoot(b, k, m, 2 * a, '-', true)
      );
      steps.push({
        title: 'No real roots',
        body: `$\\Delta < 0$, so the parabola never crosses the axis. With $\\sqrt{${disc}} = ${k === 1 ? '' : k}${m === 1 ? '' : `\\sqrt{${m}}`}\\,i$, the formula gives $${v} = ${radicalRoot(b, k, m, 2 * a, '\\pm', true)}$.`,
      });
    }
  }

  // Vertex of the original (unscaled) polynomial.
  const h = div(neg(b0), mul(q(2), a0));
  const kv = sub(mul(a0, mul(h, h)), sub(mul(neg(b0), h), c0));
  steps.push({
    title: 'Vertex',
    body: `$h = -\\frac{b}{2a} = ${tex(h)}$ and $f(h) = ${tex(kv)}$, so the vertex is $\\left(${tex(h)}, ${tex(kv)}\\right)$; the parabola opens ${value(a0) > 0 ? 'up' : 'down'} and the axis of symmetry is $${v} = ${tex(h)}$.`,
  });

  return {
    ok: true,
    solution: {
      equation: original,
      variable: v,
      a: a0,
      b: b0,
      c: c0,
      kind,
      roots,
      realRoots,
      steps,
      graph: quadraticGraph(value(a0), value(b0), value(c0), realRoots, [
        value(h),
        value(kv),
      ]),
    },
  };
}

function quadraticGraph(
  a: number,
  b: number,
  c: number,
  roots: number[],
  vertex: [number, number]
): BoardSpecInput {
  const xs = [...roots, vertex[0]];
  const xMid = (Math.min(...xs) + Math.max(...xs)) / 2;
  const xHalf = Math.max(4, (Math.max(...xs) - Math.min(...xs)) / 2 + 3);
  const x: [number, number] = [xMid - xHalf, xMid + xHalf];
  const lo = Math.min(0, vertex[1]);
  const hi = Math.max(0, vertex[1]);
  const span = Math.max(hi - lo, 4);
  const y: [number, number] =
    a > 0
      ? [lo - 0.35 * span, hi + 0.9 * span]
      : [lo - 0.9 * span, hi + 0.35 * span];
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return {
    view: {
      x: [round(x[0]), round(x[1])],
      y: [round(y[0]), round(y[1])],
      equal: false,
    },
    functions: [{ id: 'f', expr: `${a}*x^2 + ${b}*x + ${c}` }],
    objects: [
      { type: 'function', fn: 'f', color: 'blue', width: 3 },
      ...roots.map((r) => ({
        type: 'point' as const,
        at: [round(r), 0] as [number, number],
        color: 'primary' as const,
        label: `x = ${approx(r)}`,
      })),
      {
        type: 'point',
        at: [round(vertex[0]), round(vertex[1])],
        color: 'ink',
        hollow: true,
        label: 'vertex',
      },
    ],
  };
}
