/**
 * The /calculators pages (docs/SOLVER_SITE_ARCHITECTURE.md §5.3), English
 * only. Three kinds:
 * - deterministic (quadratic, systems, graphing): computed in the page by
 *   `src/lib/tools/*`, free with no limit;
 * - solver (derivative, integral, limit): the example on the page was solved
 *   once and stored (`src/lib/tools/examples/`), so it costs nothing to
 *   show; a new problem opens the solver and counts toward its daily limit.
 */

export type CalculatorFaq = { key: string; question: string; answer: string };

export type CalculatorKind =
  | 'quadratic'
  | 'linear-system'
  | 'graphing'
  | 'solver';

export type Calculator = {
  slug: string;
  name: string;
  /** One line for the hub card. */
  short: string;
  kind: CalculatorKind;
  metaTitle: string;
  metaDescription: string;
  lead: string;
  /** Solver calculators: how the box turns into a problem. */
  solver?: {
    /** "Find the derivative of " + what the reader types. */
    prefix: string;
    placeholder: string;
    /** More problems, one click each. */
    more: string[];
  };
  /** Markdown with TeX. */
  howTitle: string;
  how: { title: string; body: string }[];
  mistakes: string[];
  faq: CalculatorFaq[];
};

const SOLVER_ACCURACY =
  'On our 100-problem test set (algebra through AP Calculus, December 2026), every final answer was right and a program confirmed 98 of them by computing the answer independently. When a program cannot check an answer, the page says so instead of guessing.';

export const SOLVER_LIMIT_NOTE =
  'The solved example on this page is free. Your own problems open in the AI solver and count toward its daily free problems.';

