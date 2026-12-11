/**
 * Independent numeric check of the AI math solver eval set.
 *
 *   node --import tsx scripts/solver-eval/verify-problems.ts [problems.json]
 *
 * Every item in problems.json carries `expected` (the answer the solver must
 * produce) and a `verify` recipe written separately from it. This script
 * evaluates the recipe numerically with the safe evaluator
 * (src/lib/board/expr.ts) and checks `expected` against it; the reference is
 * never built from `expected`. Exits 1 on any failure, on a malformed item, or
 * when the topic distribution drifts from TOPIC_TARGETS.
 *
 * Verify recipes (numbers inside a recipe may be expression strings such as
 * "pi/6" or "e"; `var` defaults to "x"):
 *   roots        {roots, var, scan:[a,b]}      expected set|number. Each value
 *                is a root, and a scan of the half-open [a, b) (sign changes,
 *                touching zeros, exact zeros; poles rejected) finds no other.
 *                Zeros of multiplicity >= 3 are too flat to locate to 1e-6:
 *                keep such equations out of the set.
 *   system       {system:[...]}                expected vars zero every
 *                expression and the Jacobian is non-singular (unique).
 *   derivativeOf {derivativeOf, var, order?, at?}  expected expr matches a
 *                Richardson central difference at 7 random points of its
 *                domain; with `at`, expected number is f^(order)(at).
 *   integrand    {integrand, var, from?, to?, plus?, initial?}
 *                from/to: expected number = plus + Simpson (100k intervals).
 *                none:    expected antiderivative' = integrand at random points.
 *                initial: [t0, y0] with expected expr: expr' = integrand and
 *                         expr(t0) = y0 (initial-value problem).
 *   limitOf      {limitOf, var, at, side?}     `at` number or "inf". Richardson
 *                extrapolation per side must match to 1e-6; values at
 *                at±1e-5, at±1e-6 (or 1e5, 1e6) must agree to 1e-3.
 *   formula      {formula, define?}            expected number = formula.
 *   equivalentTo {equivalentTo, var, domain?, define?}
 *   tangentTo    {tangentTo, var, at}          expected line = f(a) + f'(a)(x-a).
 *   criticalOf   {criticalOf, var, scan}       expected set = zeros of f' on
 *                the scan (same root scan as `roots`, on a numeric f').
 * Extensions, stronger than `formula` for numeric answers:
 *   maxOf/minOf  {maxOf|minOf, var, interval}  absolute extreme value on a
 *                closed interval (dense scan + golden-section refinement).
 *   inverseOf    {inverseOf, var}              f(expected(x)) = x on the
 *                expected domain.
 *   series       {series, var, from}           sum of term(n), n = from..inf
 *                (partial sums, Richardson in 1/N).
 *   taylorOf     {taylorOf, var, at, n}        n-th Taylor coefficient about
 *                `at` (central n-th difference, Richardson in h^2, / n!).
 *   arcLengthOf  {arcLengthOf, var, from, to}  length of y = f(x), polyline
 *                with 1e6 segments.
 * `define` adds one-argument helper functions of x, e.g. {"f": "x^2+1"}.
 * Verify recipes may also call sec, csc and cot. Expected expressions may use
 * only the evaluator's builtins, since the grader evaluates them as is.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  compileExpr,
  isBuiltinConstant,
  isBuiltinFunction,
} from '../../src/lib/board/expr';

type Fn = (x: number) => number;
type Fns = Record<string, (...args: number[]) => number>;
type Domain = [number, number];

type Expected =
  | { type: 'number'; value: number }
  | { type: 'set'; values: number[] }
  | { type: 'vars'; values: Record<string, number> }
  | { type: 'expr'; var: string; expr: string; domain: Domain }
  | { type: 'antiderivative'; var: string; expr: string; domain: Domain };

type Recipe = Record<string, unknown>;

type Problem = {
  id: string;
  topic: string;
  level: string;
  prompt: string;
  expected: Expected;
  verify: Recipe;
};

const TOPIC_TARGETS: Record<string, number> = {
  'linear-abs': 4,
  quadratic: 7,
  system: 4,
  'poly-rational-radical': 6,
  'exp-log': 7,
  function: 6,
  'trig-exact': 3,
  'trig-equation': 3,
  limit: 9,
  derivative: 12,
  'tangent-line': 4,
  extrema: 6,
  'definite-integral': 9,
  antiderivative: 6,
  'word-problem': 8,
  bc: 6,
};
const TOTAL = 100;
const LEVELS = ['algebra2', 'precalc', 'calc-ab', 'calc-bc'];
const RECIPES = [
  'roots',
  'system',
  'derivativeOf',
  'integrand',
  'limitOf',
  'formula',
  'equivalentTo',
  'tangentTo',
  'criticalOf',
  'maxOf',
  'minOf',
  'inverseOf',
  'series',
  'taylorOf',
  'arcLengthOf',
];

/** Relative tolerance for every final comparison. */
const REL = 1e-6;
const RANDOM_POINTS = 7;
const SCAN_SAMPLES = 200_000;
const SIMPSON_INTERVALS = 100_000;

