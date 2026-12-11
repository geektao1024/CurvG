/**
 * Copy for /unit-circle (English only, docs/SOLVER_SITE_ARCHITECTURE.md
 * §5.4). The exact values themselves come from `src/lib/tools/unit-circle.ts`.
 */

export const UNIT_CIRCLE_LAB = '/labs/functions/unit-circle-sine';

export function unitCircleCopy(appName: string) {
  return {
    metaTitle: `Unit Circle Chart with Radians, Coordinates & Tan | ${appName}`,
    metaDescription:
      'Interactive unit circle chart: all 16 special angles in degrees and radians with exact (cos, sin) coordinates and tan values. Drag the angle, print the chart, and learn the patterns that make it easy to remember.',
    eyebrow: 'Unit circle',
    h1: 'Unit Circle Chart',
    lead: 'All 16 special angles with their degrees, radians and exact coordinates. Drag the point around the circle, or use the slider, to read cos θ, sin θ and tan θ at any angle.',
    print: 'Print or save as PDF',
    chart: {
      ariaLabel:
        'Unit circle with the 16 special angles labeled in degrees, radians and coordinates',
      angle: 'Angle',
      quadrant: 'Quadrant',
      axis: 'On an axis',
      reference: 'reference angle',
      undefinedValue: 'undefined',
      dragHint: 'Drag the amber point; it snaps to the special angles.',
    },
    tableTitle: 'Unit circle values',
    tableLead:
      'Every point on the unit circle is (cos θ, sin θ), and tan θ = sin θ / cos θ. Tangent is undefined where cos θ = 0.',
    columns: ['Degrees', 'Radians', 'cos θ', 'sin θ', 'tan θ'],
    rememberTitle: 'How to remember the unit circle',
    remember: [
      {
        title: 'Learn the first quadrant only',
        body: 'The other three quadrants repeat the same numbers with different signs. If you know 30°, 45° and 60°, you know all 16 points.',
      },
      {
        title: 'Count √0, √1, √2, √3, √4 over 2',
        body: 'For 0°, 30°, 45°, 60°, 90°, sin θ is $\\frac{\\sqrt{0}}{2}, \\frac{\\sqrt{1}}{2}, \\frac{\\sqrt{2}}{2}, \\frac{\\sqrt{3}}{2}, \\frac{\\sqrt{4}}{2}$, which simplifies to $0, \\frac{1}{2}, \\frac{\\sqrt{2}}{2}, \\frac{\\sqrt{3}}{2}, 1$. Cosine is the same list read backwards.',
      },
      {
        title: 'Signs by quadrant',
        body: 'Quadrant I: all positive. II: only sin is positive. III: only tan is positive. IV: only cos is positive. The mnemonic "All Students Take Calculus" keeps the order.',
      },
      {
        title: 'Use the reference angle',
        body: 'Any angle has the same |cos| and |sin| as its reference angle, the acute angle it makes with the x-axis. Find the reference angle, take its values, then fix the signs by quadrant.',
      },
    ],
    examplesTitle: 'Common unit circle questions',
    examplesLead:
      'Each one opens in the solver with full steps and a graph. Change the numbers to make it your own problem.',
    examples: [
      'Find the exact value of sin(5π/6)',
      'Find the exact value of tan(4π/3)',
      'Solve 2sin(x) = 1 for x in [0, 2π)',
      'Find the reference angle of 225°',
      'Convert 210° to radians',
      'Solve 2cos(x) + √3 = 0 for x in [0, 2π)',
    ],
    labTitle: 'Why sine is a wave',
    labLead:
      'The lab turns the same circle into a graph: follow the height of the point as θ grows and it traces y = sin θ.',
    labCta: 'Open the unit circle lab',
    faq: [
      {
        key: 'what',
        question: 'What is the unit circle?',
        answer:
          'The circle of radius 1 centered at the origin. A ray at angle θ from the positive x-axis meets it at the point (cos θ, sin θ), which is how sine and cosine are defined for every angle, not only acute ones.',
      },
      {
        key: 'coordinates',
        question: 'Why are the coordinates (cos θ, sin θ)?',
        answer:
          'Drop a perpendicular from the point to the x-axis. The right triangle has hypotenuse 1, so the horizontal leg is cos θ and the vertical leg is sin θ.',
      },
      {
        key: 'radians',
        question: 'How do I convert between degrees and radians?',
        answer:
          'Multiply degrees by π/180 to get radians, and radians by 180/π to get degrees. A full turn is 360° = 2π, so 30° = π/6, 45° = π/4, 60° = π/3 and 90° = π/2.',
      },
      {
        key: 'tan',
        question: 'Where is tan θ undefined on the unit circle?',
        answer:
          'Where cos θ = 0: at 90° (π/2) and 270° (3π/2), and every angle that differs from them by a multiple of 180°.',
      },
      {
        key: 'negative',
        question: 'What about negative angles or angles over 360°?',
        answer:
          'Add or subtract 360° (2π) until the angle is between 0° and 360°. The point, and so every trig value, is the same. For example, −30° lands on 330° and 390° lands on 30°.',
      },
      {
        key: 'sec',
        question: 'How do I get sec, csc and cot from the chart?',
        answer:
          'Take reciprocals: sec θ = 1/cos θ, csc θ = 1/sin θ, cot θ = cos θ/sin θ. Each one is undefined where the value in its denominator is 0.',
      },
      {
        key: 'print',
        question: 'Can I print the unit circle chart?',
        answer:
          'Yes. The print button prints the chart and the table of values on one page; choose "Save as PDF" in the print dialog to keep a copy.',
      },
      {
        key: 'exam',
        question: 'Do I need to memorize the unit circle for exams?',
        answer:
          'Most trigonometry, precalculus and calculus courses expect the exact values at the 16 special angles without a calculator. Learning the first quadrant and the sign rules is enough to rebuild the rest.',
      },
    ],
  };
}
