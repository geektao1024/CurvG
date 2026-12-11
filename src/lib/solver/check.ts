import type { SolverAnswer, SolverCheck } from './answer';
import { evalConstant, tryCompile, type SolverExpr } from './expr';

/**
 * Verify a model's final answer against its own machine restatement of the
 * problem (docs/SOLVER_PLAN.md §3: "every final answer is checked by a
 * program"). Numeric, deterministic and cheap: no CAS, no model call.
 *
 * `verified` means the answer satisfies the stated problem; `failed` means
 * it demonstrably does not; `unchecked` means we could not tell (no check,
 * kinds that do not pair up, singular integrands, unparsable input).
 */

export type CheckStatus = 'verified' | 'failed' | 'unchecked';
export type CheckResult = { status: CheckStatus; note: string };

const unchecked = (note: string): CheckResult => ({
  status: 'unchecked',
  note,
});
const verified = (note: string): CheckResult => ({ status: 'verified', note });
const failed = (note: string): CheckResult => ({ status: 'failed', note });

/** Relative closeness with an absolute floor for values near zero. */
export function close(a: number, b: number, rel = 1e-6, abs = 1e-8): boolean {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return a === b;
  return (
    Math.abs(a - b) <= Math.max(abs, rel * Math.max(Math.abs(a), Math.abs(b)))
  );
}

/** Deterministic sample points so a check never flickers between runs. */
function samplePoints(lo: number, hi: number, count: number): number[] {
  const points: number[] = [];
  // Irrational offsets avoid landing on 0, integers and multiples of pi.
  for (let i = 0; i < count; i += 1) {
    const t = (i + 0.5 + 0.1234567 * Math.sin(i * 1.618)) / count;
    points.push(lo + (hi - lo) * t);
  }
  return points;
}

const DOMAINS: [number, number][] = [
  [-3, 3],
  [0.2, 4],
  [0.05, 1.5],
  [1.2, 6],
];

/** Points in a domain where every given function is finite. */
function validPoints(
  fns: ((x: number) => number)[],
  count = 9
): number[] | undefined {
  for (const [lo, hi] of DOMAINS) {
    const points = samplePoints(lo, hi, 24).filter((x) =>
      fns.every((fn) => Number.isFinite(fn(x)))
    );
    if (points.length >= Math.min(count, 6)) return points.slice(0, count);
  }
  return undefined;
}

function derivative(fn: (x: number) => number, x: number): number {
  const h = 1e-4 * Math.max(1, Math.abs(x));
  // Five-point stencil: O(h^4).
  return (
    (-fn(x + 2 * h) + 8 * fn(x + h) - 8 * fn(x - h) + fn(x - 2 * h)) / (12 * h)
  );
}

function simpson(fn: (x: number) => number, a: number, b: number, n = 4000) {
  const h = (b - a) / n;
  let sum = fn(a) + fn(b);
  for (let i = 1; i < n; i += 1) sum += fn(a + i * h) * (i % 2 ? 4 : 2);
  return (sum * h) / 3;
}

const unary = (expr: SolverExpr, name: string) => (x: number) =>
  expr.at({ [name]: x });

function answerNumbers(answer: SolverAnswer): number[] | undefined {
  if (answer.kind === 'number') return [evalConstant(answer.value)];
  if (answer.kind === 'set') return answer.values.map(evalConstant);
  return undefined;
}

function fmt(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return Number(value.toPrecision(6)).toString();
}