export const CALCULATORS: Calculator[] = [
  {
    slug: 'derivative-calculator',
    name: 'Derivative Calculator',
    short:
      'Step-by-step derivatives with the rule named at every step and a graph of f and f′.',
    kind: 'solver',
    metaTitle: 'Derivative Calculator with Steps and Graph',
    metaDescription:
      'Free derivative calculator: every step names the rule it uses (power, product, quotient, chain), the answer is checked by a program, and f and f′ are graphed together.',
    lead: 'Type a function and get its derivative with every step, the rule behind it, and a graph of the function with its derivative. Answers are checked numerically by a program.',
    solver: {
      prefix: 'Find the derivative of ',
      placeholder: 'x^2 sin(x)',
      more: [
        'Find the derivative of ln(x^2 + 1)',
        'Find the derivative of (3x - 1)/(x^2 + 4)',
        'Find dy/dx if x^2 + y^2 = 25',
        'Find the second derivative of e^(2x) cos(x)',
      ],
    },
    howTitle: 'How to find a derivative',
    how: [
      {
        title: 'Power rule',
        body: '$\\frac{d}{dx}x^n = n x^{n-1}$. Rewrite roots and reciprocals as powers first: $\\sqrt{x} = x^{1/2}$, $\\frac{1}{x^2} = x^{-2}$.',
      },
      {
        title: 'Product rule',
        body: "$(fg)' = f'g + fg'$. Use it when two functions of $x$ are multiplied.",
      },
      {
        title: 'Quotient rule',
        body: "$\\left(\\frac{f}{g}\\right)' = \\frac{f'g - fg'}{g^2}$. The minus sign makes the order matter.",
      },
      {
        title: 'Chain rule',
        body: "$\\frac{d}{dx} f(g(x)) = f'(g(x))\\, g'(x)$: differentiate the outside, keep the inside, then multiply by the derivative of the inside.",
      },
    ],
    mistakes: [
      'Forgetting the chain rule: the derivative of sin(3x) is 3cos(3x), not cos(3x).',
      'Treating the product rule as the product of derivatives: (fg)′ is not f′g′.',
      'Swapping the order in the quotient rule numerator, which flips the sign.',
      'Differentiating a constant times a function and dropping the constant.',
    ],
    faq: [
      {
        key: 'what',
        question: 'What does this derivative calculator do?',
        answer:
          'It finds the derivative of the function you type, shows each step with the rule it uses, checks the result numerically against the definition of the derivative, and graphs the function with its derivative.',
      },
      {
        key: 'check',
        question: 'How is the answer checked?',
        answer:
          'A program compares the derivative with a numerical difference quotient of your function at several points. If they agree, the answer is marked as checked. ' +
          SOLVER_ACCURACY,
      },
      {
        key: 'implicit',
        question: 'Can it do implicit differentiation and higher derivatives?',
        answer:
          'Yes. Ask for dy/dx of an equation like x² + y² = 25, or for the second derivative, in the same box.',
      },
      {
        key: 'point',
        question: 'Can it find the derivative at a point or a tangent line?',
        answer:
          'Yes. Type "derivative of x^3 at x = 2" or "tangent line to y = x^3 at x = 2"; the answer comes with the slope and, for tangent lines, the graph.',
      },
      { key: 'free', question: 'Is it free?', answer: SOLVER_LIMIT_NOTE },
      {
        key: 'notation',
        question: 'How should I type functions?',
        answer:
          'Use ^ for powers, * or a space for multiplication, and parentheses for function inputs: x^2 sin(x), e^(2x), ln(x^2 + 1), sqrt(x). You can also paste LaTeX or upload a photo in the solver.',
      },
    ],
  },
  {
    slug: 'integral-calculator',
    name: 'Integral Calculator',
    short:
      'Indefinite and definite integrals with steps, the method named, and the area shaded.',
    kind: 'solver',
    metaTitle: 'Integral Calculator with Steps and Area Graph',
    metaDescription:
      'Free integral calculator: indefinite and definite integrals step by step (substitution, by parts, partial fractions), checked by a program, with the area shaded.',
    lead: 'Type an integral and get every step, the method it uses (substitution, integration by parts, partial fractions), and a graph. Antiderivatives are checked by differentiating them back.',
    solver: {
      prefix: 'Find the integral of ',
      placeholder: 'x e^x dx',
      more: [
        'Evaluate the integral of x^2 from 0 to 3',
        'Find the integral of 1/(x^2 - 1) dx',
        'Find the integral of sin^2(x) dx',
        'Evaluate the integral of x sqrt(x^2 + 1) from 0 to 2',
      ],
    },
    howTitle: 'How to integrate',
    how: [
      {
        title: 'Start with the basic rules',
        body: '$\\int x^n\\,dx = \\frac{x^{n+1}}{n+1} + C$ for $n \\ne -1$, $\\int \\frac{1}{x}\\,dx = \\ln|x| + C$, $\\int e^x\\,dx = e^x + C$.',
      },
      {
        title: 'Substitution',
        body: "When the integrand contains a function and its derivative, set $u = g(x)$: $\\int f(g(x))g'(x)\\,dx = \\int f(u)\\,du$.",
      },
      {
        title: 'Integration by parts',
        body: '$\\int u\\,dv = uv - \\int v\\,du$. Pick $u$ as the part that gets simpler when differentiated, such as $x$ in $\\int x e^x\\,dx$.',
      },
      {
        title: 'Definite integrals',
        body: 'Find an antiderivative $F$, then $\\int_a^b f(x)\\,dx = F(b) - F(a)$. The result is the signed area between the curve and the x-axis.',
      },
    ],
    mistakes: [
      'Dropping the + C on an indefinite integral.',
      'Changing variables with substitution but keeping the old bounds on a definite integral.',
      'Using the power rule on 1/x, which needs ln|x| instead.',
      'Reading a negative definite integral as an error: area below the axis counts as negative.',
    ],
    faq: [
      {
        key: 'what',
        question: 'What does this integral calculator do?',
        answer:
          'It finds indefinite integrals (antiderivatives) and evaluates definite integrals, showing each step and the method used, and graphs the function with the area shaded for definite integrals.',
      },
      {
        key: 'check',
        question: 'How is the answer checked?',
        answer:
          'An antiderivative is differentiated numerically and compared with the integrand at several points; a definite integral is compared with a numerical integration. ' +
          SOLVER_ACCURACY,
      },
      {
        key: 'methods',
        question: 'Which methods does it use?',
        answer:
          'Basic rules, substitution, integration by parts, partial fractions and trigonometric identities, the methods taught in AP Calculus and first-year college calculus.',
      },
      {
        key: 'improper',
        question: 'Can it do improper integrals?',
        answer:
          'Yes. Type the bounds with infinity, like "integral of 1/x^2 from 1 to infinity"; the steps write it as a limit and say whether it converges.',
      },
      { key: 'free', question: 'Is it free?', answer: SOLVER_LIMIT_NOTE },
      {
        key: 'notation',
        question: 'How should I type an integral?',
        answer:
          'Write the integrand and, for a definite integral, the bounds in words: "x^2 from 0 to 3". Use ^ for powers and parentheses for function inputs, such as sin(2x) or e^(x^2).',
      },
    ],
  },
  {
    slug: 'limit-calculator',
    name: 'Limit Calculator',
    short:
      'Limits with steps: factoring, conjugates, L’Hospital’s rule and limits at infinity.',
    kind: 'solver',
    metaTitle: 'Limit Calculator with Steps and Graph',
    metaDescription:
      'Free limit calculator: one-sided limits, limits at infinity and 0/0 forms step by step (factoring, conjugates, L’Hospital’s rule), checked numerically, with a graph.',
    lead: 'Type a limit and get each step, from the first substitution to the method that resolves it, plus a graph of the function near the point. Answers are checked numerically.',
    solver: {
      prefix: 'Find the limit: ',
      placeholder: 'lim x→0 (1 - cos x)/x^2',
      more: [
        'Find the limit as x approaches 3 of (x^2 - 9)/(x - 3)',
        'Find the limit as x approaches infinity of (3x^2 + 1)/(2x^2 - x)',
        'Find the limit as x approaches 0 of (e^x - 1 - x)/x^2',
        'Find the limit as x approaches 4 of (sqrt(x) - 2)/(x - 4)',
      ],
    },
    howTitle: 'How to evaluate a limit',
    how: [
      {
        title: 'Substitute first',
        body: 'If $f$ is continuous at $a$, $\\lim_{x\\to a} f(x) = f(a)$. Only when that gives $\\frac{0}{0}$ or $\\frac{\\infty}{\\infty}$ do you need more work.',
      },
      {
        title: 'Factor or use the conjugate',
        body: 'Cancel the factor that makes the denominator zero, or multiply by the conjugate when there is a square root.',
      },
      {
        title: 'L’Hospital’s rule',
        body: "For $\\frac{0}{0}$ or $\\frac{\\infty}{\\infty}$, $\\lim \\frac{f}{g} = \\lim \\frac{f'}{g'}$ when the right side exists.",
      },
      {
        title: 'Limits at infinity',
        body: 'Divide by the highest power of $x$ in the denominator; for rational functions, compare the degrees of the top and bottom.',
      },
    ],
    mistakes: [
      'Writing 0/0 as the answer: it is an indeterminate form that needs more work.',
      'Using L’Hospital’s rule when the limit is not 0/0 or ∞/∞.',
      'Applying the quotient rule instead of differentiating the top and bottom separately.',
      'Ignoring one-sided limits that disagree, in which case the limit does not exist.',
    ],
    faq: [
      {
        key: 'what',
        question: 'What does this limit calculator do?',
        answer:
          'It evaluates limits of functions at a point or at infinity, explains which technique resolves an indeterminate form, and graphs the function near the point.',
      },
      {
        key: 'check',
        question: 'How is the answer checked?',
        answer:
          'A program evaluates the function closer and closer to the point and confirms it approaches the answer. ' +
          SOLVER_ACCURACY,
      },
      {
        key: 'dne',
        question: 'What if the limit does not exist?',
        answer:
          'The steps show why: the one-sided limits differ, the function grows without bound, or it oscillates. The answer says "does not exist", or ∞ or −∞ when that is more precise.',
      },
      {
        key: 'onesided',
        question: 'Can it do one-sided limits?',
        answer:
          'Yes. Type "limit as x approaches 0 from the right of ln(x)" or use x→0+.',
      },
      { key: 'free', question: 'Is it free?', answer: SOLVER_LIMIT_NOTE },
      {
        key: 'notation',
        question: 'How should I type a limit?',
        answer:
          'Write it in words, "limit as x approaches 2 of (x^2 - 4)/(x - 2)", or with an arrow, "lim x→2 (x^2 - 4)/(x - 2)".',
      },
    ],
  },
  {
    slug: 'quadratic-equation-solver',
    name: 'Quadratic Equation Solver',
    short:
      'Exact roots by the quadratic formula, factored form, vertex and graph. Free, no limit.',
    kind: 'quadratic',
    metaTitle: 'Quadratic Equation Solver with Steps (Exact Roots)',
    metaDescription:
      'Free quadratic equation solver: exact roots (radicals or complex), discriminant, factored form, vertex and graph, with every step of the quadratic formula. No limit.',
    lead: 'Type any quadratic equation. The roots come out exact, as fractions, simplified radicals or complex numbers, with every step of the quadratic formula, the vertex and a graph.',
    howTitle: 'How to solve a quadratic equation',
    how: [
      {
        title: 'Standard form',
        body: 'Move every term to one side so the equation reads $ax^2 + bx + c = 0$.',
      },
      {
        title: 'Discriminant',
        body: '$\\Delta = b^2 - 4ac$ tells you what to expect: two real roots if $\\Delta > 0$, one repeated root if $\\Delta = 0$, two complex roots if $\\Delta < 0$.',
      },
      {
        title: 'Quadratic formula',
        body: '$x = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}$. Simplify the radical and reduce the fraction.',
      },
      {
        title: 'Factor when you can',
        body: 'If $\\Delta$ is a perfect square, the roots are rational and the quadratic factors over the integers.',
      },
    ],
    mistakes: [
      'Plugging in b without its sign: for 2x² − 3x − 5, b is −3, so −b is 3.',
      'Dividing only part of the numerator by 2a.',
      'Forgetting to move everything to one side before reading a, b and c.',
      'Leaving √48 unsimplified: it is 4√3.',
    ],
    faq: [
      {
        key: 'what',
        question: 'What does this quadratic solver do?',
        answer:
          'It solves any equation of the form ax² + bx + c = 0, including ones you type with terms on both sides, and shows the discriminant, the quadratic formula, simplified exact roots, the factored form when it exists, the vertex and a graph.',
      },
      {
        key: 'free',
        question: 'Is it free?',
        answer:
          'Yes, with no limit and no sign-up. The steps are computed by the page itself, not by an AI model, so they are exact every time.',
      },
      {
        key: 'complex',
        question: 'Can it give complex roots?',
        answer:
          'Yes. When the discriminant is negative the roots are written as a ± bi in simplest form.',
      },
      {
        key: 'decimals',
        question: 'Can I type decimals or fractions?',
        answer:
          'Yes: 0.5x^2 + 1/3x - 2 = 0 works. The solver first multiplies through to whole-number coefficients so the answer stays exact.',
      },
      {
        key: 'vertex',
        question: 'Does it find the vertex?',
        answer:
          'Yes. The vertex is (−b/2a, f(−b/2a)); the steps also give the axis of symmetry and whether the parabola opens up or down.',
      },
      {
        key: 'other',
        question: 'What about cubics or equations with x in a denominator?',
        answer:
          'Use the AI solver for those: it handles any equation, shows steps and checks the roots by substitution.',
      },
    ],
  },
  {
    slug: 'system-of-equations-calculator',
    name: 'System of Equations Calculator',
    short:
      'Solve 2 or 3 linear equations exactly, with every determinant and a graph. Free.',
    kind: 'linear-system',
    metaTitle: 'System of Equations Calculator with Steps (2×2, 3×3)',
    metaDescription:
      'Free system of equations calculator: solve 2 or 3 linear equations exactly with every Cramer’s rule step, no-solution and infinite cases explained, and a graph.',
    lead: 'Type two or three linear equations. The solution comes out exact, with every determinant written out, and two-variable systems are graphed so you can see where the lines meet.',
    howTitle: 'How to solve a system of linear equations',
    how: [
      {
        title: 'Line the variables up',
        body: 'Write each equation as $a x + b y = c$ (or with $z$ for three unknowns), so the coefficients form a grid.',
      },
      {
        title: 'Main determinant',
        body: 'For $\\begin{cases} a_1x + b_1y = c_1 \\\\ a_2x + b_2y = c_2 \\end{cases}$, $D = a_1b_2 - a_2b_1$. If $D \\ne 0$ there is exactly one solution.',
      },
      {
        title: 'Cramer’s rule',
        body: 'Replace one column with the constants: $x = \\frac{D_x}{D}$, $y = \\frac{D_y}{D}$.',
      },
      {
        title: 'When D = 0',
        body: 'The lines are parallel (no solution) or the same line (infinitely many). Elimination tells which.',
      },
    ],
    mistakes: [
      'Losing a minus sign when moving a term across the equals sign.',
      'Mixing up the column order of x and y between equations.',
      'Dividing by D when D = 0: the system has no single solution.',
      'Stopping after finding x without substituting back to find y.',
    ],
    faq: [
      {
        key: 'what',
        question: 'What does this calculator do?',
        answer:
          'It solves systems of 2 equations in 2 unknowns or 3 equations in 3 unknowns, exactly, with fractions where needed, and shows every determinant. It also says when a system has no solution or infinitely many.',
      },
      {
        key: 'free',
        question: 'Is it free?',
        answer:
          'Yes, with no limit and no sign-up. The steps are computed by the page itself, not by an AI model.',
      },
      {
        key: 'format',
        question: 'How do I type the equations?',
        answer:
          'One per line, like 2x + 3y = 7. Terms can be on both sides, and fractions or decimals work: x/2 + 0.5y = 3.',
      },
      {
        key: 'method',
        question: 'Why Cramer’s rule and not substitution?',
        answer:
          'All three methods give the same answer. Cramer’s rule makes every step a short, checkable calculation, which is easy to follow and to compare with your own work.',
      },
      {
        key: 'nonlinear',
        question: 'Can it solve nonlinear systems?',
        answer:
          'Not this calculator. For systems with x², xy or other nonlinear terms, use the AI solver, which shows steps and checks the solutions.',
      },
      {
        key: 'graph',
        question: 'Why is there no graph for three equations?',
        answer:
          'Three equations in x, y and z are planes in space. The graph is shown for two-variable systems, where each equation is a line.',
      },
    ],
  },
  {
    slug: 'graphing-calculator',
    name: 'Graphing Calculator',
    short:
      'Graph up to four functions, then pan and zoom. Free, nothing to install.',
    kind: 'graphing',
    metaTitle: 'Free Online Graphing Calculator',
    metaDescription:
      'Free online graphing calculator: plot up to four functions at once, pan and zoom, with trig, exponential, logarithmic and absolute-value functions. Nothing to install.',
    lead: 'Type up to four functions of x and see them on one graph. Drag to pan, pinch or Ctrl-scroll to zoom.',
    howTitle: 'How to use the graphing calculator',
    how: [
      {
        title: 'Type a function of x',
        body: 'For example `x^2 - 3`, `sin(2x)`, `e^(-x) cos(4x)` or `abs(x - 1)`. You can start with `y =`.',
      },
      {
        title: 'Compare functions',
        body: 'Add up to four rows to see where curves cross, or how a change in a parameter moves a graph.',
      },
      {
        title: 'Pan and zoom',
        body: 'Drag the graph to move it. Pinch, or hold Ctrl (⌘ on a Mac) and scroll, to zoom.',
      },
      {
        title: 'Need the exact answer?',
        body: 'Open the same function in the AI solver to find roots, extrema or intersections with steps.',
      },
    ],
    mistakes: [
      'Writing sin x^2 when you mean sin(x)^2: use parentheses.',
      'Typing 1/2x and expecting 1/(2x): it reads as (1/2)x.',
      'Using degrees: trig functions here take radians.',
      'Expecting a vertical line from x = 3: this calculator graphs functions of x.',
    ],
    faq: [
      {
        key: 'free',
        question: 'Is the graphing calculator free?',
        answer:
          'Yes, with no limit and no sign-up. Graphs are drawn in your browser.',
      },
      {
        key: 'functions',
        question: 'Which functions can I use?',
        answer:
          'Powers (^), sqrt, abs, exp and e^, ln (natural log) and log (base 10), sin, cos, tan, sec, csc, cot and their inverses (asin or arcsin), and the constants pi and e.',
      },
      {
        key: 'how-many',
        question: 'How many functions can I graph at once?',
        answer: 'Up to four. That keeps the colors easy to tell apart.',
      },
      {
        key: 'radians',
        question: 'Does it use degrees or radians?',
        answer:
          'Radians, like calculus courses. To graph sin of an angle in degrees, write sin(pi*x/180).',
      },
      {
        key: 'intersections',
        question: 'Can it find intersections and zeros?',
        answer:
          'You can see them on the graph. For exact values with steps, open the functions in the AI solver and ask for the intersection or the zeros.',
      },
      {
        key: 'vs',
        question: 'How is this different from the AI solver’s graphs?',
        answer:
          'Here you choose what to plot. In the solver, the graph comes with the solution and marks the roots, extrema, tangent lines or areas the problem is about.',
      },
    ],
  },
];

