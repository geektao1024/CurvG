import type { SolverGraph } from '@/lib/solver/answer';

import derivative from './examples/derivative-calculator.json';
import integral from './examples/integral-calculator.json';
import limit from './examples/limit-calculator.json';

/**
 * Solved examples for the AI-backed calculator pages, written by
 * `scripts/solver-eval/bake-calculator-examples.ts`: a real solver answer
 * that the program verified, stored so the page shows it for free.
 */
export type CalculatorExample = {
  question: string;
  title: string;
  readAs?: string;
  /** The solution as Markdown with TeX, exactly as the solver wrote it. */
  display: string;
  graph: SolverGraph;
  check: { status: 'verified' | 'failed' | 'unchecked'; note: string };
  model: string;
  solvedAt: string;
};

const EXAMPLES: Record<string, CalculatorExample> = {
  'derivative-calculator': derivative as unknown as CalculatorExample,
  'integral-calculator': integral as unknown as CalculatorExample,
  'limit-calculator': limit as unknown as CalculatorExample,
};

export function calculatorExample(slug: string): CalculatorExample | undefined {
  return EXAMPLES[slug];
}