/** Distinct real roots of fn on [lo, hi] by sign changes and near-zero dips. */
export function scanRoots(
  fn: (x: number) => number,
  lo: number,
  hi: number,
  steps = 6000
): number[] {
  const roots: number[] = [];
  const h = (hi - lo) / steps;
  const push = (x: number) => {
    // A stretch where f is exactly 0 on both sides is underflow (x·e^(-x²)
    // far from the origin) or a constant piece, not an isolated root.
    if (fn(x - 2 * h) === 0 && fn(x + 2 * h) === 0) return;
    if (!roots.some((r) => Math.abs(r - x) < 1e-5 * Math.max(1, Math.abs(x))))
      roots.push(x);
  };
  let prevX = lo;
  let prevY = fn(lo);
  let prevPrevY = Number.NaN;
  for (let i = 1; i <= steps; i += 1) {
    const x = lo + i * h;
    const y = fn(x);
    if (Number.isFinite(prevY) && Number.isFinite(y)) {
      if (prevY === 0) push(prevX);
      else if (Math.sign(prevY) !== Math.sign(y) && y !== 0) {
        // Bisect, then reject poles (|f| stays large near the crossing).
        let a = prevX;
        let b = x;
        let fa = prevY;
        for (let k = 0; k < 80; k += 1) {
          const m = (a + b) / 2;
          const fm = fn(m);
          if (!Number.isFinite(fm)) break;
          if (Math.sign(fm) === Math.sign(fa)) {
            a = m;
            fa = fm;
          } else b = m;
        }
        const root = (a + b) / 2;
        const scale = Math.max(1, Math.abs(prevY), Math.abs(y));
        if (Math.abs(fn(root)) < 1e-6 * scale) push(root);
      } else if (
        Number.isFinite(prevPrevY) &&
        Math.abs(prevY) < Math.abs(prevPrevY) &&
        Math.abs(prevY) < Math.abs(y) &&
        Math.abs(prevY) < 1e-3
      ) {
        // Touching root (double root): refine the dip by golden search.
        let a = prevX - h;
        let b = x;
        for (let k = 0; k < 100; k += 1) {
          const m1 = b - (b - a) / 1.618;
          const m2 = a + (b - a) / 1.618;
          if (Math.abs(fn(m1)) < Math.abs(fn(m2))) b = m2;
          else a = m1;
        }
        const root = (a + b) / 2;
        if (Math.abs(fn(root)) < 1e-9) push(root);
      }
    }
    prevPrevY = prevY;
    prevX = x;
    prevY = y;
  }
  return roots.sort((a, b) => a - b);
}

function sameSet(found: number[], given: number[]): boolean {
  if (found.length !== given.length) return false;
  const rest = [...given];
  for (const value of found) {
    const index = rest.findIndex((g) => close(g, value, 1e-5, 1e-6));
    if (index === -1) return false;
    rest.splice(index, 1);
  }
  return true;
}

function checkRoots(
  answer: SolverAnswer,
  check: Extract<SolverCheck, { type: 'roots' }>
): CheckResult {
  const values = answerNumbers(answer);
  const expr = tryCompile(check.expr);
  if (!values || !expr) return unchecked('Answer is not a list of numbers');
  if (values.some((v) => !Number.isFinite(v)))
    return unchecked('Answer has a value we could not read');
  const fn = unary(expr, check.var);
  for (const v of values) {
    const y = fn(v);
    const scale = Math.max(1, Math.abs(fn(v + 1e-3)), Math.abs(fn(v - 1e-3)));
    if (!Number.isFinite(y) || Math.abs(y) > 1e-6 * scale) {
      return failed(`${check.var} = ${fmt(v)} does not satisfy the equation`);
    }
  }
  const lo = check.interval ? evalConstant(check.interval[0]) : -60;
  const hi = check.interval ? evalConstant(check.interval[1]) : 60;
  if (!(Number.isFinite(lo) && Number.isFinite(hi) && lo < hi)) {
    return verified('Each value satisfies the equation');
  }
  const found = scanRoots(fn, lo, hi).filter(
    // A half-open interval's right end is not a solution.
    (x) => !(check.interval && close(x, hi, 1e-9, 1e-9))
  );
  const inside = values.filter((v) => v >= lo - 1e-9 && v <= hi + 1e-9);
  // Without an interval a periodic equation has endless roots; only the
  // substitution check above applies then.
  const periodic = !check.interval && found.length > 12;
  if (!periodic && found.length > inside.length) {
    const missing = found.find(
      (x) => !inside.some((v) => close(v, x, 1e-5, 1e-6))
    );
    if (missing !== undefined)
      return failed(`Missed a solution near ${check.var} ≈ ${fmt(missing)}`);
  }
  return values.length === 0
    ? found.length === 0
      ? verified('No real solution in the range we scanned')
      : failed('The equation does have a real solution')
    : verified(
        `Substituting ${values.map((v) => `${check.var} = ${fmt(v)}`).join(', ')} gives 0`
      );
}

