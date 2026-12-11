import {
  parseBoardSpec,
  type BoardSpec,
  type BoardSpecInput,
} from '@/lib/board/spec';

/**
 * Graphs for the home page's solved examples (src/blocks/home-hero.tsx).
 * Each board animates itself through params in 0..1 whose default is 1, so
 * the finished graph is the same board with no values passed. A timeline
 * says when each param runs (ms from the start); `[t, t]` flips at t.
 * Copy (questions, steps, answers) lives in messages/*.json; the numbers in
 * the "checked" lines were computed, see tests/home-demos.test.ts.
 */

export type DemoTimeline = {
  params: Record<string, readonly [number, number]>;
  /** When each step appears. */
  stepsAt: number[];
  answerAt: number;
  end: number;
};

export type HomeDemo = { board: BoardSpec; timeline: DemoTimeline };

const ease = (t: number) => 1 - (1 - t) ** 3;

/** Param values at `at` ms; `undefined` once the timeline has ended. */
export function timelineValues(
  timeline: DemoTimeline,
  at: number
): Record<string, number> | undefined {
  if (at >= timeline.end) return undefined;
  const values: Record<string, number> = {};
  for (const [id, [from, to]] of Object.entries(timeline.params)) {
    values[id] =
      to <= from
        ? at >= from
          ? 1
          : 0
        : ease(Math.min(1, Math.max(0, (at - from) / (to - from))));
  }
  return values;
}

const param = (id: string) => ({
  id,
  label: id,
  min: 0,
  max: 1,
  step: 0.01,
  value: 1,
});

/** A function drawn left to right as `p` goes 0 → 1. */
const drawn = (x0: number, x1: number, p = 'draw') =>
  [x0, `${x0} + ${x1 - x0}*max(${p}, 0.001)`] as [number, string];

function board(input: BoardSpecInput): BoardSpec {
  return parseBoardSpec(input);
}

/* Hero examples, in the order of home.solve.demo_1..5. */

const HERO_TIMELINE = {
  stepsAt: [250, 700],
  answerAt: 1150,
  end: 1350,
};

/** 1. Area between y = 2x and y = x², swept from x = 0 to 2. */
function areaDemo(): HomeDemo {
  const n = 11;
  const at = (i: number) => `${(2 * i) / n}*shade`;
  const edge = (fn: string) =>
    Array.from({ length: n + 1 }, (_, i) => [at(i), `${fn}(${at(i)})`]) as [
      string,
      string,
    ][];
  return {
    board: board({
      view: {
        x: [-0.8, 2.8],
        y: [-0.9, 5.4],
        grid: true,
        axes: true,
        equal: false,
      },
      params: [param('draw'), param('pts'), param('shade')],
      functions: [
        { id: 'f', arg: 'x', expr: '2*x' },
        { id: 'g', arg: 'x', expr: 'x^2' },
      ],
      objects: [
        {
          type: 'polygon',
          points: [...edge('f'), ...edge('g').reverse()],
          fill: true,
          color: 'amber',
          opacity: 0.24,
          width: 0.5,
          visible: 'shade',
        },
        {
          type: 'function',
          fn: 'f',
          color: 'blue',
          width: 2.4,
          domain: drawn(-0.8, 2.8),
        },
        {
          type: 'function',
          fn: 'g',
          color: 'amber',
          width: 2.4,
          domain: drawn(-0.8, 2.8),
        },
        {
          type: 'point',
          at: [0, 0],
          color: 'ink',
          size: 4.5,
          visible: 'pts',
        },
        {
          type: 'point',
          at: [2, 4],
          color: 'ink',
          size: 4.5,
          visible: 'pts',
        },
        // Labels sit where no curve runs: (0, 0) below the axis on the
        // right, (2, 4) above the line on the left, each curve's name
        // beside it.
        {
          type: 'text',
          at: [0.08, -0.55],
          text: '(0, 0)',
          anchor: 'start',
          color: 'ink',
          visible: 'pts',
        },
        {
          type: 'text',
          at: [1.93, 4.42],
          text: '(2, 4)',
          anchor: 'end',
          color: 'ink',
          visible: 'pts',
        },
        {
          type: 'text',
          at: [2.7, 4.1],
          text: 'y = 2x',
          anchor: 'end',
          color: 'blue',
          visible: 'pts',
        },
        {
          type: 'text',
          at: [-0.7, 1.0],
          text: 'y = x²',
          anchor: 'start',
          color: 'amber',
          visible: 'pts',
        },
      ],
    }),
    timeline: {
      ...HERO_TIMELINE,
      params: { draw: [0, 800], pts: [700, 700], shade: [650, 1250] },
    },
  };
}

