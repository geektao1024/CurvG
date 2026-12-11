/**
 * Exam presets for /practice-tests/<exam> (docs/SOLVER_SITE_ARCHITECTURE.md
 * §5.2). Unit names follow the College Board course frameworks. `weight` is
 * only used to spread a mixed test across units; it is roughly the share of
 * the multiple-choice section and is never shown as an official number
 * (the College Board revises the ranges).
 *
 * `verifiable: false` units are left out of generated tests: their typical
 * questions (concept statements, reading a table or slope field) cannot be
 * checked by the program, and we only serve questions we can check.
 */

export type ExamUnit = {
  slug: string;
  name: string;
  weight: number;
  /** What the generator is told the unit covers. */
  scope: string;
  verifiable?: boolean;
};

export type ExamPreset = {
  slug: string;
  /** "AP Calculus AB" */
  name: string;
  units: ExamUnit[];
};

export const PRACTICE_EXAMS: ExamPreset[] = [
  {
    slug: 'ap-calculus-ab',
    name: 'AP Calculus AB',
    units: [
      {
        slug: 'limits',
        name: 'Limits and Continuity',
        weight: 11,
        scope:
          'limits from expressions (factoring, rationalizing, trig limits, limits at infinity, one-sided limits), continuity, removable discontinuities',
      },
      {
        slug: 'derivative-basics',
        name: 'Differentiation: Definition and Fundamental Properties',
        weight: 11,
        scope:
          'derivative as a limit, power, product and quotient rules, derivatives of sin, cos, e^x, ln x, slope at a point, tangent lines',
      },
      {
        slug: 'chain-rule',
        name: 'Differentiation: Composite, Implicit, and Inverse Functions',
        weight: 11,
        scope:
          'chain rule, implicit differentiation (value of dy/dx at a point), derivatives of inverse trig functions, derivative of an inverse function at a point, second derivatives',
      },
      {
        slug: 'contextual',
        name: 'Contextual Applications of Differentiation',
        weight: 12,
        scope:
          'rates of change in context, velocity and acceleration from position, related rates with a numeric answer, linear approximation, L’Hospital’s rule',
      },
      {
        slug: 'analytical',
        name: 'Analytical Applications of Differentiation',
        weight: 16,
        scope:
          'critical points, absolute and relative extrema, mean value theorem value of c, optimization with a numeric answer',
      },
      {
        slug: 'integration',
        name: 'Integration and Accumulation of Change',
        weight: 18,
        scope:
          'definite integrals, antiderivatives, u-substitution, fundamental theorem of calculus, accumulation from a rate, Riemann sum values',
      },
      {
        slug: 'differential-equations',
        name: 'Differential Equations',
        weight: 9,
        scope:
          'separable differential equations: the particular solution value y(a) from an initial condition, exponential growth and decay with a numeric answer',
      },
      {
        slug: 'applications-of-integration',
        name: 'Applications of Integration',
        weight: 12,
        scope:
          'average value of a function, displacement and total distance from velocity, area between curves, volumes of revolution (disc and washer) with numeric answers',
      },
    ],
  },
  {
    slug: 'ap-calculus-bc',
    name: 'AP Calculus BC',
    units: [
      {
        slug: 'limits',
        name: 'Limits and Continuity',
        weight: 6,
        scope:
          'limits from expressions, limits at infinity, one-sided limits, continuity',
      },
      {
        slug: 'derivative-basics',
        name: 'Differentiation: Definition and Fundamental Properties',
        weight: 6,
        scope:
          'power, product and quotient rules, derivatives of elementary functions, tangent lines',
      },
      {
        slug: 'chain-rule',
        name: 'Differentiation: Composite, Implicit, and Inverse Functions',
        weight: 6,
        scope:
          'chain rule, implicit differentiation at a point, inverse trig derivatives, second derivatives',
      },
      {
        slug: 'contextual',
        name: 'Contextual Applications of Differentiation',
        weight: 7,
        scope:
          'motion, related rates with a numeric answer, linear approximation, L’Hospital’s rule',
      },
      {
        slug: 'analytical',
        name: 'Analytical Applications of Differentiation',
        weight: 9,
        scope:
          'extrema, mean value theorem, optimization with a numeric answer',
      },
      {
        slug: 'integration',
        name: 'Integration and Accumulation of Change',
        weight: 18,
        scope:
          'definite integrals, u-substitution, integration by parts, partial fractions, improper integrals that converge, antiderivatives',
      },
      {
        slug: 'differential-equations',
        name: 'Differential Equations',
        weight: 7,
        scope:
          'separable equations (value of the particular solution), Euler’s method value after a few steps, logistic growth limiting value',
      },
      {
        slug: 'applications-of-integration',
        name: 'Applications of Integration',
        weight: 7,
        scope:
          'average value, total distance, area between curves, volumes of revolution, arc length of y = f(x)',
      },
      {
        slug: 'parametric-polar',
        name: 'Parametric Equations, Polar Coordinates, and Vector-Valued Functions',
        weight: 11,
        scope:
          'dy/dx and d²y/dx² for parametric curves at a value of t, speed, arc length of a parametric curve, area enclosed by a polar curve',
      },
      {
        slug: 'series',
        name: 'Infinite Sequences and Series',
        weight: 17,
        scope:
          'sums of geometric and telescoping series, Taylor and Maclaurin coefficients, Taylor polynomial values, radius of convergence, Lagrange error bound values',
      },
    ],
  },
  {
    slug: 'ap-precalculus',
    name: 'AP Precalculus',
    units: [
      {
        slug: 'polynomial-rational',
        name: 'Polynomial and Rational Functions',
        weight: 35,
        scope:
          'average rate of change, zeros of polynomials, end behavior limits, vertical and horizontal asymptotes, holes, rational inequalities, transformations, polynomial division',
      },
      {
        slug: 'exponential-logarithmic',
        name: 'Exponential and Logarithmic Functions',
        weight: 33,
        scope:
          'exponential and logarithmic equations, log properties, inverse functions, compositions, exponential models with a numeric answer, arithmetic and geometric sequences',
      },
      {
        slug: 'trigonometric-polar',
        name: 'Trigonometric and Polar Functions',
        weight: 32,
        scope:
          'exact trig values on the unit circle, trig equations on an interval, sinusoidal period, amplitude and midline, inverse trig values, polar to rectangular conversion',
      },
    ],
  },
];

export function findExam(slug: string | undefined): ExamPreset | undefined {
  return slug ? PRACTICE_EXAMS.find((exam) => exam.slug === slug) : undefined;
}

/**
 * Split `count` questions across units by weight (largest remainder), so a
 * mixed test looks like the exam. Units left at zero are dropped.
 */
export function allocateQuestions(
  units: Pick<ExamUnit, 'name' | 'weight'>[],
  count: number
): { name: string; count: number }[] {
  const usable = units.filter((u) => u.weight > 0);
  if (usable.length === 0 || count <= 0) return [];
  const total = usable.reduce((sum, u) => sum + u.weight, 0);
  const raw = usable.map((u) => (u.weight / total) * count);
  const base = raw.map(Math.floor);
  let left = count - base.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, rest: r - Math.floor(r) }))
    .sort((a, b) => b.rest - a.rest);
  for (const { i } of order) {
    if (left <= 0) break;
    base[i] += 1;
    left -= 1;
  }
  return usable
    .map((u, i) => ({ name: u.name, count: base[i] }))
    .filter((u) => u.count > 0);
}