function checkSystem(
  answer: SolverAnswer,
  check: Extract<SolverCheck, { type: 'system' }>
): CheckResult {
  if (answer.kind !== 'vars') return unchecked('Answer is not a solution set');
  const vars: Record<string, number> = {};
  for (const [name, value] of Object.entries(answer.values)) {
    vars[name] = evalConstant(value);
    if (!Number.isFinite(vars[name])) return unchecked('Unreadable value');
  }
  for (const source of check.exprs) {
    const expr = tryCompile(source);
    if (!expr) return unchecked('Could not read an equation');
    const y = expr.at(vars);
    if (!Number.isFinite(y)) return unchecked('Equation undefined there');
    const scale = Math.max(1, ...Object.values(vars).map(Math.abs));
    if (Math.abs(y) > 1e-6 * scale)
      return failed('The values do not satisfy every equation');
  }
  return verified('The values satisfy every equation');
}

function sameFunction(
  f: (x: number) => number,
  g: (x: number) => number,
  upToConstant = false
): CheckResult {
  const points = validPoints([f, g]);
  if (!points) return unchecked('Could not find points to compare');
  const offset = upToConstant ? f(points[0]) - g(points[0]) : 0;
  for (const x of points) {
    if (!close(f(x), g(x) + offset, 1e-5, 1e-7)) {
      return failed(`They differ at x = ${fmt(x)}`);
    }
  }
  return verified('Matches at every test point');
}

/**
 * Compare a numeric answer with the program's number. Same size but the
 * opposite sign is left unchecked: "how fast is it falling" asks for a speed
 * while the check computes a signed rate.
 */
function numberMatch(
  answer: number,
  exact: number,
  label: string
): CheckResult {
  if (close(answer, exact, 1e-5, 1e-7))
    return verified(`${label} ${fmt(exact)}`);
  if (Math.abs(exact) > 1e-9 && close(answer, -exact, 1e-5, 1e-7))
    return unchecked(`${label} ${fmt(exact)} (opposite sign)`);
  return failed(`${label} ${fmt(exact)}`);
}

