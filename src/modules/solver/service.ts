import { and, asc, count, desc, eq, gte, isNull, like, ne } from 'drizzle-orm';

import type { ChatProvider } from '@/core/ai/chat';
import { failureCode } from '@/core/ai/solver-models';
import { db } from '@/core/db';
import { envConfigs } from '@/config';
import {
  funnelEvent,
  solveMessage,
  solveThread,
  type SolveMessage,
} from '@/config/db/schema';
import { getUuid } from '@/lib/hash';
import {
  parseSolverBlock,
  splitSolverText,
  type SolverBlock,
} from '@/lib/solver/answer';
import { verifySolverAnswer, type CheckResult } from '@/lib/solver/check';
import { buildSolveBoard } from '@/lib/solver/graph';
import { solverMessages, type SolverTurn } from '@/lib/solver/prompt';
import {
  SOLVE_DAILY_LIMITS,
  type PracticeSummary,
  type SolveBlockReason,
  type SolveEvent,
  type SolveIntent,
  type SolveMessageView,
  type SolvePlan,
  type SolveQuota,
  type SolveThreadSummary,
  type SolveThreadView,
  type SolveVideo,
} from '@/lib/solver/types';

/**
 * The step-by-step solver behind /solve (docs/SOLVER_PLAN.md §1, §3).
 *
 * Callers (API routes) resolve who is asking — user, guest cookie, plan —
 * and hand in a chat provider; this module owns storage, quotas, the model
 * call and the TypeScript check that runs on every final answer.
 */

/** Guests behind one IP (a school, a library) share this daily ceiling. */
const GUEST_IP_DAILY_LIMIT = 30;

/** Default when no target is named (src/core/ai/solver-models.ts picks). */
export const SOLVER_MODEL = 'deepseek-flash';
/** Kie backup only: race a twin request if no token has come by then. */
export const SOLVER_HEDGE_AFTER_MS = 7_000;
/**
 * How long a finished answer may wait for its video card. The match starts
 * with the solve and is usually done first; past this the answer ships
 * without a card and keeps the plain "Make a video" button.
 */
const VIDEO_GRACE_MS = 2_500;
/** Reasoning is sent to the page in chunks at most this often. */
const THINKING_FLUSH_MS = 150;

export type SolveViewer = {
  userId?: string;
  guestId: string;
  ipHash: string;
  plan: SolvePlan;
};

function startOfUtcDay(now = new Date()): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}

