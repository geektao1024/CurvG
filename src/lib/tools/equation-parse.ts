import { add, neg, parseQ, q, ZERO, type Q } from './rational';

/**
 * Reads simple polynomial equations for the deterministic calculators:
 * `2x^2 - 3x = 5`, `3x + 2y = 7`, `x/2 + 0.5y - z = 1/3`. Each term is an
 * optional coefficient, an optional variable with an optional power 2,
 * and an optional `/n`. Parentheses and products of variables are out of
 * scope; those go to the AI solver.
 */

/** Key: variable name with power, `x`, `x^2`; `''` is the constant. */
export type Terms = Map<string, Q>;

export class EquationParseError extends Error {}

const TERM =
  /^([+-])?\s*(\d+(?:\.\d+)?(?:\/\d+)?|\.\d+)?\s*\*?\s*([a-z](?:\s*\^\s*2|²)?)?\s*(?:\/\s*(\d+))?/;

function parseSide(side: string, terms: Terms, sign: 1 | -1) {
  let s = side.replace(/−/g, '-').replace(/\s+/g, ' ').trim();
  if (!s) throw new EquationParseError('Each side needs a value.');
  let first = true;
  while (s.length) {
    const m = TERM.exec(s);
    if (!m || m[0].trim() === '' || (!m[2] && !m[3])) {
      if (/^\^\s*\d/.test(s)) {
        throw new EquationParseError(
          'Only powers up to 2 here. For higher powers, use the AI solver.'
        );
      }
      throw new EquationParseError(`Cannot read "${s.slice(0, 12)}".`);
    }
    if (!first && !m[1])
      throw new EquationParseError('Missing + or − between terms.');
    first = false;
    let coef = m[2] ? parseQ(m[2]) : q(1);
    if (!coef) throw new EquationParseError(`Cannot read "${m[2]}".`);
    if (m[4]) {
      const den = Number(m[4]);
      if (!den) throw new EquationParseError('Division by zero.');
      coef = q(coef.n, coef.d * den);
    }
    if (m[1] === '-') coef = neg(coef);
    if (sign < 0) coef = neg(coef);
    const key = m[3] ? m[3].replace(/\s/g, '').replace('²', '^2') : '';
    terms.set(key, add(terms.get(key) ?? ZERO, coef));
    s = s.slice(m[0].length).trim();
  }
}

/** `lhs = rhs` as one map of `lhs − rhs` coefficients. */
export function parseEquation(input: string): Terms {
  const parts = input.split('=');
  if (parts.length !== 2)
    throw new EquationParseError('Write one equation with a single "=".');
  const terms: Terms = new Map();
  parseSide(parts[0], terms, 1);
  parseSide(parts[1], terms, -1);
  return terms;
}
