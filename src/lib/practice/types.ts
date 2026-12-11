import type { BoardSpec } from '@/lib/board/spec';
import type { SolverGraph } from '@/lib/solver/answer';
import type { CheckStatus } from '@/lib/solver/check';
import type {
  PracticeSummary,
  SolveMessageView,
  SolvePlan,
} from '@/lib/solver/types';

export type { PracticeSummary };

/**
 * Practice tests (docs/SOLVER_PLAN.md §3, §6 step 2): multiple-choice
 * questions whose correct choice passed the program check and whose wrong
 * choices failed it. Shared by the generator, /api/practice and the player.
 */

/** Tests per UTC day: the second one is a wall, like math-gpt. */
export const PRACTICE_DAILY_LIMITS: Record<SolvePlan, number> = {
  guest: 1,
  free: 1,
  paid: 20,
};

export const PRACTICE_COUNTS = [5, 10, 20] as const;
export type PracticeCount = (typeof PRACTICE_COUNTS)[number];

export const PRACTICE_DIFFICULTIES = [
  'mixed',
  'easy',
  'medium',
  'hard',
] as const;
export type PracticeDifficulty = (typeof PRACTICE_DIFFICULTIES)[number];

/** One question as stored (choices already shuffled). */
export type PracticeQuestion = {
  id: string;
  unit?: string;
  /** Markdown with TeX. */
  q: string;
  /** Four choices, Markdown with TeX. */
  choices: string[];
  correct: number;
  /** Worked solution, Markdown with TeX. */
  steps: string;
  graph?: SolverGraph;
  check: { status: CheckStatus; note: string };
};

/** A question as the player gets it: the graph already built. */
export type PracticeQuestionView = Omit<PracticeQuestion, 'graph'> & {
  board?: BoardSpec;
};

export type PracticeTestView = {
  id: string;
  title: string;
  topic: string;
  exam?: string;
  createdAt: string;
  questions: PracticeQuestionView[];
};

export type PracticeRequest = {
  threadId?: string;
  /** Free text ("derivatives of trig functions"); empty with `fromThread`. */
  topic?: string;
  /** Build the topic from the thread's last problem. */
  fromThread?: boolean;
  exam?: string;
  /** Unit slugs of `exam`; empty means every unit, by weight. */
  units?: string[];
  count?: number;
  difficulty?: PracticeDifficulty;
  /** The user bubble's text, in the page's language. */
  label?: string;
};

export type PracticeEvent =
  | {
      type: 'start';
      threadId: string;
      userMessage: SolveMessageView;
      total: number;
    }
  | { type: 'progress'; ready: number; total: number }
  | {
      type: 'done';
      threadId: string;
      title: string;
      message: SolveMessageView;
    }
  | { type: 'error'; message: string };
