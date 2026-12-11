import { findExam, PRACTICE_EXAMS } from '@/lib/practice/exams';
import { PRACTICE_DAILY_LIMITS } from '@/lib/practice/types';

/**
 * Copy for /practice-tests and /practice-tests/<exam>. These pages are
 * English only (docs/SOLVER_SITE_ARCHITECTURE.md §2: the AP keywords have no
 * Chinese audience), so the copy lives here instead of messages/*.json.
 * Unit lists and limits come from the code, never typed twice.
 */

export type PracticeFaq = { key: string; question: string; answer: string };

export const PRACTICE_TRADEMARK =
  'AP® and SAT® are trademarks registered by the College Board, which is not affiliated with, and does not endorse, this site.';

const limits = PRACTICE_DAILY_LIMITS;
const perDay = (n: number) =>
  n === 1 ? 'one new test a day' : `${n} new tests a day`;

function sharedFaq(appName: string): PracticeFaq[] {
  return [
    {
      key: 'free',
      question: 'Is it free?',
      answer: `Yes. The sample test on this page is free and needs no account. ${
        limits.guest === limits.free
          ? `You can create ${perDay(limits.free)} for free, with or without an account`
          : `You can create ${perDay(limits.guest)} without an account and ${perDay(limits.free)} with a free account`
      }; ${appName} Unlimited raises that to ${limits.paid} a day.`,
    },
    {
      key: 'keys',
      question: 'How are the answer keys checked?',
      answer:
        'Every question is written with a check a program can run: the value of a limit, a derivative at a point, a definite integral, the roots of an equation. The program confirms the marked answer and confirms that none of the three wrong choices also passes. A question that fails is thrown away and replaced before the test reaches you.',
    },
    {
      key: 'real',
      question: 'Are these real exam questions?',
      answer:
        'No. Every question is newly written for practice. We do not copy released College Board questions.',
    },
    {
      key: 'format',
      question: 'Are there free-response questions?',
      answer:
        'Not yet. The tests are multiple choice only, with four choices per question, so they practice the multiple-choice section rather than a full mock exam.',
    },
    {
      key: 'after',
      question: 'What happens when I finish?',
      answer:
        'You see your score and how many you got right in each unit. "Practice my mistakes" builds a new test from the units you missed, and "Review answers" walks back through every question with its worked steps.',
    },
    {
      key: 'length',
      question: 'How long does a test take to make?',
      answer:
        'About 30 to 60 seconds. The questions are written in parallel and each answer key is checked as it arrives; you can watch the count go up.',
    },
  ];
}

export type PracticeHubCopy = {
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  h1: string;
  lead: string;
  examsTitle: string;
  sampleTitle: string;
  sampleLead: string;
  faq: PracticeFaq[];
};

export function practiceHubCopy(appName: string): PracticeHubCopy {
  return {
    metaTitle: `Free Math Practice Test Maker, Answers Checked | ${appName}`,
    metaDescription:
      'Make a math practice test on any topic in under a minute: 5, 10 or 20 multiple-choice questions with worked steps, every answer key checked by a program. AP Calculus AB, BC and Precalculus presets.',
    eyebrow: 'Practice tests',
    h1: 'Create a math practice test',
    lead: 'Type a topic, pick how many questions, and take the test right here. Every answer key is checked by a program before you see it, and every question comes with worked steps.',
    examsTitle: 'AP practice tests',
    sampleTitle: 'Try a sample test',
    sampleLead:
      'Ten questions from the AP presets below, made and checked the same way as yours.',
    faq: [
      {
        key: 'topics',
        question: 'What topics can I practice?',
        answer:
          'Algebra through calculus: equations and systems, functions, logarithms, trigonometry, limits, derivatives, integrals, differential equations and series. Describe the topic in a few words, like "chain rule" or "solving log equations".',
      },
      ...sharedFaq(appName),
      {
        key: 'exams',
        question: 'Do you have practice tests for AP exams?',
        answer: `Yes: ${PRACTICE_EXAMS.map((e) => e.name).join(', ')}. Each one lets you practice a single unit or take a mixed test spread across the units roughly as the exam weights them.`,
      },
    ],
  };
}

export type PracticeExamCopy = {
  slug: string;
  name: string;
  metaTitle: string;
  metaDescription: string;
  h1: string;
  lead: string;
  unitsTitle: string;
  mixedTitle: string;
  mixedLead: string;
  sampleTitle: string;
  sampleLead: string;
  coverTitle: string;
  coverLead: string;
  /** Units the College Board teaches that these tests leave out, and why. */
  notCovered?: string;
  howTitle: string;
  how: string[];
  faq: PracticeFaq[];
};

const NOT_COVERED: Record<string, string> = {
  'ap-precalculus':
    'Unit 4 of the course, Functions Involving Parameters, Vectors, and Matrices, is not assessed on the AP Precalculus Exam, so it is not included here.',
};

export function practiceExamCopy(
  slug: string,
  appName: string
): PracticeExamCopy | undefined {
  const exam = findExam(slug);
  if (!exam) return undefined;
  const units = exam.units.filter((u) => u.verifiable !== false);
  const unitNames = units.map((u) => u.name).join('; ');
  return {
    slug,
    name: exam.name,
    metaTitle: `${exam.name} Practice Test, Free with Steps | ${appName}`,
    metaDescription: `Free ${exam.name} practice test: multiple-choice questions by unit or mixed, worked steps for every answer, and answer keys checked by a program. ${units.length} units covered.`,
    h1: `${exam.name} Practice Test`,
    lead: `Free multiple-choice practice for ${exam.name}. Pick a unit or take a mixed test; every answer key is checked by a program before you see it, and every question has worked steps.`,
    unitsTitle: 'Practice one unit',
    mixedTitle: 'Mixed practice test',
    mixedLead: `Questions spread across all ${units.length} units, roughly as the exam weights them. Multiple choice only.`,
    sampleTitle: `Sample ${exam.name} questions`,
    sampleLead:
      'Ten questions made and checked the same way as a new test. Choose an answer, press Check, then look at the steps.',
    coverTitle: 'What these tests cover',
    coverLead: `The units follow the College Board course framework for ${exam.name}. Under each unit are the kinds of questions the tests ask.`,
    notCovered: NOT_COVERED[slug],
    howTitle: 'How to use it',
    how: [
      'Start with a mixed test of 10 to see where you stand.',
      'Open the results: the per-unit scores show which units need work.',
      'Press "Practice my mistakes", or pick a unit above, and repeat until the unit score holds.',
      'Use Show steps on every miss, not only the ones you guessed.',
    ],
    faq: [
      {
        key: 'units',
        question: `Which ${exam.name} units are covered?`,
        answer: `${unitNames}.${NOT_COVERED[slug] ? ` ${NOT_COVERED[slug]}` : ''}`,
      },
      {
        key: 'by-unit',
        question: 'Can I practice just one unit?',
        answer:
          'Yes. Each unit button above starts a test on that unit only. A mixed test spreads the questions across every unit, roughly as the exam weights them.',
      },
      ...sharedFaq(appName),
    ],
  };
}