const EXTRA_FNS: Fns = {
  sec: (x) => 1 / Math.cos(x),
  csc: (x) => 1 / Math.sin(x),
  cot: (x) => Math.cos(x) / Math.sin(x),
};

class CheckError extends Error {}

function fail(message: string): never {
  throw new CheckError(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** |a - b| within REL of the larger magnitude, with a 1e-9 floor near zero. */
function close(a: number, b: number, rel = REL): boolean {
  return (
    Number.isFinite(a) &&
    Number.isFinite(b) &&
    Math.abs(a - b) <= rel * Math.max(Math.abs(a), Math.abs(b)) + 1e-9
  );
}

/** Same abscissa (roots, critical points): a touching zero is only located to ~1e-8. */
function sameX(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
}

const fmt = (v: number) => (Number.isFinite(v) ? Number(v.toPrecision(12)) : v);
const fmtList = (vs: number[]) => `[${vs.map(fmt).join(', ')}]`;

// ---------------------------------------------------------------- compile

function helperFns(define: unknown): Fns {
  const fns: Fns = { ...EXTRA_FNS };
  if (define === undefined) return fns;
  if (!isRecord(define)) fail('define must be an object');
  for (const [name, source] of Object.entries(define)) {
    if (typeof source !== 'string') fail(`define.${name} must be a string`);
    if (isBuiltinFunction(name)) fail(`define.${name} shadows a builtin`);
    const compiled = compileExpr(source);
    fns[name] = (v: number) => compiled.evaluate({ vars: { x: v }, fns });
  }
  return fns;
}

function compileIn(
  source: unknown,
  vars: string[],
  fns: Fns
): (scope: Record<string, number>) => number {
  if (typeof source !== 'string' && typeof source !== 'number') {
    fail(`expression must be a string, got ${JSON.stringify(source)}`);
  }
  const compiled = compileExpr(source);
  for (const name of compiled.variables) {
    if (!vars.includes(name) && !isBuiltinConstant(name)) {
      fail(`unknown variable "${name}" in "${source}"`);
    }
  }
  for (const name of compiled.calls) {
    if (!Object.hasOwn(fns, name)) {
      fail(`unknown function "${name}" in "${source}"`);
    }
  }
  return (scope) => compiled.evaluate({ vars: scope, fns });
}

function fn1(source: unknown, v: string, fns: Fns): Fn {
  const evaluate = compileIn(source, [v], fns);
  return (x) => evaluate({ [v]: x });
}

function num(value: unknown, label: string): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const v = compileIn(value, [], EXTRA_FNS)({});
    if (Number.isFinite(v)) return v;
  }
  fail(`${label} must be a finite number or constant expression`);
}

function pair(value: unknown, label: string): [number, number] {
  if (!Array.isArray(value) || value.length !== 2) {
    fail(`${label} must be [a, b]`);
  }
  const a = num(value[0], `${label}[0]`);
  const b = num(value[1], `${label}[1]`);
  if (!(a < b)) fail(`${label} must have a < b`);
  return [a, b];
}

