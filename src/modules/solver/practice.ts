import { and, count, desc, eq, gte, isNull } from 'drizzle-orm';

import type { ChatProvider } from '@/core/ai/chat';
import { failureCode } from '@/core/ai/solver-models';
import { db } from '@/core/db';
import { practiceTest, solveMessage, solveThread } from '@/config/db/schema';
import { getUuid } from '@/lib/hash';
import { allocateQuestions, findExam } from '@/lib/practice/exams';
import {
  parsePracticeReply,
  planBatches,
  PRACTICE_SYSTEM_PROMPT,
  practiceUserPrompt,
  unitsWithScope,
  verifyPracticeQuestion,
  type PracticeSlot,
} from '@/lib/practice/generate';
import {
  PRACTICE_DAILY_LIMITS,
  type PracticeDifficulty,
  type PracticeEvent,
  type PracticeQuestion,
  type PracticeSummary,
  type PracticeTestView,
} from '@/lib/practice/types';
import { practiceTestView } from '@/lib/practice/view';
import type { SolveBlockReason } from '@/lib/solver/types';

import {
  findThread,
  logFunnelEvent,
  messageView,
  type SolveViewer,
} from './service';

/**
 * Practice tests (docs/SOLVER_PLAN.md §3, §6 step 2). A test is a pair of
 * turns in a solve thread — the request and a card pointing at a
 * `practice_test` row — so it shows in history and opens in the workspace's
 * right panel. Questions are generated in parallel batches, and only those
 * that pass `verifyPracticeQuestion` are kept.
 */

export const PRACTICE_MODEL = 'deepseek-flash';
const BATCH_SIZE = 5;

function startOfUtcDay(now = new Date()): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}

export async function countPracticeToday(viewer: SolveViewer) {
  const [row] = await db()
    .select({ n: count() })
    .from(practiceTest)
    .where(
      and(
        viewer.userId
          ? eq(practiceTest.userId, viewer.userId)
          : and(
              eq(practiceTest.guestId, viewer.guestId),
              isNull(practiceTest.userId)
            ),
        gte(practiceTest.createdAt, startOfUtcDay())
      )
    );
  return Number(row?.n ?? 0);
}

export function practiceBlockReason(
  viewer: SolveViewer,
  used: number
): SolveBlockReason | undefined {
  if (used < PRACTICE_DAILY_LIMITS[viewer.plan]) return undefined;
  if (viewer.plan === 'guest') return 'SIGN_IN_REQUIRED';
  if (viewer.plan === 'free') return 'UPGRADE_REQUIRED';
  return 'DAILY_LIMIT';
}

/** Anyone with the id may open a test: it is the share link. */
export async function getPracticeTest(
  id: string
): Promise<PracticeTestView | undefined> {
  const [row] = await db()
    .select()
    .from(practiceTest)
    .where(eq(practiceTest.id, id));
  if (!row) return undefined;
  let questions: PracticeQuestion[] = [];
  try {
    questions = JSON.parse(row.questions) as PracticeQuestion[];
  } catch {
    return undefined;
  }
  return practiceTestView({
    ...row,
    createdAt: row.createdAt.toISOString(),
    questions,
  });
}

export type PracticeRun = {
  viewer: SolveViewer;
  provider: ChatProvider;
  model?: string;
  threadId?: string;
  topic: string;
  fromThread: boolean;
  exam?: string;
  units?: string[];
  count: number;
  difficulty: PracticeDifficulty;
  label?: string;
  send: (event: PracticeEvent) => void;
  signal?: AbortSignal;
};

/** The problem a "Practice test on this" chip is about. */
async function threadTopic(threadId: string): Promise<string | undefined> {
  const [row] = await db()
    .select({ content: solveMessage.content })
    .from(solveMessage)
    .where(
      and(
        eq(solveMessage.threadId, threadId),
        eq(solveMessage.role, 'user'),
        eq(solveMessage.intent, 'solve'),
        eq(solveMessage.status, 'done')
      )
    )
    .orderBy(desc(solveMessage.createdAt))
    .limit(1);
  return row?.content;
}

