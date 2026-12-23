import type { BoardSpec } from '@/lib/board/spec';

import type { SolverAnswer } from './answer';
import type { CheckStatus } from './check';

/** Shared by /api/solve and the workspace (docs/SOLVER_PLAN.md §1, §3). */

/** `practice` turns are written by /api/practice, never by /api/solve. */
export type SolveIntent = 'solve' | 'similar' | 'explain' | 'practice';
export const SOLVE_INTENTS: readonly SolveIntent[] = [
  'solve',
  'similar',
  'explain',
];

/** What a practice message in a thread points at (lib/practice). */
export type PracticeSummary = { id: string; title: string; count: number };

export type SolvePlan = 'guest' | 'free' | 'paid';

/** Daily limits (UTC day). Paid is a fair-use ceiling, never advertised. */
export const SOLVE_DAILY_LIMITS: Record<SolvePlan, number> = {
  guest: 3,
  free: 5,
  paid: 100,
};

export type SolveQuota = {
  plan: SolvePlan;
  used: number;
  limit: number;
  remaining: number;
};

/** Why a request was refused before any model call. */
export type SolveBlockReason =
  | 'SIGN_IN_REQUIRED'
  | 'UPGRADE_REQUIRED'
  | 'DAILY_LIMIT'
  | 'RATE_LIMITED';

/**
 * A film that pictures the solved problem (docs/SOLVER_PLAN.md §3): a video
 * template with its parameters filled from the problem, and one line on what
 * it shows. It built once before being offered.
 */
export type SolveVideo = {
  templateId: string;
  params: Record<string, string | number>;
  note: string;
};

export type SolveMessageView = {
  id: string;
  role: 'user' | 'assistant';
  intent: SolveIntent;
  content: string;
  createdAt: string;
  status: 'done' | 'error';
  readAs?: string;
  answer?: SolverAnswer;
  check?: { status: CheckStatus; note: string };
  board?: BoardSpec;
  practice?: PracticeSummary;
  /** null: no template pictures it. Absent: not matched (older answers). */
  video?: SolveVideo | null;
};

export type SolveThreadSummary = {
  id: string;
  title: string;
  updatedAt: string;
};

export type SolveThreadView = SolveThreadSummary & {
  messages: SolveMessageView[];
};

export type SolveRequest = {
  threadId?: string;
  question?: string;
  intent?: SolveIntent;
};

export type SolveEvent =
  | {
      type: 'start';
      threadId: string;
      userMessage: SolveMessageView;
      quota: SolveQuota;
    }
  /** The model's reasoning before the answer starts; shown, never stored. */
  | { type: 'thinking'; text: string }
  | { type: 'delta'; text: string }
  | {
      type: 'done';
      threadId: string;
      title: string;
      message: SolveMessageView;
      quota: SolveQuota;
    }
  | { type: 'error'; message: string };

/** GET /api/solve/threads: the sidebar's recent problems and today's quota. */
export type SolveThreadsData = {
  threads: SolveThreadSummary[];
  quota: SolveQuota;
  signedIn: boolean;
};