// ---------------------------------------------------------------- numerics

function seeded(id: string): () => number {
  let h = 2166136261;
  for (const ch of id) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  let s = h >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomPoints(id: string, [lo, hi]: Domain): number[] {
  const rnd = seeded(id);
  return Array.from(
    { length: RANDOM_POINTS },
    () => lo + (hi - lo) * (0.02 + 0.96 * rnd())
  );
}

/** Extrapolate values at h0, h0/2, h0/4, ... to h = 0 (error in powers of h^p). */
function richardson(values: number[], p = 1): number {
  let row = values.slice();
  for (let j = 1; j < values.length; j++) {
    const factor = 2 ** (p * j) - 1;
    const next: number[] = [];
    for (let k = 1; k < row.length; k++) {
      next.push(row[k] + (row[k] - row[k - 1]) / factor);
    }
    row = next;
  }
  return row[0];
}

const halvings = (h0: number, n: number) =>
  Array.from({ length: n }, (_, k) => h0 / 2 ** k);

/** f'(x) or f''(x): central differences, Richardson in h^2. */
function derivative(f: Fn, x: number, order = 1): number {
  const s = Math.max(1, Math.abs(x));
  if (order === 1) {
    const d = (h: number) => (f(x + h) - f(x - h)) / (2 * h);
    return richardson(halvings(1e-3 * s, 3).map(d), 2);
  }
  if (order === 2) {
    const fx = f(x);
    const d = (h: number) => (f(x + h) - 2 * fx + f(x - h)) / (h * h);
    return richardson(halvings(1e-2 * s, 3).map(d), 2);
  }
  fail(`unsupported derivative order ${order}`);
}

function binomial(n: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

/** n-th derivative by the central n-th difference, Richardson in h^2. */
function nthDerivative(f: Fn, a: number, n: number): number {
  const d = (h: number) => {
    let sum = 0;
    for (let k = 0; k <= n; k++) {
      sum += (-1) ** k * binomial(n, k) * f(a + (n / 2 - k) * h);
    }
    return sum / h ** n;
  };
  return richardson(halvings(0.1 * Math.max(1, Math.abs(a)), 5).map(d), 2);
}

function simpson(f: Fn, a: number, b: number, n = SIMPSON_INTERVALS): number {
  const h = (b - a) / n;
  let sum = f(a) + f(b);
  for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * f(a + i * h);
  const value = (sum * h) / 3;
  if (!Number.isFinite(value)) fail('integrand is not finite on [from, to]');
  return value;
}

function goldenMin(
  g: Fn,
  lo: number,
  hi: number
): { x: number; value: number } {
  const safe = (x: number) => {
    const v = g(x);
    return Number.isFinite(v) ? v : Infinity;
  };
  const r = (Math.sqrt(5) - 1) / 2;
  let a = lo;
  let b = hi;
  let c = b - r * (b - a);
  let d = a + r * (b - a);
  let gc = safe(c);
  let gd = safe(d);
  for (let i = 0; i < 120; i++) {
    if (gc < gd) {
      b = d;
      d = c;
      gd = gc;
      c = b - r * (b - a);
      gc = safe(c);
    } else {
      a = c;
      c = d;
      gc = gd;
      d = a + r * (b - a);
      gd = safe(d);
    }
  }
  const x = (a + b) / 2;
  return { x, value: safe(x) };
}

function bisect(f: Fn, lo: number, hi: number, flo: number): number {
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (mid <= lo || mid >= hi) break;
    const fm = f(mid);
    if (fm === 0) return mid;
    if (Math.sign(fm) === Math.sign(flo)) {
      lo = mid;
      flo = fm;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) / 2;
}

/** A zero, not a pole: tiny value, or a sign change across r that is small next to f nearby. */
function isRootAt(f: Fn, r: number): boolean {
  const v = f(r);
  if (!Number.isFinite(v)) return false;
  if (Math.abs(v) <= 1e-9) return true;
  const s = Math.max(1, Math.abs(r));
  const left = f(r - 1e-9 * s);
  const right = f(r + 1e-9 * s);
  const far = Math.max(Math.abs(f(r - 1e-3 * s)), Math.abs(f(r + 1e-3 * s)));
  return (
    Number.isFinite(left) &&
    Number.isFinite(right) &&
    left * right <= 0 &&
    Math.abs(v) <= 1e-5 * far
  );
}

/** All zeros of f on the half-open [a, b). */
function findZeros(f: Fn, a: number, b: number, n = SCAN_SAMPLES): number[] {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i <= n; i++) {
    const x = a + ((b - a) * i) / n;
    xs.push(x);
    ys.push(f(x));
  }
  const candidates: number[] = [];
  for (let i = 0; i <= n; i++) {
    if (Number.isFinite(ys[i]) && Math.abs(ys[i]) <= 1e-12) {
      candidates.push(xs[i]);
    }
  }
  for (let i = 0; i < n; i++) {
    const [p, q] = [ys[i], ys[i + 1]];
    if (Number.isFinite(p) && Number.isFinite(q) && p * q < 0) {
      const c = bisect(f, xs[i], xs[i + 1], p);
      if (isRootAt(f, c)) candidates.push(c);
    }
  }
  // Touching zeros (even multiplicity) do not change sign. Near one, |f| grows
  // at least quadratically, so the samples two steps away are >= 9x the
  // nearest sample; flat plateaus and floating-point staircases are not.
  let touching = 0;
  for (let i = 2; i < n - 1; i++) {
    const [p, q, r] = [ys[i - 1], ys[i], ys[i + 1]];
    const far = Math.min(Math.abs(ys[i - 2]), Math.abs(ys[i + 2]));
    if (
      Number.isFinite(p) &&
      Number.isFinite(q) &&
      Number.isFinite(r) &&
      Number.isFinite(far) &&
      q !== 0 &&
      Math.sign(p) === Math.sign(q) &&
      Math.sign(q) === Math.sign(r) &&
      Math.abs(q) <= Math.abs(p) &&
      Math.abs(q) <= Math.abs(r) &&
      far >= 4 * Math.abs(q)
    ) {
      if (++touching > 5000) fail('root scan: too many local minima');
      const m = goldenMin((x) => Math.abs(f(x)), xs[i - 1], xs[i + 1]);
      if (m.value <= 1e-9) candidates.push(m.x);
    }
  }
  candidates.sort((u, v) => u - v);
  const zeros: number[] = [];
  for (const c of candidates) {
    if (zeros.length && sameX(zeros[zeros.length - 1], c)) continue;
    zeros.push(c);
  }
  return zeros.filter((z) => z >= a && !sameX(z, b) && z < b);
}

function determinant(matrix: number[][]): number {
  const m = matrix.map((row) => row.slice());
  const n = m.length;
  let det = 1;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    }
    if (m[pivot][col] === 0) return 0;
    if (pivot !== col) {
      [m[pivot], m[col]] = [m[col], m[pivot]];
      det = -det;
    }
    det *= m[col][col];
    for (let r = col + 1; r < n; r++) {
      const k = m[r][col] / m[col][col];
      for (let c = col; c < n; c++) m[r][c] -= k * m[col][c];
    }
  }
  return det;
}

