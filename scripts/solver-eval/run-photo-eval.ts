/**
 * Step-1.5 photo eval (docs/SOLVER_PLAN.md §6: photo input opens only when
 * reading is ≥ 95% accurate). For every image from render-photos.mjs: read
 * it with the production photo prompt, solve the first problem read with
 * the production solver prompt, and grade the answer. A correct answer
 * means the problem was read correctly (the text solver scores 100% on the
 * same problems). Worksheets must also come back as exactly 4 problems; we
 * solve the third to check order.
 *
 * Usage:
 *   node scripts/solver-eval/render-photos.mjs     # once
 *   node --import tsx scripts/solver-eval/run-photo-eval.ts
 *   READ_MODEL=gemini-3.6-flash STYLES=print,hand,sheet LIMIT=20 CONCURRENCY=4 \
 *     node --import tsx scripts/solver-eval/run-photo-eval.ts
 *
 * Reads KIE_API_KEY from the environment or .env.development (never
 * printed). Writes scripts/solver-eval/results/<stamp>-photo-<model>.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { KieChatProvider } from '../../src/core/ai/kie-chat';
import { parseSolverBlock, splitSolverText } from '../../src/lib/solver/answer';
import { parsePhotoRead, PHOTO_READ_PROMPT } from '../../src/lib/solver/photo';
import { solverMessages } from '../../src/lib/solver/prompt';
import { apiKey, grade, here, pct, quantile, type Problem } from './grade';

type Shot = { file: string; style: 'print' | 'hand' | 'sheet'; ids: string[] };

async function main() {
  const readModel = (process.env.READ_MODEL || 'gemini-3.6-flash') as
    | 'gemini-3.6-flash'
    | 'gemini-3.1-pro';
  const effort = (process.env.READ_EFFORT || 'low') as 'low' | 'medium';
  const concurrency = Number(process.env.CONCURRENCY || 4);
  const styles = (process.env.STYLES || 'print,hand,sheet').split(',');
  const problems = new Map(
    (
      JSON.parse(readFileSync(join(here, 'problems.json'), 'utf8')) as Problem[]
    ).map((p) => [p.id, p])
  );
  let shots = (
    JSON.parse(
      readFileSync(join(here, 'photos', 'manifest.json'), 'utf8')
    ) as Shot[]
  ).filter((s) => styles.includes(s.style));
  if (process.env.IDS) {
    const ids = process.env.IDS.split(',');
    shots = shots.filter((s) => s.ids.some((id) => ids.includes(id)));
  }
  if (process.env.LIMIT) shots = shots.slice(0, Number(process.env.LIMIT));

  const provider = new KieChatProvider({
    apiKey: apiKey(),
    maxAttempts: 2,
    requestTimeoutMs: 90_000,
    overallTimeoutMs: 150_000,
  });

  const results: Record<string, unknown>[] = [];
  let next = 0;
  const worker = async () => {
    while (next < shots.length) {
      const shot = shots[next++];
      const image = readFileSync(join(here, 'photos', shot.file));
      const dataUrl = `data:image/jpeg;base64,${image.toString('base64')}`;
      const target = shot.style === 'sheet' ? 2 : 0;
      const problem = problems.get(shot.ids[target])!;
      const started = Date.now();
      try {
        const read = await provider.completeWithImage({
          model: readModel,
          prompt: PHOTO_READ_PROMPT,
          imageUrl: dataUrl,
          reasoningEffort: effort,
          hedgeAfterMs: 8_000,
        });
        const readMs = Date.now() - started;
        const found = parsePhotoRead(read.content);
        const countOk =
          shot.style === 'sheet' ? found.length === 4 : found.length >= 1;
        const text = found[target];
        let correct = false;
        let solveCredits: number | undefined;
        let answer: unknown;
        if (text) {
          const solved = await provider.stream(
            {
              model: process.env.SOLVE_MODEL || 'gemini-3.6-flash',
              messages: solverMessages([], text),
              reasoningEffort: 'low',
              hedgeAfterMs: 7_000,
            },
            () => undefined
          );
          const parsed = parseSolverBlock(
            splitSolverText(solved.content).block
          );
          answer = parsed?.answer;
          correct = grade(parsed?.answer, problem.expected);
          solveCredits = solved.usage?.providerCredits;
        }
        const ok = countOk && correct;
        results.push({
          file: shot.file,
          style: shot.style,
          id: problem.id,
          ok,
          countOk,
          correct,
          found,
          prompt: problem.prompt,
          answer,
          expected: problem.expected,
          readMs,
          readCredits: read.usage?.providerCredits,
          solveCredits,
        });
        console.log(
          `${ok ? '✓' : '✗'} ${shot.file.padEnd(22)} read=${readMs}ms n=${found.length} ${text ? JSON.stringify(text).slice(0, 90) : '(nothing read)'}`
        );
      } catch (error) {
        results.push({
          file: shot.file,
          style: shot.style,
          id: problem.id,
          ok: false,
          error: String(error),
        });
        console.log(`! ${shot.file} ${String(error).slice(0, 160)}`);
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));

  const byStyle = Object.fromEntries(
    styles.map((style) => {
      const rows = results.filter((r) => r.style === style);
      return [style, `${rows.filter((r) => r.ok).length}/${rows.length}`];
    })
  );
  const readMs = results.map((r) => Number(r.readMs)).filter(Number.isFinite);
  const readCredits = results
    .map((r) => Number(r.readCredits))
    .filter(Number.isFinite);
  const avg =
    readCredits.reduce((a, b) => a + b, 0) / (readCredits.length || 1);
  const summary = {
    readModel,
    effort,
    images: results.length,
    errors: results.filter((r) => r.error).length,
    accuracy: pct(results.filter((r) => r.ok).length, results.length),
    byStyle,
    readP50: quantile(readMs, 0.5),
    readP90: quantile(readMs, 0.9),
    readUsdAvg: Number((avg * 0.005).toFixed(5)),
    wrong: results.filter((r) => !r.ok).map((r) => r.file),
  };
  console.log(JSON.stringify(summary, null, 2));
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const outDir = join(here, 'results');
  mkdirSync(outDir, { recursive: true });
  const out = join(outDir, `${stamp}-photo-${readModel}-${effort}.json`);
  writeFileSync(out, JSON.stringify({ summary, results }, null, 2));
  console.log(`wrote ${out}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
