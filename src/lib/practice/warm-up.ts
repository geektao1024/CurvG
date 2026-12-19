import ab from './samples/ap-calculus-ab.json';
import bc from './samples/ap-calculus-bc.json';
import precalc from './samples/ap-precalculus.json';
import type { PracticeQuestion } from './types';

/**
 * Warm-up questions shown while a practice test is being written (about
 * 20-40 s). They are the checked sample questions from the /practice-tests
 * pages, so every answer key here already passed the generator's checks.
 * Only the JSON is imported: no board builder ends up in the client bundle.
 */
const BY_EXAM: Record<string, PracticeQuestion[]> = {
  'ap-calculus-ab': ab as PracticeQuestion[],
  'ap-calculus-bc': bc as PracticeQuestion[],
  'ap-precalculus': precalc as PracticeQuestion[],
};

/** The exam's own questions when there are any, otherwise all of them. */
export function warmUpQuestions(exam?: string): PracticeQuestion[] {
  const own = exam ? BY_EXAM[exam] : undefined;
  if (own?.length) return own;
  return Object.values(BY_EXAM).flat();
}
