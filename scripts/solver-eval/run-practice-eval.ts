/**
 * Step-2 practice-test eval (docs/SOLVER_PLAN.md §6): generate tests with the
 * production prompt and gate, and report how many questions pass, why the
 * rest were dropped, time per batch and cost. With SAVE=1 the first passing
 * questions of each exam are written to src/lib/practice/samples/<exam>.json
 * — the example test shown (server-rendered) on /practice-tests pages.
 *
 * Usage:
 *   node --import tsx scripts/solver-eval/run-practice-eval.ts
 *   EXAMS=ap-calculus-ab COUNT=10 TOPICS="chain rule" SAVE=1 \
 *     node --import tsx scripts/solver-eval/run-practice-eval.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { KieChatProvider } from '../../src/core/ai/kie-chat';
import {
  allocateQuestions,
  PRACTICE_EXAMS,
} from '../../src/lib/practice/exams';
import {
  parsePracticeReply,
  planBatches,
  PRACTICE_SYSTEM_PROMPT,
  practiceUserPrompt,
  unitsWithScope,
  verifyPracticeQuestion,
  type PracticeSlot,
} from '../../src/lib/practice/generate';
import type { PracticeQuestion } from '../../src/lib/practice/types';
import { apiKey, here, pct, quantile, root } from './grade';

async function main() {
  const count = Number(process.env.COUNT || 10);
  const effort = (process.env.EFFORT || 'medium') as 'low' | 'medium';
  const exams = (
    process.env.EXAMS ?? PRACTICE_EXAMS.map((e) => e.slug).join(',')
  )
    .split(',')
    .filter(Boolean);
  const topics = (process.env.TOPICS ?? '').split('|').filter(Boolean);
  const provider = new KieChatProvider({
    apiKey: apiKey(),
    maxAttempts: 2,
    requestTimeoutMs: 120_000,
    overallTimeoutMs: 180_000,
  });

  type Job = {
    name: string;
    examName?: string;
    topic: string;
    slots: PracticeSlot[];
  };
  const jobs: Job[] = [];
  for (const slug of exams) {
    const exam = PRACTICE_EXAMS.find((e) => e.slug === slug)!;
    const units = unitsWithScope(
      exam.units,
      allocateQuestions(exam.units, count)
    );
    for (const slots of planBatches(units, count)) {
      jobs.push({ name: slug, examName: exam.name, topic: '', slots });
    }
  }
  for (const topic of topics) {
    for (const slots of planBatches(undefined, count)) {
      jobs.push({ name: topic, topic, slots });
    }
  }

  const rows: Record<string, unknown>[] = [];
  const passed = new Map<string, PracticeQuestion[]>();
  await Promise.all(
    jobs.map(async (job, i) => {
      const started = Date.now();
      let firstMs: number | undefined;
      try {
        const result = await provider.stream(
          {
            model: process.env.MODEL || 'gemini-3.6-flash',
            messages: [
              { role: 'system', content: PRACTICE_SYSTEM_PROMPT },
              {
                role: 'user',
                content: practiceUserPrompt({
                  topic: job.topic,
                  examName: job.examName,
                  slots: job.slots,
                  difficulty: 'mixed',
                }),
              },
            ],
            reasoningEffort: effort,
            maxTokens: 10000,
            hedgeAfterMs: 30_000,
          },
          () => {
            firstMs ??= Date.now() - started;
          }
        );
        const parsed = parsePracticeReply(result.content);
        const reasons: string[] = [];
        const rejected: unknown[] = [];
        const ok: PracticeQuestion[] = [];
        for (const raw of parsed.questions) {
          const v = verifyPracticeQuestion(raw, `${i}-${ok.length}`);
          if (v.ok) ok.push(v.question);
          else {
            reasons.push(`${v.reason}:${raw.unit ?? ''}:${raw.q.slice(0, 70)}`);
            rejected.push({ reason: v.reason, raw });
          }
        }
        passed.set(job.name, [...(passed.get(job.name) ?? []), ...ok]);
        rows.push({
          job: job.name,
          asked: job.slots.length,
          parsed: parsed.questions.length,
          passed: ok.length,
          reasons,
          rejected,
          firstMs,
          totalMs: Date.now() - started,
          credits: result.usage?.providerCredits,
        });
        console.log(
          `${job.name} batch ${i}: asked ${job.slots.length}, parsed ${parsed.questions.length}, passed ${ok.length} in ${Date.now() - started}ms`
        );
        for (const r of reasons) console.log(`   ✗ ${r}`);
      } catch (error) {
        rows.push({ job: job.name, error: String(error) });
        console.log(`! ${job.name} batch ${i}: ${String(error).slice(0, 160)}`);
      }
    })
  );

  const ok = rows.filter((r) => !r.error);
  const asked = ok.reduce((a, r) => a + Number(r.asked), 0);
  const parsedN = ok.reduce((a, r) => a + Number(r.parsed), 0);
  const passedN = ok.reduce((a, r) => a + Number(r.passed), 0);
  const total = ok.map((r) => Number(r.totalMs));
  const credits = ok.map((r) => Number(r.credits)).filter(Number.isFinite);
  const summary = {
    effort,
    batches: rows.length,
    errors: rows.length - ok.length,
    asked,
    parsed: pct(parsedN, asked),
    passedOfParsed: pct(passedN, parsedN),
    passedOfAsked: pct(passedN, asked),
    testsFull: [...passed].map(
      ([k, v]) => `${k}: ${Math.min(v.length, count)}/${count}`
    ),
    batchP50: quantile(total, 0.5),
    batchMax: Math.max(...total),
    usdPerBatch: Number(
      (
        (credits.reduce((a, b) => a + b, 0) / (credits.length || 1)) *
        0.005
      ).toFixed(5)
    ),
  };
  console.log(JSON.stringify(summary, null, 2));
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  mkdirSync(join(here, 'results'), { recursive: true });
  writeFileSync(
    join(here, 'results', `${stamp}-practice-${effort}.json`),
    JSON.stringify(
      { summary, rows, passed: Object.fromEntries(passed) },
      null,
      2
    )
  );

  if (process.env.SAVE) {
    const dir = join(root, 'src/lib/practice/samples');
    mkdirSync(dir, { recursive: true });
    for (const slug of exams) {
      const questions = (passed.get(slug) ?? []).slice(0, count);
      writeFileSync(
        join(dir, `${slug}.json`),
        `${JSON.stringify(questions, null, 2)}\n`
      );
      console.log(`saved ${questions.length} sample questions for ${slug}`);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