type Generated = {
  questions: PracticeQuestion[];
  title?: string;
  credits: number;
};

/** One model call for one batch; failures cost the batch, not the test. */
async function generateBatch(
  run: PracticeRun,
  slots: PracticeSlot[],
  examName: string | undefined,
  topic: string
): Promise<Generated> {
  try {
    const result = await run.provider.stream!(
      {
        model: run.model || PRACTICE_MODEL,
        messages: [
          { role: 'system', content: PRACTICE_SYSTEM_PROMPT },
          {
            role: 'user',
            content: practiceUserPrompt({
              topic,
              examName,
              slots,
              difficulty: run.difficulty,
            }),
          },
        ],
        // The effort is set per target by SolverFallbackProvider (DeepSeek
        // low: 36/36 through the gate; Kie backup medium), see
        // src/core/ai/solver-models.ts. This is the fallback for a bare
        // provider: on Gemini flash, low wrote ~20% wrong answer keys.
        reasoningEffort: 'medium',
        maxTokens: 10000,
        // Kie backup only: medium thinks before its first token, hedge late.
        hedgeAfterMs: 30_000,
        signal: run.signal,
      },
      () => undefined
    );
    const parsed = parsePracticeReply(result.content);
    const questions: PracticeQuestion[] = [];
    for (const raw of parsed.questions) {
      const verdict = verifyPracticeQuestion(raw, getUuid().slice(0, 8));
      if (verdict.ok) questions.push(verdict.question);
    }
    return {
      questions,
      title: parsed.title,
      credits: result.usage?.providerCredits ?? 0,
    };
  } catch (error) {
    if (run.signal?.aborted) throw error;
    console.error('[practice] batch failed', error);
    await logFunnelEvent({
      name: 'practice_batch_error',
      userId: run.viewer.userId,
      guestId: run.viewer.guestId,
      path: '/practice',
      meta: { code: failureCode(error), provider: run.provider.name },
    }).catch(() => undefined);
    return { questions: [], credits: 0 };
  }
}

/**
 * Request in, test out: store the request turn, generate every batch in
 * parallel (one spare question each), refill once if checks dropped too
 * many, store the test and the card turn.
 */
