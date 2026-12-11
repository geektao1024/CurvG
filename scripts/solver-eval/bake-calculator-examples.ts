/**
 * Solve each calculator page's example once and store it, so the page can
 * render a real, checked solution without spending anything per visit
 * (docs/SOLVER_SITE_ARCHITECTURE.md §5.3). Only answers the program
 * verified, with a graph, are kept; up to 3 tries each.
 *
 *   node --import tsx scripts/solver-eval/bake-calculator-examples.ts
 *   SLUGS=limit-calculator node --import tsx scripts/solver-eval/bake-calculator-examples.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { KieChatProvider } from '../../src/core/ai/kie-chat';
import { parseSolverBlock, splitSolverText } from '../../src/lib/solver/answer';
import { verifySolverAnswer } from '../../src/lib/solver/check';
import { buildSolveBoard } from '../../src/lib/solver/graph';
import { solverMessages } from '../../src/lib/solver/prompt';
import type { CalculatorExample } from '../../src/lib/tools/examples';
import { apiKey, root } from './grade';

const EXAMPLES: Record<string, string> = {
  'derivative-calculator': 'Find the derivative of x^2 sin(x)',
  'integral-calculator': 'Find the integral of x e^x dx',
  'limit-calculator': 'Find the limit as x approaches 0 of (1 - cos(x))/x^2',
};

async function main() {
  const slugs = (process.env.SLUGS ?? Object.keys(EXAMPLES).join(','))
    .split(',')
    .filter((s) => EXAMPLES[s]);
  const provider = new KieChatProvider({
    apiKey: apiKey(),
    maxAttempts: 2,
    requestTimeoutMs: 120_000,
    overallTimeoutMs: 180_000,
  });
  const dir = join(root, 'src/lib/tools/examples');
  mkdirSync(dir, { recursive: true });

  for (const slug of slugs) {
    const question = EXAMPLES[slug];
    let saved = false;
    for (let attempt = 1; attempt <= 3 && !saved; attempt += 1) {
      const result = await provider.stream(
        {
          model: 'gemini-3.6-flash',
          messages: solverMessages([], question),
          reasoningEffort: 'low',
          hedgeAfterMs: 7000,
        },
        () => {}
      );
      const { display, block } = splitSolverText(result.content);
      const parsed = parseSolverBlock(block);
      const check = parsed
        ? verifySolverAnswer(parsed.answer, parsed.check)
        : { status: 'unchecked' as const, note: 'No block' };
      const board = parsed?.graph ? buildSolveBoard(parsed.graph) : undefined;
      console.log(
        `${slug} try ${attempt}: ${check.status}, graph ${board ? 'yes' : 'no'}`
      );
      if (!parsed || check.status !== 'verified' || !board) continue;
      const example: CalculatorExample = {
        question,
        title: parsed.title,
        ...(parsed.readAs ? { readAs: parsed.readAs } : {}),
        display,
        graph: parsed.graph!,
        check: { status: check.status, note: check.note },
        model: 'gemini-3.6-flash',
        solvedAt: new Date().toISOString().slice(0, 10),
      };
      writeFileSync(
        join(dir, `${slug}.json`),
        `${JSON.stringify(example, null, 2)}\n`
      );
      saved = true;
    }
    if (!saved)
      console.log(
        `${slug}: no verified answer with a graph, kept the old file`
      );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
