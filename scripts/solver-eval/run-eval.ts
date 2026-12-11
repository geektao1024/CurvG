/**
 * Step-0 solver evaluation (docs/SOLVER_PLAN.md §6): send every problem in
 * problems.json through the production prompt and parser, grade the final
 * answer against the expected one, and report accuracy, how often our own
 * check verified it, first-token latency and KIE cost.
 *
 * Usage:
 *   node --import tsx scripts/solver-eval/run-eval.ts
 *   MODEL=gemini-3.6-flash EFFORT=low HEDGE_MS=7000 CONCURRENCY=4 LIMIT=10 IDS=quad-01,lim-02 \
 *     node --import tsx scripts/solver-eval/run-eval.ts
 *
 * Reads KIE_API_KEY from the environment or .env.development (never
 * printed). Writes scripts/solver-eval/results/<stamp>-<model>.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { KieChatProvider } from '../../src/core/ai/kie-chat';
import { parseSolverBlock, splitSolverText } from '../../src/lib/solver/answer';
import { verifySolverAnswer } from '../../src/lib/solver/check';
import { buildSolveBoard } from '../../src/lib/solver/graph';
import { solverMessages } from '../../src/lib/solver/prompt';
import { apiKey, grade, here, pct, quantile, type Problem } from './grade';

async function main() {
  const model = process.env.MODEL || 'gemini-3.6-flash';
  const effort = process.env.EFFORT as 'low' | 'medium' | 'high' | undefined;
  const hedgeMs = Number(process.env.HEDGE_MS) || 0;
  const concurrency = Number(process.env.CONCURRENCY || 4);
  const ids = process.env.IDS?.split(',').map((s) => s.trim());
  let problems = JSON.parse(
    readFileSync(join(here, 'problems.json'), 'utf8')
  ) as Problem[];
  if (ids) problems = problems.filter((p) => ids.includes(p.id));
  if (process.env.LIMIT)
    problems = problems.slice(0, Number(process.env.LIMIT));

  const provider = new KieChatProvider({
    apiKey: apiKey(),
    maxAttempts: 2,
    requestTimeoutMs: 120_000,
    overallTimeoutMs: 180_000,
  });

  const results: Record<string, unknown>[] = [];
  let next = 0;
  const worker = async () => {
    while (next < problems.length) {
      const problem = problems[next++];
      const started = Date.now();
      let firstTokenMs: number | undefined;
      try {
        const result = await provider.stream(
          {
            model,
            messages: solverMessages([], problem.prompt),
            ...(effort ? { reasoningEffort: effort } : {}),
            ...(hedgeMs ? { hedgeAfterMs: hedgeMs } : {}),
          },
          () => {
            firstTokenMs ??= Date.now() - started;
          }
        );
        const totalMs = Date.now() - started;
        const { display, block } = splitSolverText(result.content);
        const parsed = parseSolverBlock(block);
        const correct = grade(parsed?.answer, problem.expected);
        const check = parsed
          ? verifySolverAnswer(parsed.answer, parsed.check)
          : { status: 'unchecked', note: 'No block' };
        const board = parsed?.graph ? buildSolveBoard(parsed.graph) : undefined;
        const row = {
          id: problem.id,
          topic: problem.topic,
          level: problem.level,
          correct,
          blockParsed: !!parsed,
          hasFinalAnswer: /###\s*Final Answer/i.test(display),
          check: check.status,
          checkNote: check.note,
          graphRequested: !!parsed?.graph,
          graphBuilt: !!board,
          firstTokenMs,
          totalMs,
          credits: result.usage?.providerCredits,
          outputTokens: result.usage?.outputTokens,
          answer: parsed?.answer,
          checkSpec: parsed?.check,
          expected: problem.expected,
          content: result.content,
        };
        results.push(row);
        console.log(
          `${correct ? '✓' : '✗'} ${problem.id.padEnd(12)} check=${check.status.padEnd(9)} ttft=${firstTokenMs}ms total=${totalMs}ms credits=${result.usage?.providerCredits ?? '?'}`
        );
      } catch (error) {
        results.push({
          id: problem.id,
          topic: problem.topic,
          error: String(error),
          correct: false,
        });
        console.log(`! ${problem.id} ${String(error).slice(0, 160)}`);
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));

  const ok = results.filter((r) => !r.error);
  const correct = ok.filter((r) => r.correct);
  const verified = ok.filter((r) => r.check === 'verified');
  const verifiedWrong = verified.filter((r) => !r.correct);
  const failedRight = ok.filter((r) => r.check === 'failed' && r.correct);
  const wrongCaught = ok.filter((r) => !r.correct && r.check === 'failed');
  const credits = ok.map((r) => Number(r.credits)).filter(Number.isFinite);
  const ttft = ok.map((r) => Number(r.firstTokenMs)).filter(Number.isFinite);
  const total = ok.map((r) => Number(r.totalMs)).filter(Number.isFinite);
  const byTopic = new Map<string, { n: number; ok: number }>();
  for (const r of results) {
    const t = byTopic.get(String(r.topic)) ?? { n: 0, ok: 0 };
    t.n += 1;
    if (r.correct) t.ok += 1;
    byTopic.set(String(r.topic), t);
  }
  const avgCredits = credits.reduce((a, b) => a + b, 0) / (credits.length || 1);
  const summary = {
    model,
    effort: effort ?? 'default',
    problems: results.length,
    errors: results.length - ok.length,
    accuracy: pct(correct.length, results.length),
    blockParsed: pct(ok.filter((r) => r.blockParsed).length, ok.length),
    verified: pct(verified.length, ok.length),
    verifiedButWrong: verifiedWrong.map((r) => r.id),
    flaggedButRight: failedRight.map((r) => r.id),
    wrongAndCaught: `${wrongCaught.length}/${ok.length - correct.length}`,
    graphBuilt: `${ok.filter((r) => r.graphBuilt).length}/${ok.filter((r) => r.graphRequested).length}`,
    ttftP50: quantile(ttft, 0.5),
    ttftP90: quantile(ttft, 0.9),
    totalP50: quantile(total, 0.5),
    totalP90: quantile(total, 0.9),
    creditsAvg: Number(avgCredits.toFixed(3)),
    creditsMax: Math.max(...credits),
    usdAvg: Number((avgCredits * 0.005).toFixed(5)),
    usdMax: Number((Math.max(...credits) * 0.005).toFixed(5)),
    byTopic: Object.fromEntries(
      [...byTopic].map(([k, v]) => [k, `${v.ok}/${v.n}`])
    ),
    wrong: results.filter((r) => !r.correct).map((r) => r.id),
  };
  console.log(JSON.stringify(summary, null, 2));
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const outDir = join(here, 'results');
  mkdirSync(outDir, { recursive: true });
  const out = join(
    outDir,
    `${stamp}-${model}${effort ? `-${effort}` : ''}${hedgeMs ? `-hedge${hedgeMs}` : ''}.json`
  );
  writeFileSync(out, JSON.stringify({ summary, results }, null, 2));
  console.log(`wrote ${out}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