/** 2. x² − 5x + 6 = 0: the parabola and its two roots. */
function equationDemo(): HomeDemo {
  return {
    board: board({
      view: {
        x: [-0.3, 5.3],
        y: [-1.4, 4.6],
        grid: true,
        axes: true,
        equal: false,
      },
      params: [param('draw'), param('pts')],
      functions: [{ id: 'f', arg: 'x', expr: 'x^2 - 5*x + 6' }],
      objects: [
        {
          type: 'function',
          fn: 'f',
          color: 'blue',
          width: 2.4,
          domain: drawn(-0.3, 5.3),
        },
        {
          type: 'point',
          at: [2, 0],
          color: 'primary',
          size: 5,
          visible: 'pts',
        },
        {
          type: 'point',
          at: [3, 0],
          color: 'primary',
          size: 5,
          visible: 'pts',
        },
        // Centred above each root: beside them the parabola climbs.
        {
          type: 'text',
          at: [2, 0.62],
          text: 'x = 2',
          anchor: 'middle',
          color: 'ink',
          visible: 'pts',
        },
        {
          type: 'text',
          at: [3, 0.62],
          text: 'x = 3',
          anchor: 'middle',
          color: 'ink',
          visible: 'pts',
        },
      ],
    }),
    timeline: {
      ...HERO_TIMELINE,
      params: { draw: [0, 850], pts: [750, 750] },
    },
  };
}

/** 3. d/dx x³ sin x: the function, its derivative, the tangent at x = 1. */
function derivativeDemo(): HomeDemo {
  return {
    board: board({
      view: {
        x: [-2.3, 2.3],
        y: [-9.5, 10.5],
        grid: true,
        axes: true,
        equal: false,
      },
      params: [param('draw'), param('deriv'), param('pts')],
      functions: [
        { id: 'f', arg: 'x', expr: 'x^3*sin(x)' },
        { id: 'd', arg: 'x', expr: '3*x^2*sin(x) + x^3*cos(x)' },
      ],
      objects: [
        {
          type: 'function',
          fn: 'f',
          color: 'blue',
          width: 2.4,
          domain: drawn(-2.3, 2.3),
        },
        {
          type: 'function',
          fn: 'd',
          color: 'amber',
          width: 2.2,
          dashed: true,
          domain: drawn(-2.3, 2.3, 'deriv'),
        },
        {
          type: 'segment',
          from: [0.62, 'f(1) - 0.38*d(1)'],
          to: [1.62, 'f(1) + 0.62*d(1)'],
          color: 'primary',
          width: 1.6,
          visible: 'pts',
        },
        {
          type: 'point',
          at: [1, 'f(1)'],
          color: 'primary',
          size: 4.5,
          visible: 'pts',
        },
        // Each curve named where the other is far away; the point's x = 1
        // is in the check line, and a label there would sit on three lines.
        {
          type: 'text',
          at: [-1.62, 3.2],
          text: 'f(x)',
          anchor: 'end',
          color: 'blue',
          visible: 'pts',
        },
        {
          type: 'text',
          at: [1.45, 8.6],
          text: 'f′(x)',
          anchor: 'end',
          color: 'amber',
          visible: 'pts',
        },
      ],
    }),
    timeline: {
      ...HERO_TIMELINE,
      params: { draw: [0, 700], deriv: [350, 1050], pts: [1000, 1000] },
    },
  };
}

/** 4. x² − 2x − 3 < 0: the part of the parabola under the axis. */
function inequalityDemo(): HomeDemo {
  return {
    board: board({
      view: {
        x: [-2.4, 4.4],
        y: [-4.8, 5.2],
        grid: true,
        axes: true,
        equal: false,
      },
      params: [param('draw'), param('shade'), param('pts')],
      functions: [{ id: 'f', arg: 'x', expr: 'x^2 - 2*x - 3' }],
      objects: [
        {
          type: 'area',
          fn: 'f',
          from: -1,
          to: '-1 + 4*shade',
          color: 'amber',
          opacity: 0.24,
          visible: 'shade',
        },
        {
          type: 'function',
          fn: 'f',
          color: 'blue',
          width: 2.4,
          domain: drawn(-2.4, 4.4),
        },
        {
          type: 'segment',
          from: [-1, 0],
          to: ['-1 + 4*shade', 0],
          color: 'primary',
          width: 4,
          visible: 'shade',
        },
        {
          type: 'point',
          at: [-1, 0],
          color: 'primary',
          size: 5,
          hollow: true,
          visible: 'pts',
          label: '−1',
        },
        {
          type: 'point',
          at: [3, 0],
          color: 'primary',
          size: 5,
          hollow: true,
          visible: 'pts',
        },
        // Up-left of the root, inside the parabola: up-right is on the curve.
        {
          type: 'text',
          at: [2.82, 0.62],
          text: '3',
          anchor: 'end',
          color: 'ink',
          visible: 'pts',
        },
      ],
    }),
    timeline: {
      ...HERO_TIMELINE,
      params: { draw: [0, 800], shade: [600, 1200], pts: [600, 600] },
    },
  };
}