// ---------------------------------------------------------------- checks

function expectedNumber(p: Problem): number {
  if (p.expected.type !== 'number') fail(`needs expected.type "number"`);
  return p.expected.value;
}

function expectedExprFn(p: Problem): { f: Fn; domain: Domain; v: string } {
  const e = p.expected;
  if (e.type !== 'expr' && e.type !== 'antiderivative') {
    fail('needs expected.type "expr" or "antiderivative"');
  }
  // No helper functions: the grader evaluates expected with builtins only.
  return { f: fn1(e.expr, e.var, {}), domain: e.domain, v: e.var };
}

function recipeVar(p: Problem): string {
  const v = p.verify.var ?? 'x';
  if (typeof v !== 'string') fail('verify.var must be a string');
  const e = p.expected;
  if ((e.type === 'expr' || e.type === 'antiderivative') && e.var !== v) {
    fail(`expected.var "${e.var}" differs from verify.var "${v}"`);
  }
  return v;
}

function compareNumber(label: string, got: number, want: number) {
  if (!close(got, want)) {
    fail(`${label}: reference ${fmt(want)}, expected ${fmt(got)}`);
  }
}

function compareOnDomain(
  id: string,
  expected: Fn,
  reference: Fn,
  domain: Domain,
  label: string
) {
  for (const x of randomPoints(id, domain)) {
    const got = expected(x);
    const want = reference(x);
    if (!close(got, want)) {
      fail(
        `${label} at x=${fmt(x)}: reference ${fmt(want)}, expected ${fmt(got)}`
      );
    }
  }
}