export async function runPractice(run: PracticeRun) {
  const { viewer, send } = run;
  const started = Date.now();

  let thread = run.threadId
    ? await findThread(viewer, run.threadId)
    : undefined;
  if (run.threadId && !thread) throw new Error('Thread not found');

  let topic = run.topic;
  if (run.fromThread && thread) {
    const problem = await threadTopic(thread.id);
    if (problem) {
      topic = `Questions that practice the same skills as this problem, with different functions and numbers: "${problem.slice(0, 600)}"`;
    }
  }
  const exam = findExam(run.exam);
  const examUnits = exam
    ? exam.units.filter(
        (u) =>
          u.verifiable !== false &&
          (!run.units?.length || run.units.includes(u.slug))
      )
    : [];
  const unitCounts = exam
    ? unitsWithScope(examUnits, allocateQuestions(examUnits, run.count))
    : undefined;
  const label =
    run.label?.trim().slice(0, 200) ||
    `Practice test: ${exam ? exam.name : topic.slice(0, 80)} (${run.count} questions)`;

  const now = new Date();
  if (!thread) {
    [thread] = await db()
      .insert(solveThread)
      .values({
        id: getUuid(),
        userId: viewer.userId ?? null,
        guestId: viewer.userId ? null : viewer.guestId,
        title: label.slice(0, 90),
        createdAt: now,
        updatedAt: now,
      })
      .returning();
  }
  const owner = {
    userId: viewer.userId ?? null,
    guestId: viewer.guestId || null,
    ipHash: viewer.ipHash,
  };
  const [userRow] = await db()
    .insert(solveMessage)
    .values({
      id: getUuid(),
      threadId: thread.id,
      ...owner,
      role: 'user',
      intent: 'practice',
      content: label,
      createdAt: now,
    })
    .returning();
  send({
    type: 'start',
    threadId: thread.id,
    userMessage: messageView(userRow),
    total: run.count,
  });

  try {
    const batches = planBatches(unitCounts, run.count, BATCH_SIZE);
    let ready = 0;
    let credits = 0;
    let title: string | undefined;
    const results = await Promise.all(
      batches.map(async (slots) => {
        const got = await generateBatch(run, slots, exam?.name, topic);
        credits += got.credits;
        title ??= got.title;
        ready = Math.min(run.count, ready + got.questions.length);
        send({ type: 'progress', ready, total: run.count });
        return got.questions;
      })
    );
    // Each batch's own share first (keeps the unit mix), then spares.
    const kept: PracticeQuestion[] = [];
    const spares: PracticeQuestion[] = [];
    results.forEach((questions, i) => {
      const share = batches[i].length - 1;
      kept.push(...questions.slice(0, share));
      spares.push(...questions.slice(share));
    });
    while (kept.length < run.count && spares.length) kept.push(spares.shift()!);

    if (kept.length < run.count) {
      const missing = run.count - kept.length;
      const counts = new Map<string, number>();
      for (const q of kept)
        if (q.unit) counts.set(q.unit, (counts.get(q.unit) ?? 0) + 1);
      const short = unitCounts
        ?.map((u) => ({
          ...u,
          count: Math.max(0, u.count - (counts.get(u.name) ?? 0)),
        }))
        .filter((u) => u.count > 0);
      const refill = planBatches(
        short?.length ? short : undefined,
        missing,
        missing
      )[0];
      const got = await generateBatch(run, refill, exam?.name, topic);
      credits += got.credits;
      kept.push(...got.questions.slice(0, missing));
      send({ type: 'progress', ready: kept.length, total: run.count });
    }
    if (kept.length === 0)
      throw new Error('No practice question passed the check');

    const testTitle = (
      exam
        ? `${exam.name}${examUnits.length === 1 ? `: ${examUnits[0].name}` : ''} practice test`
        : title || 'Practice test'
    ).slice(0, 120);
    const testId = getUuid();
    await db()
      .insert(practiceTest)
      .values({
        id: testId,
        userId: viewer.userId ?? null,
        guestId: viewer.userId ? null : viewer.guestId,
        threadId: thread.id,
        title: testTitle,
        topic: run.fromThread ? 'thread' : topic.slice(0, 500),
        exam: exam?.slug ?? '',
        questions: JSON.stringify(kept),
        model: run.model || PRACTICE_MODEL,
        providerMillicredits: Math.round(credits * 1000),
        totalMs: Date.now() - started,
      });
    const summary: PracticeSummary = {
      id: testId,
      title: testTitle,
      count: kept.length,
    };
    const [assistantRow] = await db()
      .insert(solveMessage)
      .values({
        id: getUuid(),
        threadId: thread.id,
        ...owner,
        role: 'assistant',
        intent: 'practice',
        content: `${testTitle} — ${kept.length} questions.`,
        block: JSON.stringify({ practice: summary }),
        checkStatus: 'verified',
        model: run.model || PRACTICE_MODEL,
        provider: run.provider.name,
        providerMillicredits: Math.round(credits * 1000),
        totalMs: Date.now() - started,
      })
      .returning();
    await db()
      .update(solveThread)
      .set({ updatedAt: new Date() })
      .where(eq(solveThread.id, thread.id));
    send({
      type: 'done',
      threadId: thread.id,
      title: thread.title,
      message: messageView(assistantRow),
    });
  } catch (error) {
    await db()
      .update(solveMessage)
      .set({ status: 'error' })
      .where(eq(solveMessage.id, userRow.id));
    // One row per test that never arrived (batches log their own).
    await logFunnelEvent({
      name: 'practice_error',
      userId: viewer.userId,
      guestId: viewer.guestId,
      path: '/practice',
      meta: {
        // The visitor left: not a failure of ours (alerts skip it).
        code: run.signal?.aborted ? 'aborted' : failureCode(error),
        provider: run.provider.name,
        ms: Date.now() - started,
      },
    }).catch(() => undefined);
    throw error;
  }
}
