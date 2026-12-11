import { normalizeSolverExpr, tryCompile } from '@/lib/solver/expr';

/** `y = …`, `f(x) = …` → the right-hand side. */
export function stripFunctionPrefix(input: string): string {
  return input.replace(/^\s*(?:y|[fgh]\s*\(\s*x\s*\))\s*=\s*/i, '').trim();
}

/**
 * What the graphing calculator draws for one row: a function of x in the
 * board grammar, or undefined. `log` is read as base 10 (`log10`).
 */
export function graphableExpr(input: string): string | undefined {
  const source = stripFunctionPrefix(input).replace(/\blog\s*\(/g, 'log10(');
  if (!source) return undefined;
  const compiled = tryCompile(normalizeSolverExpr(source));
  if (!compiled) return undefined;
  return [...compiled.variables].every((v) => v === 'x') ? source : undefined;
}