/** 5. lim x→0 sin(3x)/x: two points slide in on the curve towards (0, 3). */
function limitDemo(): HomeDemo {
  const near = (side: 1 | -1) => `${side}*(0.06 + 2.2*(1 - near))`;
  return {
    board: board({
      view: {
        x: [-3.6, 3.6],
        y: [-1.5, 3.9],
        grid: true,
        axes: true,
        equal: false,
      },
      params: [param('draw'), param('near'), param('pts')],
      functions: [{ id: 'f', arg: 'x', expr: 'sin(3*x)/x' }],
      objects: [
        {
          type: 'function',
          fn: 'f',
          color: 'blue',
          width: 2.4,
          samples: 401,
          domain: drawn(-3.6, 3.6),
        },
        {
          type: 'segment',
          from: [-3.6, 3],
          to: [0, 3],
          color: 'muted',
          width: 1,
          dashed: true,
          visible: 'pts',
        },
        {
          type: 'point',
          at: [near(-1), `f(${near(-1)})`],
          color: 'amber',
          size: 4.5,
          visible: 'near < 1',
        },
        {
          type: 'point',
          at: [near(1), `f(${near(1)})`],
          color: 'amber',
          size: 4.5,
          visible: 'near < 1',
        },
        {
          type: 'point',
          at: [0, 3],
          color: 'primary',
          size: 5.5,
          hollow: true,
          visible: 'pts',
          label: '(0, 3)',
        },
      ],
    }),
    timeline: {
      ...HERO_TIMELINE,
      params: { draw: [0, 650], near: [450, 1150], pts: [1150, 1150] },
    },
  };
}

let heroDemos: HomeDemo[] | undefined;

/** The five hero examples; built once, on first use. */
export function homeHeroDemos(): HomeDemo[] {
  heroDemos ??= [
    areaDemo(),
    equationDemo(),
    derivativeDemo(),
    inequalityDemo(),
    limitDemo(),
  ];
  return heroDemos;
}

/**
 * The worked example under the hero: monotonicity and extrema of x³ − 3x.
 * Step 1 (differentiate) draws f and then f′, step 2 (f′ = 0) marks the
 * turning points with their flat tangents, step 3 (sign of f′) fills where
 * f′ < 0, the stretch where f falls.
 */
let example: HomeDemo | undefined;

export function homeWorkedExample(): HomeDemo {
  example ??= {
    board: board({
      view: {
        x: [-2.5, 2.5],
        y: [-4.2, 4.6],
        grid: true,
        axes: true,
        equal: false,
      },
      params: [param('draw'), param('deriv'), param('pts'), param('fall')],
      functions: [
        { id: 'f', arg: 'x', expr: 'x^3 - 3*x' },
        { id: 'd', arg: 'x', expr: '3*x^2 - 3' },
      ],
      objects: [
        {
          type: 'area',
          fn: 'd',
          from: -1,
          to: '-1 + 2*fall',
          color: 'red',
          opacity: 0.14,
          visible: 'fall',
        },
        {
          type: 'function',
          fn: 'd',
          color: 'amber',
          width: 2,
          dashed: true,
          domain: drawn(-2.5, 2.5, 'deriv'),
        },
        {
          type: 'function',
          fn: 'f',
          color: 'blue',
          width: 2.6,
          domain: drawn(-2.5, 2.5),
        },
        {
          type: 'segment',
          from: [-1, 0],
          to: [-1, 2],
          color: 'muted',
          width: 1,
          dashed: true,
          visible: 'pts',
        },
        {
          type: 'segment',
          from: [1, 0],
          to: [1, -2],
          color: 'muted',
          width: 1,
          dashed: true,
          visible: 'pts',
        },
        {
          type: 'segment',
          from: [-1.75, 2],
          to: [-0.25, 2],
          color: 'primary',
          width: 1.6,
          visible: 'pts',
        },
        {
          type: 'segment',
          from: [0.25, -2],
          to: [1.75, -2],
          color: 'primary',
          width: 1.6,
          visible: 'pts',
        },
        {
          type: 'point',
          at: [-1, 0],
          color: 'amber',
          size: 3.5,
          visible: 'pts',
        },
        {
          type: 'point',
          at: [1, 0],
          color: 'amber',
          size: 3.5,
          visible: 'pts',
        },
        {
          type: 'point',
          at: [-1, 2],
          color: 'ink',
          size: 5,
          visible: 'pts',
          label: '(−1, 2)',
        },
        {
          type: 'point',
          at: [1, -2],
          color: 'ink',
          size: 5,
          visible: 'pts',
        },
        // Below and right of the minimum: up-right is on the rising curve.
        {
          type: 'text',
          at: [1.07, -2.42],
          text: '(1, −2)',
          anchor: 'start',
          color: 'ink',
          visible: 'pts',
        },
      ],
    }),
    timeline: {
      stepsAt: [150, 1900, 2900],
      answerAt: 3950,
      end: 4050,
      params: {
        draw: [150, 1100],
        deriv: [800, 1750],
        pts: [1900, 1900],
        fall: [2900, 3750],
      },
    },
  };
  return example;
}
