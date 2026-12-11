import { buildSolveBoard } from '@/lib/solver/graph';

import type { PracticeQuestion, PracticeTestView } from './types';

/** A stored test as the player gets it: each graph built into a board. */
export function practiceTestView(test: {
  id: string;
  title: string;
  topic: string;
  exam?: string | null;
  createdAt: string;
  questions: PracticeQuestion[];
}): PracticeTestView {
  return {
    id: test.id,
    title: test.title,
    topic: test.topic,
    ...(test.exam ? { exam: test.exam } : {}),
    createdAt: test.createdAt,
    questions: test.questions.map(({ graph, ...q }) => {
      const board = graph ? buildSolveBoard(graph) : undefined;
      return board ? { ...q, board } : q;
    }),
  };
}