export function verifySolverAnswer(
  answer: SolverAnswer,
  check: SolverCheck | undefined
): CheckResult {
  if (!check) return unchecked('No check provided');
  if (answer.kind === 'none') return unchecked('Text answer');
  switch (check.type) {
    case 'roots':
      return checkRoots(answer, check);
    case 'system':
      return checkSystem(answer, check);
    case 'derivative': {
      if (check.at !== undefined) {
        const values = answerNumbers(answer);
        const of = tryCompile(check.of);
        const a = evalConstant(check.at);
        if (!values || values.length !== 1 || !of || !Number.isFinite(a))
          return unchecked('Not a single number');
        const slope = derivative(unary(of, check.var), a);
        if (!Number.isFinite(slope))
          return unchecked('Not differentiable there');
        return numberMatch(values[0], slope, 'A numerical derivative gives');
      }
      if (answer.kind !== 'expr')
        return unchecked('Answer is not an expression');
      const of = tryCompile(check.of);
      const result = tryCompile(answer.expr);
      if (!of || !result) return unchecked('Could not read the expression');
      const f = unary(of, check.var);
      const g = unary(result, answer.var);
      if (sameFunction(f, g).status === 'verified')
        return unchecked('The check repeats the answer');
      const outcome = sameFunction((x) => derivative(f, x), g);
      return outcome.status === 'verified'
        ? verified('Matches a numerical derivative at every test point')
        : outcome;
    }
    case 'integral': {
      const of = tryCompile(check.of);
      if (!of) return unchecked('Could not read the integrand');
      const f = unary(of, check.var);
      if (check.from !== undefined && check.to !== undefined) {
        const values = answerNumbers(answer);
        if (!values || values.length !== 1) return unchecked('Not a number');
        const a = evalConstant(check.from);
        const b = evalConstant(check.to);
        if (!Number.isFinite(a) || !Number.isFinite(b))
          return unchecked('Improper integral');
        // Even grid including the endpoints and the Simpson nodes: a pole
        // anywhere on it means the integral is improper.
        const lo = Math.min(a, b);
        const span = Math.max(a, b) - lo;
        let peak = 0;
        for (let i = 0; i <= 4000; i += 1) {
          const y = f(lo + (span * i) / 4000);
          if (!Number.isFinite(y)) {
            return unchecked('Integrand is singular on the interval');
          }
          peak = Math.max(peak, Math.abs(y));
        }
        if (peak > 1e8)
          return unchecked('Integrand is singular on the interval');
        const plus = check.plus === undefined ? 0 : evalConstant(check.plus);
        const numeric = simpson(f, a, b) + plus;
        if (!Number.isFinite(numeric)) return unchecked('Improper integral');
        return numberMatch(values[0], numeric, 'Numerical integration gives');
      }
      if (answer.kind !== 'antiderivative' && answer.kind !== 'expr')
        return unchecked('Answer is not an expression');
      const result = tryCompile(answer.expr);
      if (!result) return unchecked('Could not read the answer');
      const F = unary(result, answer.var);
      const outcome = sameFunction((x) => derivative(F, x), f);
      return outcome.status === 'verified'
        ? verified('Differentiating the answer gives the integrand')
        : outcome;
    }
    case 'limit': {
      const values = answerNumbers(answer);
      const of = tryCompile(check.of);
      if (!values || values.length !== 1 || !of)
        return unchecked('Not a single number');
      const f = unary(of, check.var);
      const at = evalConstant(check.at);
      const target = values[0];
      if (!Number.isFinite(target)) return unchecked('Infinite limit');
      const near = (side: 1 | -1) => {
        if (at === Infinity) return [1e4, 1e5, 1e6].map(f);
        if (at === -Infinity) return [-1e4, -1e5, -1e6].map(f);
        const s = Math.max(1, Math.abs(at));
        return [1e-3, 1e-4, 1e-5].map((d) => f(at + side * d * s));
      };
      const sides: (1 | -1)[] = !Number.isFinite(at)
        ? [1]
        : check.side === 'left'
          ? [-1]
          : check.side === 'right'
            ? [1]
            : [1, -1];
      for (const side of sides) {
        const seq = near(side);
        const last = seq[seq.length - 1];
        if (!Number.isFinite(last))
          return unchecked('Function undefined near the point');
        if (!close(last, target, 2e-3, 2e-4))
          return failed(`Values approach ${fmt(last)}`);
      }
      return verified('Values near the point approach this number');
    }
    case 'tangent': {
      if (answer.kind !== 'expr') return unchecked('Answer is not a line');
      const of = tryCompile(check.of);
      const line = tryCompile(answer.expr);
      const a = evalConstant(check.at);
      if (!of || !line || !Number.isFinite(a)) return unchecked('Unreadable');
      const f = unary(of, check.var);
      const L = unary(line, answer.var);
      const slope = derivative(f, a);
      const ok =
        close(L(a), f(a), 1e-5, 1e-6) &&
        close(L(a + 1) - L(a), slope, 1e-4, 1e-5) &&
        close(L(a - 2) - L(a), -2 * slope, 1e-4, 1e-5);
      return ok
        ? verified('Touches the curve with the right slope')
        : failed('The line does not match the curve at that point');
    }
    case 'critical': {
      const of = tryCompile(check.of);
      if (!of) return unchecked('Could not read the function');
      const f = unary(of, check.var);
      // A vertex or extremum given as a point: {x: 2, y: -3}.
      if (answer.kind === 'vars' && answer.values[check.var] !== undefined) {
        const x = evalConstant(answer.values[check.var]);
        if (!Number.isFinite(x)) return unchecked('Unreadable value');
        if (Math.abs(derivative(f, x)) > 1e-5 * Math.max(1, Math.abs(f(x))))
          return failed(
            `The derivative is not zero at ${check.var} = ${fmt(x)}`
          );
        for (const [name, raw] of Object.entries(answer.values)) {
          if (name === check.var) continue;
          const y = evalConstant(raw);
          if (!Number.isFinite(y)) return unchecked('Unreadable value');
          if (!close(y, f(x), 1e-6, 1e-9))
            return failed(
              `At ${check.var} = ${fmt(x)} the function is ${fmt(f(x))}`
            );
        }
        return verified(
          'The derivative is zero there and the point is on the curve'
        );
      }
      const values = answerNumbers(answer);
      if (!values) return unchecked('Not a list of numbers');
      const reach = Math.max(10, ...values.map((v) => 3 * Math.abs(v) + 2));
      const lo = check.interval ? evalConstant(check.interval[0]) : -reach;
      const hi = check.interval ? evalConstant(check.interval[1]) : reach;
      if (!(lo < hi)) return unchecked('Bad interval');
      const found = scanRoots((x) => derivative(f, x), lo, hi, 4000);
      if (!check.interval && found.length > 12)
        return unchecked('Too many critical points to compare');
      return sameSet(
        found,
        values.filter((v) => v >= lo && v <= hi)
      )
        ? verified('The derivative is zero exactly at these points')
        : failed(
            found.length
              ? `The derivative is zero at ${found.map(fmt).join(', ')}`
              : 'The derivative is never zero here'
          );
    }
    case 'extremum': {
      const values = answerNumbers(answer);
      const of = tryCompile(check.of);
      if (!values || values.length !== 1 || !of)
        return unchecked('Not a single number');
      const f = unary(of, check.var);
      const sign = check.kind === 'max' ? 1 : -1;
      const better = (a: number, b: number) => sign * a > sign * b;
      if (check.interval) {
        // Closed interval: the best of the endpoints and every critical point.
        const lo = evalConstant(check.interval[0]);
        const hi = evalConstant(check.interval[1]);
        if (!(Number.isFinite(lo) && Number.isFinite(hi) && lo < hi))
          return unchecked('Bad interval');
        let best = Number.NaN;
        const consider = (x: number) => {
          const y = f(x);
          if (Number.isFinite(y) && (Number.isNaN(best) || better(y, best)))
            best = y;
        };
        consider(lo);
        consider(hi);
        for (let i = 1; i < 20000; i += 1)
          consider(lo + ((hi - lo) * i) / 20000);
        scanRoots((x) => derivative(f, x), lo, hi, 4000).forEach(consider);
        if (!Number.isFinite(best))
          return unchecked('Function undefined there');
        return close(values[0], best, 1e-5, 1e-7)
          ? verified(`The ${check.kind} on the interval is ${fmt(best)}`)
          : failed(`The ${check.kind} on the interval is ${fmt(best)}`);
      }
      // No interval: the answer must be the value at a local max (min).
      const candidates = scanRoots((x) => derivative(f, x), -30, 30, 4000)
        .filter((c) => {
          const y = f(c);
          return better(y, f(c - 1e-3)) && better(y, f(c + 1e-3));
        })
        .map(f);
      if (candidates.length === 0)
        return unchecked(`No local ${check.kind} found to compare`);
      return candidates.some((y) => close(values[0], y, 1e-5, 1e-7))
        ? verified(`Matches the value at a local ${check.kind}`)
        : failed(
            `The local ${check.kind} value is ${candidates.map(fmt).join(', ')}`
          );
    }
    case 'inverse': {
      if (answer.kind !== 'expr') return unchecked('Answer is not a function');
      const of = tryCompile(check.of);
      const inv = tryCompile(answer.expr);
      if (!of || !inv) return unchecked('Could not read the function');
      const f = unary(of, check.var);
      const g = unary(inv, answer.var);
      // g(f(x)) = x wherever f is defined (f's domain is where the inverse
      // is meant to undo it; f(g(x)) can fail outside f's range).
      let tested = 0;
      for (let i = 0; i <= 400 && tested < 12; i += 1) {
        const x = -10 + i * 0.05 + 0.0123;
        const y = f(x);
        if (!Number.isFinite(y)) continue;
        const back = g(y);
        if (!Number.isFinite(back)) continue;
        tested += 1;
        // Near an asymptote f is flat: rounding in f(x) moves g(f(x)) far
        // from x even for the right inverse, while f(g(y)) = y still holds.
        // Flat points then prove nothing either way; steep ones decide.
        if (!close(back, x, 1e-6, 1e-8) && !close(f(back), y, 1e-9, 1e-12))
          return failed(
            `Applying both gives ${fmt(back)} instead of ${fmt(x)}`
          );
        i += 30;
      }
      return tested >= 3
        ? verified('Undoes the original function at every test point')
        : unchecked('Could not find points to compare');
    }
    case 'value': {
      const values = answerNumbers(answer);
      const expr = tryCompile(check.expr);
      if (!values || values.length !== 1 || !expr || expr.variables.size)
        return unchecked('Not a single number');
      const exact = expr.at({});
      if (!Number.isFinite(exact)) return unchecked('Undefined value');
      return numberMatch(values[0], exact, 'Direct evaluation gives');
    }
    case 'equivalent': {
      if (answer.kind !== 'expr')
        return unchecked('Answer is not an expression');
      const a = tryCompile(check.to);
      const b = tryCompile(answer.expr);
      if (!a || !b) return unchecked('Could not read the expression');
      return sameFunction(unary(a, check.var), unary(b, answer.var));
    }
  }
}