function checkRootSet(
  label: string,
  f: Fn,
  values: number[],
  scan: [number, number],
  samples = SCAN_SAMPLES
) {
  const [a, b] = scan;
  for (const r of values) {
    if (!(r >= a && r < b))
      fail(`${label}: ${fmt(r)} is outside scan [${a}, ${b})`);
    if (!isRootAt(f, r))
      fail(`${label}: f(${fmt(r)}) = ${fmt(f(r))}, not a zero`);
  }
  const want = values.slice().sort((u, v) => u - v);
  const found = findZeros(f, a, b, samples);
  const match =
    found.length === want.length && found.every((z, i) => sameX(z, want[i]));
  if (!match) {
    fail(`${label}: scan found ${fmtList(found)}, expected ${fmtList(want)}`);
  }
}

function checkProblem(p: Problem, fns: Fns) {
  const r = p.verify;
  const v = recipeVar(p);
  const kind = RECIPES.find((k) => k in r)!;

  switch (kind) {
    case 'roots': {
      const values =
        p.expected.type === 'set'
          ? p.expected.values
          : p.expected.type === 'number'
            ? [p.expected.value]
            : fail('roots needs expected set or number');
      checkRootSet('roots', fn1(r.roots, v, fns), values, pair(r.scan, 'scan'));
      return;
    }
    case 'criticalOf': {
      if (p.expected.type !== 'set') fail('criticalOf needs expected set');
      const f = fn1(r.criticalOf, v, fns);
      checkRootSet(
        'critical points',
        (x) => derivative(f, x),
        p.expected.values,
        pair(r.scan, 'scan'),
        SCAN_SAMPLES / 2
      );
      return;
    }
    case 'system': {
      if (p.expected.type !== 'vars') fail('system needs expected vars');
      if (!Array.isArray(r.system)) fail('system must be an array');
      const values = p.expected.values;
      const names = Object.keys(values);
      const eqs = r.system.map((s) => compileIn(s, names, fns));
      if (eqs.length !== names.length) {
        fail(`${eqs.length} equations for ${names.length} unknowns`);
      }
      eqs.forEach((eq, i) => {
        const residual = eq(values);
        if (!(Math.abs(residual) <= 1e-9)) {
          fail(`equation ${i + 1} residual ${fmt(residual)}`);
        }
      });
      const jacobian = eqs.map((eq) =>
        names.map((name) => {
          const h = 1e-3 * Math.max(1, Math.abs(values[name]));
          const plus = eq({ ...values, [name]: values[name] + h });
          const minus = eq({ ...values, [name]: values[name] - h });
          return (plus - minus) / (2 * h);
        })
      );
      if (!(Math.abs(determinant(jacobian)) > 1e-6)) {
        fail('Jacobian is singular: solution is not unique');
      }
      return;
    }
    case 'derivativeOf': {
      const f = fn1(r.derivativeOf, v, fns);
      const order = r.order === undefined ? 1 : num(r.order, 'order');
      if (r.at !== undefined) {
        const at = num(r.at, 'at');
        compareNumber(
          `f^(${order})(${fmt(at)})`,
          expectedNumber(p),
          derivative(f, at, order)
        );
        return;
      }
      const e = expectedExprFn(p);
      compareOnDomain(
        p.id,
        e.f,
        (x) => derivative(f, x, order),
        e.domain,
        'derivative'
      );
      return;
    }
    case 'integrand': {
      const g = fn1(r.integrand, v, fns);
      if (r.from !== undefined || r.to !== undefined) {
        const a = num(r.from, 'from');
        const b = num(r.to, 'to');
        const plus = r.plus === undefined ? 0 : num(r.plus, 'plus');
        compareNumber('integral', expectedNumber(p), plus + simpson(g, a, b));
        return;
      }
      const e = expectedExprFn(p);
      if (r.initial !== undefined) {
        if (p.expected.type !== 'expr') fail('initial needs expected expr');
        if (!Array.isArray(r.initial) || r.initial.length !== 2) {
          fail('initial must be [t0, y0]');
        }
        const t0 = num(r.initial[0], 'initial[0]');
        compareNumber(
          'initial value',
          e.f(t0),
          num(r.initial[1], 'initial[1]')
        );
      } else if (p.expected.type !== 'antiderivative') {
        fail('indefinite integrand needs expected antiderivative');
      }
      compareOnDomain(
        p.id,
        (x) => derivative(e.f, x),
        g,
        e.domain,
        "antiderivative'"
      );
      return;
    }
    case 'limitOf': {
      const f = fn1(r.limitOf, v, fns);
      const want = expectedNumber(p);
      const loose = (x: number, label: string) => {
        const got = f(x);
        if (!close(got, want, 1e-3)) {
          fail(`limit ${label}: f(${x}) = ${fmt(got)}, expected ${fmt(want)}`);
        }
      };
      if (r.at === 'inf') {
        [1e5, 1e6].forEach((x) => loose(x, 'at inf'));
        const values = halvings(1e-2, 5).map((t) => f(1 / t));
        compareNumber('limit at inf (extrapolated)', want, richardson(values));
        return;
      }
      const at = num(r.at, 'at');
      const sides =
        r.side === undefined
          ? [-1, 1]
          : r.side === 'left'
            ? [-1]
            : r.side === 'right'
              ? [1]
              : fail('side must be "left" or "right"');
      for (const s of sides) {
        const label = s < 0 ? 'from the left' : 'from the right';
        [1e-5, 1e-6].forEach((h) => loose(at + s * h, label));
        const h0 = 1e-2 * Math.max(1, Math.abs(at));
        const values = halvings(h0, 5).map((h) => f(at + s * h));
        compareNumber(
          `limit ${label} (extrapolated)`,
          want,
          richardson(values)
        );
      }
      return;
    }
    case 'formula': {
      const value = compileIn(r.formula, [], fns)({});
      compareNumber('formula', expectedNumber(p), value);
      return;
    }
    case 'equivalentTo': {
      const e = expectedExprFn(p);
      const domain =
        r.domain === undefined ? e.domain : pair(r.domain, 'domain');
      compareOnDomain(p.id, e.f, fn1(r.equivalentTo, v, fns), domain, 'value');
      return;
    }
    case 'tangentTo': {
      const f = fn1(r.tangentTo, v, fns);
      const a = num(r.at, 'at');
      const fa = f(a);
      const slope = derivative(f, a);
      const e = expectedExprFn(p);
      compareOnDomain(
        p.id,
        e.f,
        (x) => fa + slope * (x - a),
        e.domain,
        'tangent line'
      );
      return;
    }
    case 'maxOf':
    case 'minOf': {
      const sign = kind === 'maxOf' ? 1 : -1;
      const f = fn1(r[kind], v, fns);
      const [a, b] = pair(r.interval, 'interval');
      const g = (x: number) => -sign * f(x);
      const n = SCAN_SAMPLES;
      let best = 0;
      let bestValue = Infinity;
      for (let i = 0; i <= n; i++) {
        const value = g(a + ((b - a) * i) / n);
        if (!Number.isFinite(value)) fail(`f is not finite on [${a}, ${b}]`);
        if (value < bestValue) {
          bestValue = value;
          best = i;
        }
      }
      const lo = a + ((b - a) * Math.max(0, best - 1)) / n;
      const hi = a + ((b - a) * Math.min(n, best + 1)) / n;
      const refined = goldenMin(g, lo, hi).value;
      const extreme = -sign * Math.min(bestValue, refined);
      compareNumber(
        kind === 'maxOf' ? 'max' : 'min',
        expectedNumber(p),
        extreme
      );
      return;
    }
    case 'inverseOf': {
      const f = fn1(r.inverseOf, v, fns);
      const e = expectedExprFn(p);
      compareOnDomain(
        p.id,
        (x) => f(e.f(x)),
        (x) => x,
        e.domain,
        'f(inverse(x))'
      );
      return;
    }
    case 'series': {
      const term = fn1(r.series, v, fns);
      const from = num(r.from, 'from');
      const checkpoints = [2000, 4000, 8000, 16000, 32000];
      const partial: number[] = [];
      let sum = 0;
      for (let k = 0; k < checkpoints[checkpoints.length - 1]; k++) {
        const t = term(from + k);
        if (!Number.isFinite(t)) fail(`term(${from + k}) is not finite`);
        sum += t;
        if (checkpoints.includes(k + 1)) partial.push(sum);
      }
      compareNumber('series sum', expectedNumber(p), richardson(partial));
      return;
    }
    case 'taylorOf': {
      const f = fn1(r.taylorOf, v, fns);
      const n = num(r.n, 'n');
      if (!Number.isInteger(n) || n < 0 || n > 6) fail('n must be 0..6');
      let factorial = 1;
      for (let i = 2; i <= n; i++) factorial *= i;
      const coefficient =
        n === 0
          ? f(num(r.at, 'at'))
          : nthDerivative(f, num(r.at, 'at'), n) / factorial;
      compareNumber(
        `coefficient of degree ${n}`,
        expectedNumber(p),
        coefficient
      );
      return;
    }
    case 'arcLengthOf': {
      const f = fn1(r.arcLengthOf, v, fns);
      const a = num(r.from, 'from');
      const b = num(r.to, 'to');
      const n = 1_000_000;
      let length = 0;
      let px = a;
      let py = f(a);
      for (let i = 1; i <= n; i++) {
        const x = a + ((b - a) * i) / n;
        const y = f(x);
        length += Math.hypot(x - px, y - py);
        px = x;
        py = y;
      }
      if (!Number.isFinite(length)) fail('curve is not finite on [from, to]');
      compareNumber('arc length', expectedNumber(p), length);
      return;
    }
  }
}

