/**
 * Exact fractions for the deterministic calculators (quadratic, systems of
 * equations). Numerator and denominator stay safe integers; inputs are
 * small, and every operation reduces.
 */

export type Q = { n: number; d: number };

export function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1;
}

export function q(n: number, d = 1): Q {
  if (d === 0) throw new Error('Division by zero');
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d))
    throw new Error('Number too large');
  const g = gcd(n, d);
  const sign = d < 0 ? -1 : 1;
  return { n: (sign * n) / g || 0, d: (sign * d) / g };
}

export const ZERO = q(0);
export const ONE = q(1);

export const add = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Q, b: Q) => q(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d);
export const div = (a: Q, b: Q) => q(a.n * b.d, a.d * b.n);
export const neg = (a: Q) => q(-a.n, a.d);
export const isZero = (a: Q) => a.n === 0;
export const isInt = (a: Q) => a.d === 1;
export const value = (a: Q) => a.n / a.d;
export const equals = (a: Q, b: Q) => a.n === b.n && a.d === b.d;

/** "3", "-2.5", "7/4", ".5" → exact fraction; undefined if not a number. */
export function parseQ(input: string): Q | undefined {
  const s = input.trim().replace(/\s+/g, '').replace(/−/g, '-');
  let m = /^([+-]?)(\d+)\/(\d+)$/.exec(s);
  if (m) {
    const d = Number(m[3]);
    if (d === 0) return undefined;
    return q((m[1] === '-' ? -1 : 1) * Number(m[2]), d);
  }
  m = /^([+-]?)(\d*)(?:\.(\d+))?$/.exec(s);
  if (!m || (!m[2] && !m[3])) return undefined;
  const frac = m[3] ?? '';
  if (frac.length > 6 || (m[2] ?? '').length > 9) return undefined;
  const scale = 10 ** frac.length;
  const n = Number(m[2] || '0') * scale + Number(frac || '0');
  return q((m[1] === '-' ? -1 : 1) * n, scale);
}

/** TeX for a fraction: `\frac{3}{4}`, `-\frac{1}{2}`, `5`. */
export function tex(a: Q): string {
  if (a.d === 1) return String(a.n);
  const sign = a.n < 0 ? '-' : '';
  return `${sign}\\frac{${Math.abs(a.n)}}{${a.d}}`;
}

/** TeX in parentheses when negative, for substituting into a formula. */
export function texParen(a: Q): string {
  return a.n < 0 ? `\\left(${tex(a)}\\right)` : tex(a);
}

/** Least common multiple of the denominators. */
export function lcmDen(values: Q[]): number {
  return values.reduce((l, v) => (l * v.d) / gcd(l, v.d), 1);
}

/** Largest k with k² | n, and the square-free rest: n = k² · m. */
export function splitSquare(n: number): { k: number; m: number } {
  let k = 1;
  let m = Math.abs(n);
  for (let f = 2; f * f <= m; f += 1) {
    while (m % (f * f) === 0) {
      m /= f * f;
      k *= f;
    }
  }
  return { k, m };
}

/** Round for display: up to 4 decimals, no trailing zeros. */
export function approx(x: number): string {
  if (!Number.isFinite(x)) return String(x);
  const v = Math.abs(x) < 5e-9 ? 0 : x;
  return Number(v.toFixed(4)).toString();
}