export async function hashIp(ip: string): Promise<string> {
  if (!ip) return '';
  const data = new TextEncoder().encode(`${envConfigs.auth_secret}|${ip}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)]
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Questions asked today: user turns, failed answers excluded. */
async function countToday(
  where: ReturnType<typeof eq> | ReturnType<typeof and>
) {
  const [row] = await db()
    .select({ n: count() })
    .from(solveMessage)
    .where(
      and(
        where,
        eq(solveMessage.role, 'user'),
        ne(solveMessage.intent, 'practice'),
        ne(solveMessage.status, 'error'),
        gte(solveMessage.createdAt, startOfUtcDay())
      )
    );
  return Number(row?.n ?? 0);
}

export async function getSolveQuota(viewer: SolveViewer): Promise<SolveQuota> {
  const limit = SOLVE_DAILY_LIMITS[viewer.plan];
  const used = viewer.userId
    ? await countToday(eq(solveMessage.userId, viewer.userId))
    : await countToday(
        and(
          eq(solveMessage.guestId, viewer.guestId),
          isNull(solveMessage.userId)
        )
      );
  return {
    plan: viewer.plan,
    used,
    limit,
    remaining: Math.max(0, limit - used),
  };
}

/** Why this viewer may not ask now, if anything. */
export async function solveBlockReason(
  viewer: SolveViewer,
  quota: SolveQuota
): Promise<SolveBlockReason | undefined> {
  if (quota.remaining > 0) {
    if (viewer.userId || !viewer.ipHash) return undefined;
    const fromIp = await countToday(
      and(eq(solveMessage.ipHash, viewer.ipHash), isNull(solveMessage.userId))
    );
    return fromIp >= GUEST_IP_DAILY_LIMIT ? 'SIGN_IN_REQUIRED' : undefined;
  }
  if (viewer.plan === 'guest') return 'SIGN_IN_REQUIRED';
  if (viewer.plan === 'free') return 'UPGRADE_REQUIRED';
  return 'DAILY_LIMIT';
}

/** Guest threads follow the visitor into the account they sign in to. */
export async function adoptGuestThreads(userId: string, guestId: string) {
  if (!guestId) return;
  await db()
    .update(solveThread)
    .set({ userId, guestId: null })
    .where(and(eq(solveThread.guestId, guestId), isNull(solveThread.userId)));
}

function ownerWhere(viewer: SolveViewer) {
  return viewer.userId
    ? eq(solveThread.userId, viewer.userId)
    : and(eq(solveThread.guestId, viewer.guestId), isNull(solveThread.userId));
}

export async function listSolveThreads(
  viewer: SolveViewer,
  limit = 30
): Promise<SolveThreadSummary[]> {
  const rows = await db()
    .select({
      id: solveThread.id,
      title: solveThread.title,
      updatedAt: solveThread.updatedAt,
    })
    .from(solveThread)
    .where(ownerWhere(viewer))
    .orderBy(desc(solveThread.updatedAt))
    .limit(limit);
  return rows.map((row: { id: string; title: string; updatedAt: Date }) => ({
    id: row.id,
    title: row.title || 'Untitled problem',
    updatedAt: row.updatedAt.toISOString(),
  }));
}

export async function findThread(viewer: SolveViewer, threadId: string) {
  const [thread] = await db()
    .select()
    .from(solveThread)
    .where(and(eq(solveThread.id, threadId), ownerWhere(viewer)));
  return thread;
}

type StoredBlock = Partial<SolverBlock> & {
  verification?: CheckResult;
  practice?: PracticeSummary;
  video?: SolveVideo | null;
};

export function messageView(row: SolveMessage): SolveMessageView {
  let block: StoredBlock | undefined;
  if (row.block) {
    try {
      block = JSON.parse(row.block) as StoredBlock;
    } catch {
      block = undefined;
    }
  }
  const board = block?.graph ? buildSolveBoard(block.graph) : undefined;
  return {
    id: row.id,
    role: row.role === 'assistant' ? 'assistant' : 'user',
    intent: (row.intent as SolveIntent) || 'solve',
    content: row.content,
    createdAt: row.createdAt.toISOString(),
    status: row.status === 'error' ? 'error' : 'done',
    ...(block?.readAs ? { readAs: block.readAs } : {}),
    ...(block?.answer ? { answer: block.answer } : {}),
    ...(block?.verification ? { check: block.verification } : {}),
    ...(board ? { board } : {}),
    ...(block?.practice ? { practice: block.practice } : {}),
    ...(block?.video !== undefined ? { video: block.video } : {}),
  };
}

export async function getSolveThread(
  viewer: SolveViewer,
  threadId: string
): Promise<SolveThreadView | undefined> {
  const thread = await findThread(viewer, threadId);
  if (!thread) return undefined;
  const rows = await db()
    .select()
    .from(solveMessage)
    .where(
      and(
        eq(solveMessage.threadId, thread.id),
        ne(solveMessage.status, 'error')
      )
    )
    .orderBy(asc(solveMessage.createdAt));
  return {
    id: thread.id,
    title: thread.title || 'Untitled problem',
    updatedAt: thread.updatedAt.toISOString(),
    messages: rows.map(messageView),
  };
}

export async function deleteSolveThread(viewer: SolveViewer, threadId: string) {
  const thread = await findThread(viewer, threadId);
  if (!thread) return false;
  await db().delete(solveThread).where(eq(solveThread.id, thread.id));
  return true;
}

/** Photos read today (step 1.5); logged as `photo_read` funnel events. */
export async function countPhotoReadsToday(viewer: SolveViewer) {
  const [row] = await db()
    .select({ n: count() })
    .from(funnelEvent)
    .where(
      and(
        eq(funnelEvent.name, 'photo_read'),
        viewer.userId
          ? eq(funnelEvent.userId, viewer.userId)
          : and(
              eq(funnelEvent.guestId, viewer.guestId),
              isNull(funnelEvent.userId)
            ),
        gte(funnelEvent.createdAt, startOfUtcDay())
      )
    );
  return Number(row?.n ?? 0);
}

/**
 * Video-maker matches today, logged as `video_match` funnel events: this
 * viewer's own, and (guests) everyone's behind the same address.
 */
export async function countVideoMatchesToday(
  viewer: SolveViewer
): Promise<{ own: number; ip: number }> {
  const today = and(
    eq(funnelEvent.name, 'video_match'),
    gte(funnelEvent.createdAt, startOfUtcDay())
  );
  const rows = async (where: ReturnType<typeof and>) => {
    const [row] = await db()
      .select({ n: count() })
      .from(funnelEvent)
      .where(and(today, where));
    return Number(row?.n ?? 0);
  };
  if (viewer.userId)
    return { own: await rows(eq(funnelEvent.userId, viewer.userId)), ip: 0 };
  return {
    own: await rows(
      and(eq(funnelEvent.guestId, viewer.guestId), isNull(funnelEvent.userId))
    ),
    ip: viewer.ipHash
      ? await rows(
          and(
            isNull(funnelEvent.userId),
            like(funnelEvent.meta, `%"ip":"${viewer.ipHash}"%`)
          )
        )
      : 0,
  };
}

export async function logFunnelEvent(params: {
  name: string;
  userId?: string;
  guestId?: string;
  path?: string;
  meta?: Record<string, unknown>;
}) {
  await db()
    .insert(funnelEvent)
    .values({
      id: getUuid(),
      name: params.name.slice(0, 64),
      userId: params.userId ?? null,
      guestId: params.guestId ?? null,
      path: (params.path ?? '').slice(0, 255),
      meta: params.meta ? JSON.stringify(params.meta).slice(0, 2000) : null,
    });
}

/** What the model is asked, per intent. Follow-ups lean on the thread. */
function intentPrompt(intent: SolveIntent, question: string): string {
  switch (intent) {
    case 'similar':
      return 'Write one new practice problem that uses the same skill as the last problem, with different numbers. Put the problem on the first line in bold, then solve it step by step in the usual format.';
    case 'explain':
      return 'Explain the last solution again, more slowly and simply, for a student who got stuck. Say why each step works. Keep the same final answer and the usual format.';
    default:
      return question;
  }
}

/** Title shown in history before the model names the thread. */
function provisionalTitle(question: string): string {
  const flat = question.replace(/\s+/g, ' ').trim();
  return flat.length > 60 ? `${flat.slice(0, 57)}…` : flat;
}

export type SolveRun = {
  viewer: SolveViewer;
  provider: ChatProvider;
  model?: string;
  reasoningEffort?: 'low' | 'medium' | 'high';
  threadId?: string;
  question: string;
  intent: SolveIntent;
  quota: SolveQuota;
  /**
   * Finds the film that pictures a problem (null: none). Injected by the
   * route: templates belong to another module, and a failure here never
   * touches the answer.
   */
  matchVideo?: (
    problem: string,
    previous?: string
  ) => Promise<SolveVideo | null>;
  send: (event: SolveEvent) => void;
  signal?: AbortSignal;
};

/** The value once it arrives, or undefined after `ms`; never rejects. */
function settleWithin<T>(
  promise: Promise<T> | undefined,
  ms: number
): Promise<T | undefined> {
  if (!promise) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(undefined), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(undefined);
      }
    );
  });
}

/**
 * One question → one streamed, checked answer. The user turn is stored
 * first, so it counts against the quota even while the answer streams;
 * a failed answer marks it `error` and gives the question back.
 */
export async function runSolve(run: SolveRun) {
  const { viewer, send } = run;
  const model = run.model || SOLVER_MODEL;
  const now = new Date();

  let thread = run.threadId
    ? await findThread(viewer, run.threadId)
    : undefined;
  if (run.threadId && !thread) throw new Error('Thread not found');
  if (!thread) {
    [thread] = await db()
      .insert(solveThread)
      .values({
        id: getUuid(),
        userId: viewer.userId ?? null,
        guestId: viewer.userId ? null : viewer.guestId,
        title: provisionalTitle(run.question),
        createdAt: now,
        updatedAt: now,
      })
      .returning();
  }

  const history = await db()
    .select({ role: solveMessage.role, content: solveMessage.content })
    .from(solveMessage)
    .where(
      and(
        eq(solveMessage.threadId, thread.id),
        ne(solveMessage.status, 'error')
      )
    )
    .orderBy(desc(solveMessage.createdAt))
    .limit(6);
  const turns: SolverTurn[] = history
    .reverse()
    .map((row: { role: string; content: string }) => ({
      role: row.role === 'assistant' ? 'assistant' : 'user',
      content: row.content,
    }));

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
      intent: run.intent,
      content: run.question,
      createdAt: now,
    })
    .returning();

  const quota: SolveQuota = {
    ...run.quota,
    used: run.quota.used + 1,
    remaining: Math.max(0, run.quota.remaining - 1),
  };
  send({
    type: 'start',
    threadId: thread.id,
    userMessage: messageView(userRow),
    quota,
  });

  const started = Date.now();
  // Follow-ups ("why?") are matched with the question before them.
  const video =
    run.intent === 'solve'
      ? run.matchVideo?.(
          run.question,
          [...turns].reverse().find((turn) => turn.role === 'user')?.content
        )
      : undefined;
  // Marked handled now: an early failure must not surface as unhandled.
  video?.catch(() => undefined);
  let firstTokenMs: number | undefined;
  let accumulated = '';
  let sent = 0;
  // The model's reasoning, shown while the user waits (it is not stored).
  let thinking = '';
  let thinkingFlushed = 0;
  const flushThinking = () => {
    if (!thinking) return;
    send({ type: 'thinking', text: thinking });
    thinking = '';
    thinkingFlushed = Date.now();
  };
  try {
    const input = {
      model,
      messages: solverMessages(turns, intentPrompt(run.intent, run.question)),
      ...(run.reasoningEffort ? { reasoningEffort: run.reasoningEffort } : {}),
      // Kie backup only: no token after 7 s, race a twin request (first-token
      // time is heavy-tailed on Kie, 4–27 s for the same prompt).
      hedgeAfterMs: SOLVER_HEDGE_AFTER_MS,
      onReasoning: (delta: string) => {
        if (firstTokenMs !== undefined) return;
        thinking += delta;
        if (Date.now() - thinkingFlushed >= THINKING_FLUSH_MS) flushThinking();
      },
      signal: run.signal,
    };
    const onDelta = (delta: string) => {
      if (firstTokenMs === undefined) {
        flushThinking();
        firstTokenMs = Date.now() - started;
      }
      accumulated += delta;
      const { display } = splitSolverText(accumulated);
      if (display.length > sent) {
        send({ type: 'delta', text: display.slice(sent) });
        sent = display.length;
      }
    };
    const result = run.provider.stream
      ? await run.provider.stream(input, onDelta)
      : await run.provider.complete(input).then((done) => {
          onDelta(done.content);
          return done;
        });
    const totalMs = Date.now() - started;
    const { display, block: rawBlock } = splitSolverText(result.content);
    const block = parseSolverBlock(rawBlock);
    const verification = block
      ? verifySolverAnswer(block.answer, block.check)
      : undefined;
    const film = await settleWithin(video, VIDEO_GRACE_MS);
    const stored: StoredBlock | undefined =
      block || film !== undefined
        ? {
            ...block,
            ...(block ? { verification } : {}),
            ...(film !== undefined ? { video: film } : {}),
          }
        : undefined;
    const [assistantRow] = await db()
      .insert(solveMessage)
      .values({
        id: getUuid(),
        threadId: thread.id,
        ...owner,
        role: 'assistant',
        intent: run.intent,
        content: display,
        block: stored ? JSON.stringify(stored) : null,
        checkStatus: verification?.status ?? 'unchecked',
        model: result.model || model,
        provider: result.provider,
        providerMillicredits:
          result.usage?.providerCredits === undefined
            ? null
            : Math.round(result.usage.providerCredits * 1000),
        firstTokenMs: firstTokenMs ?? null,
        totalMs,
      })
      .returning();
    // The first answer names the thread; follow-ups keep that name.
    const title =
      turns.length === 0 && block?.title ? block.title : thread.title;
    await db()
      .update(solveThread)
      .set({ title, updatedAt: new Date() })
      .where(eq(solveThread.id, thread.id));
    send({
      type: 'done',
      threadId: thread.id,
      title,
      message: messageView(assistantRow),
      quota,
    });
  } catch (error) {
    await db()
      .update(solveMessage)
      .set({ status: 'error' })
      .where(eq(solveMessage.id, userRow.id));
    // Failures used to be silent (2026-12-16 to 12-18 every answer failed and
    // nobody knew); one row per failure makes them countable.
    await logFunnelEvent({
      name: 'solve_error',
      userId: viewer.userId,
      guestId: viewer.guestId,
      path: '/solve',
      meta: {
        // The visitor left: not a failure of ours (alerts skip it).
        code: run.signal?.aborted ? 'aborted' : failureCode(error),
        provider: run.provider.name,
        intent: run.intent,
        ms: Date.now() - started,
        shown: firstTokenMs !== undefined,
      },
    }).catch(() => undefined);
    throw error;
  }
}