export function findCalculator(slug: string): Calculator | undefined {
  return CALCULATORS.find((c) => c.slug === slug);
}

export function calculatorsHubCopy() {
  return {
    metaTitle: 'Free Math Calculators with Steps',
    metaDescription:
      'Free math calculators with steps and graphs: derivative, integral, limit, quadratic, system of equations and graphing calculators, plus an interactive unit circle.',
    eyebrow: 'Calculators',
    h1: 'Math calculators with steps',
    lead: 'Each calculator shows its work and draws a graph. The algebra ones compute every step in your browser, free with no limit; the calculus ones use the AI solver, with answers checked by a program.',
    faq: [
      {
        key: 'free',
        question: 'Are the calculators free?',
        answer:
          'The quadratic, system of equations and graphing calculators and the unit circle are free with no limit. The derivative, integral and limit calculators show a solved example for free; your own problems use the AI solver’s daily free problems.',
      },
      {
        key: 'steps',
        question: 'Do they show steps?',
        answer:
          'Yes. Every calculator shows the steps and a graph; the calculus calculators name the rule or method at each step.',
      },
      {
        key: 'check',
        question: 'How do I know the answers are right?',
        answer:
          'The algebra calculators compute exactly in code. The calculus answers are checked by a program that computes them independently, and the page says when an answer could not be checked.',
      },
      {
        key: 'more',
        question: 'What if my problem does not fit a calculator?',
        answer:
          'Use the AI solver: type or photograph any problem from algebra through calculus and get steps, a graph and a checked answer.',
      },
    ] as CalculatorFaq[],
  };
}
