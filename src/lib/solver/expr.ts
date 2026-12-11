import {
  compileExpr,
  ExprError,
  isBuiltinConstant,
  type CompiledExpr,
} from '@/lib/board/expr';

/**
 * Expressions written by the solver model (docs/SOLVER_PLAN.md §3).
 *
 * The model is asked for the board grammar (explicit `*`, `ln`/`log10`), but
 * a light normalizer absorbs the common slips — `2x`, `)(`, `**`, `·`, `π` —
 * before the strict board parser sees the text. Nothing here reaches `eval`.
 */

const EXTRA_FUNCTIONS: Readonly<Record<string, (...a: number[]) => number>> = {
  sec: (x) => 1 / Math.cos(x),
  csc: (x) => 1 / Math.sin(x),
  cot: (x) => 1 / Math.tan(x),
  asec: (x) => Math.acos(1 / x),
  acsc: (x) => Math.asin(1 / x),
  acot: (x) => Math.atan(1 / x),
  arcsin: Math.asin,
  arccos: Math.acos,
  arctan: Math.atan,
};

/** Board-function definitions for the extras, so graphs can call them too. */
export const EXTRA_FUNCTION_SOURCES: Readonly<Record<string, string>> = {
  sec: '1/cos(u)',
  csc: '1/sin(u)',
  cot: '1/tan(u)',
  asec: 'acos(1/u)',
  acsc: 'asin(1/u)',
  acot: 'atan(1/u)',
  arcsin: 'asin(u)',
  arccos: 'acos(u)',
  arctan: 'atan(u)',
};

export function normalizeSolverExpr(input: string): string {
  let s = input.trim();
  s = s
    .replace(/\*\*/g, '^')
    .replace(/[·×]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/π/g, 'pi')
    .replace(/√\s*\(/g, 'sqrt(')
    .replace(/√\s*([A-Za-z0-9.]+)/g, 'sqrt($1)')
    .replace(/\s+/g, ' ');
  // `2x`, `2 pi`, `2(` → explicit products. A number inside an identifier
  // (`log10(`, `atan2(`) is not a factor, and scientific notation (`1e-3`)
  // stays a number.
  s = s.replace(
    /(?<![A-Za-z_\d.])(\d+(?:\.\d*)?)\s*(?![eE][+-]?\d)(?=[A-Za-z(])/g,
    '$1*'
  );
  // `)(`, `)x`, `)2` → products.
  s = s.replace(/\)\s*(?=[A-Za-z0-9(])/g, ')*');
  // A lone variable before a bracket is a product, not a call: `x(x+1)`.
  s = s.replace(/\b([xytn])\s*\(/g, '$1*(');
  return s;
}

export type SolverExpr = {
  source: string;
  variables: ReadonlySet<string>;
  /** NaN when undefined at that point (domain errors, poles, bad input). */
  at: (vars: Readonly<Record<string, number>>) => number;
};

/** Throws ExprError on input the board grammar cannot parse. */
export function compileSolverExpr(input: string | number): SolverExpr {
  const compiled: CompiledExpr =
    typeof input === 'number'
      ? compileExpr(input)
      : compileExpr(normalizeSolverExpr(input));
  for (const call of compiled.calls) {
    if (!Object.hasOwn(EXTRA_FUNCTIONS, call)) {
      throw new ExprError(`Unknown function "${call}"`, compiled.source);
    }
  }
  return {
    source: compiled.source,
    // The board parser lists pi and e as variables; for us they are numbers.
    variables: new Set(
      [...compiled.variables].filter((name) => !isBuiltinConstant(name))
    ),
    at: (vars) => {
      try {
        const value = compiled.evaluate({ vars, fns: EXTRA_FUNCTIONS });
        return Number.isFinite(value) ? value : Number.NaN;
      } catch {
        return Number.NaN;
      }
    },
  };
}

/** A constant the model may write as a number or as `pi/3`, `sqrt(2)`. */
export function evalConstant(input: number | string): number {
  if (typeof input === 'number') return input;
  const lowered = input.trim().toLowerCase();
  if (['inf', 'infinity', '+inf', 'oo'].includes(lowered)) return Infinity;
  if (['-inf', '-infinity', '-oo'].includes(lowered)) return -Infinity;
  try {
    const expr = compileSolverExpr(input);
    if (expr.variables.size > 0) return Number.NaN;
    return expr.at({});
  } catch {
    return Number.NaN;
  }
}

export function tryCompile(input: string | number): SolverExpr | undefined {
  try {
    return compileSolverExpr(input);
  } catch {
    return undefined;
  }
}
