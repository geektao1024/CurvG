import { findExam } from '@/lib/practice/exams';
import type { CurveCategory } from '@/content/curves';

/**
 * Which AP practice test a page's topic is on. Labs, curves, calculators and
 * the unit circle link to it in English (the practice pages are English
 * only); topics no exam unit covers get no link.
 */
export type PracticeLink = {
  href: string;
  /** "AP Precalculus" */
  exam: string;
  /** The exam unit the topic belongs to. */
  unit: string;
};

type Target = readonly [exam: string, unit: string];

const PRECALC_TRIG: Target = ['ap-precalculus', 'trigonometric-polar'];
const PRECALC_POLY: Target = ['ap-precalculus', 'polynomial-rational'];
const BC_PARAMETRIC: Target = ['ap-calculus-bc', 'parametric-polar'];

export const LAB_EXAMS: Record<string, Target> = {
  'quadratic-transformations': PRECALC_POLY,
  'exponential-logarithm': ['ap-precalculus', 'exponential-logarithmic'],
  'unit-circle-sine': PRECALC_TRIG,
  'sinusoidal-function': PRECALC_TRIG,
  'derivative-tangent-slope': ['ap-calculus-ab', 'derivative-basics'],
  'monotonicity-extrema': ['ap-calculus-ab', 'analytical'],
  'zeros-bisection': ['ap-calculus-ab', 'limits'],
  'riemann-sum-area': ['ap-calculus-ab', 'integration'],
};

export const CALCULATOR_EXAMS: Record<string, Target> = {
  'derivative-calculator': ['ap-calculus-ab', 'derivative-basics'],
  'integral-calculator': ['ap-calculus-ab', 'integration'],
  'limit-calculator': ['ap-calculus-ab', 'limits'],
  'quadratic-equation-solver': PRECALC_POLY,
  'graphing-calculator': PRECALC_POLY,
};

export const CURVE_EXAMS: Partial<Record<CurveCategory, Target>> = {
  polar: PRECALC_TRIG,
  spiral: BC_PARAMETRIC,
  parametric: BC_PARAMETRIC,
  roulette: BC_PARAMETRIC,
};

function practiceLink(target: Target | undefined): PracticeLink | undefined {
  if (!target) return undefined;
  const exam = findExam(target[0]);
  const unit = exam?.units.find((item) => item.slug === target[1]);
  return exam && unit
    ? {
        href: `/practice-tests/${exam.slug}`,
        exam: exam.name,
        unit: unit.name,
      }
    : undefined;
}

export const labPractice = (slug: string) => practiceLink(LAB_EXAMS[slug]);
export const calculatorPractice = (slug: string) =>
  practiceLink(CALCULATOR_EXAMS[slug]);
export const curvePractice = (category: CurveCategory) =>
  practiceLink(CURVE_EXAMS[category]);
export const unitCirclePractice = () => practiceLink(PRECALC_TRIG);