// ---------------------------------------------------------------- schema

function checkShape(p: Problem, seen: Set<string>) {
  if (!isRecord(p)) fail('item is not an object');
  if (typeof p.id !== 'string' || !/^[a-z]+-\d{2}$/.test(p.id)) {
    fail(`bad id ${JSON.stringify(p.id)}`);
  }
  if (seen.has(p.id)) fail('duplicate id');
  seen.add(p.id);
  if (!Object.hasOwn(TOPIC_TARGETS, p.topic))
    fail(`unknown topic "${p.topic}"`);
  if (!LEVELS.includes(p.level)) fail(`unknown level "${p.level}"`);
  if (typeof p.prompt !== 'string' || !p.prompt.trim()) fail('empty prompt');

  const e = p.expected;
  if (!isRecord(e)) fail('expected is not an object');
  switch (e.type) {
    case 'number':
      num(e.value, 'expected.value');
      break;
    case 'set': {
      if (!Array.isArray(e.values)) fail('expected.values must be an array');
      e.values.forEach((x, i) => num(x, `expected.values[${i}]`));
      const sorted = e.values.slice().sort((a, b) => a - b);
      if (sorted.some((x, i) => i > 0 && sameX(x, sorted[i - 1]))) {
        fail('expected.values has duplicates');
      }
      break;
    }
    case 'vars':
      if (!isRecord(e.values) || !Object.keys(e.values).length) {
        fail('expected.values must name the unknowns');
      }
      Object.entries(e.values).forEach(([k, x]) =>
        num(x, `expected.values.${k}`)
      );
      break;
    case 'expr':
    case 'antiderivative': {
      if (typeof e.var !== 'string' || typeof e.expr !== 'string') {
        fail('expected needs var and expr');
      }
      if (
        !Array.isArray(e.domain) ||
        e.domain.length !== 2 ||
        !e.domain.every((x) => typeof x === 'number') ||
        !(e.domain[0] < e.domain[1])
      ) {
        fail('expected.domain must be two increasing numbers');
      }
      const f = fn1(e.expr, e.var, {});
      for (const x of randomPoints(p.id, e.domain)) {
        if (!Number.isFinite(f(x)))
          fail(`expected.expr undefined at ${fmt(x)}`);
      }
      break;
    }
    default:
      fail(
        `unknown expected.type ${JSON.stringify((e as { type: unknown }).type)}`
      );
  }

  if (!isRecord(p.verify)) fail('verify is not an object');
  const kinds = RECIPES.filter((k) => k in p.verify);
  if (kinds.length !== 1) {
    fail(`verify must name exactly one recipe, got [${kinds.join(', ')}]`);
  }
}

