import { findExam } from './exams';
import ab from './samples/ap-calculus-ab.json';
import bc from './samples/ap-calculus-bc.json';
import precalc from './samples/ap-precalculus.json';
import type { PracticeQuestion } from './types';
import { practiceTestView } from './view';

/**
 * Sample tests rendered into the /practice-tests pages. They were written by
 * the same generator and passed the same answer-key checks as a live test
 * (`SAVE=1 node --import tsx scripts/solver-eval/run-practice-eval.ts`).
 */
const SAMPLES: Record<string, PracticeQuestion[]> = {
  'ap-calculus-ab': ab as PracticeQuestion[],
  'ap-calculus-bc': bc as PracticeQuestion[],
  'ap-precalculus': precalc as PracticeQuestion[],
};

/** Fixed so the page renders the same on the server and in the browser. */
const SAMPLE_DATE = '2026-12-10T00:00:00.000Z';

export function samplePracticeTest(exam: string) {
  const preset = findExam(exam);
  const questions = SAMPLES[exam];
  if (!preset || !questions) return undefined;
  return practiceTestView({
    id: `sample-${exam}`,
    title: `${preset.name} sample practice test`,
    topic: preset.name,
    exam,
    createdAt: SAMPLE_DATE,
    questions,
  });
}

/** A mixed sample for the hub: a few questions from every exam. */
export function mixedSamplePracticeTest() {
  const questions = [
    ...SAMPLES['ap-calculus-ab'].slice(0, 4),
    ...SAMPLES['ap-precalculus'].slice(0, 3),
    ...SAMPLES['ap-calculus-bc'].slice(0, 3),
  ].map((q, i) => ({ ...q, id: `mixed-${i}` }));
  return practiceTestView({
    id: 'sample-mixed',
    title: 'Sample math practice test',
    topic: 'Calculus and precalculus',
    createdAt: SAMPLE_DATE,
    questions,
  });
}