// ---------------------------------------------------------------- main

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FILE = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(HERE, 'problems.json');
const problems = JSON.parse(readFileSync(FILE, 'utf8')) as Problem[];

type Tally = { count: number; pass: number };
const byTopic = new Map<string, Tally>(
  Object.keys(TOPIC_TARGETS).map((t) => [t, { count: 0, pass: 0 }])
);
const byLevel = new Map<string, number>(LEVELS.map((l) => [l, 0]));
const byRecipe = new Map<string, number>();
const failures: string[] = [];
const seen = new Set<string>();

for (const p of problems) {
  const label = `${p?.id ?? '?'} [${p?.topic ?? '?'}]`;
  const tally = byTopic.get(p?.topic);
  if (tally) tally.count += 1;
  try {
    checkShape(p, seen);
    const kind = RECIPES.find((k) => k in p.verify)!;
    byRecipe.set(kind, (byRecipe.get(kind) ?? 0) + 1);
    byLevel.set(p.level, (byLevel.get(p.level) ?? 0) + 1);
    checkProblem(p, helperFns(p.verify.define));
    if (tally) tally.pass += 1;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    failures.push(`FAIL ${label}: ${message}`);
  }
}

const distributionErrors: string[] = [];
if (problems.length !== TOTAL) {
  distributionErrors.push(
    `expected ${TOTAL} problems, found ${problems.length}`
  );
}
for (const [topic, target] of Object.entries(TOPIC_TARGETS)) {
  const count = byTopic.get(topic)!.count;
  if (count !== target) {
    distributionErrors.push(
      `topic ${topic}: ${count} problems, target ${target}`
    );
  }
}

console.log(`Solver eval set: ${path.relative(process.cwd(), FILE)}\n`);
for (const line of failures) console.log(line);
if (failures.length) console.log('');

const pad = (s: string | number, n: number) => String(s).padStart(n);
console.log(
  `${'topic'.padEnd(22)}${pad('target', 7)}${pad('count', 7)}${pad('pass', 6)}${pad('fail', 6)}`
);
for (const [topic, target] of Object.entries(TOPIC_TARGETS)) {
  const t = byTopic.get(topic)!;
  console.log(
    `${topic.padEnd(22)}${pad(target, 7)}${pad(t.count, 7)}${pad(t.pass, 6)}${pad(t.count - t.pass, 6)}`
  );
}
const passed = [...byTopic.values()].reduce((s, t) => s + t.pass, 0);
console.log('');
console.log(
  `levels:  ${[...byLevel].map(([k, n]) => `${k} ${n}`).join(' · ')}`
);
console.log(
  `recipes: ${[...byRecipe].map(([k, n]) => `${k} ${n}`).join(' · ')}`
);
for (const line of distributionErrors) console.log(`DISTRIBUTION ${line}`);
console.log(`\n${passed}/${problems.length} passed`);

process.exit(failures.length || distributionErrors.length ? 1 : 0);
