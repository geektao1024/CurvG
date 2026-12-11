import { compileBoard } from '@/lib/board/evaluate';
import {
  parseBoardSpec,
  type BoardSpec,
  type BoardSpecInput,
} from '@/lib/board/spec';

import type { SolverGraph } from './answer';
import {
  evalConstant,
  EXTRA_FUNCTION_SOURCES,
  normalizeSolverExpr,
  tryCompile,
} from './expr';

/**
 * Turn the model's small graph request into a board spec the lab canvas
 * already renders (src/lib/board). The model names functions and points;
 * the viewport, colours and layout are decided here, so a sloppy request
 * still yields a readable graph — or none at all, never a broken one.
 */

const FN_IDS = ['f', 'g', 'h', 'k'] as const;
const FN_COLORS = ['blue', 'amber', 'green', 'purple'] as const;

function finite(values: number[]): number[] {
  return values.filter((v) => Number.isFinite(v));
}

function quantile(sorted: number[], q: number): number {
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.round(q * (sorted.length - 1)))
  );
  return sorted[index];
}

function niceRange(lo: number, hi: number): [number, number] {
  if (!(hi > lo)) return [lo - 1, lo + 1];
  const pad = (hi - lo) * 0.12;
  return [lo - pad, hi + pad];
}

const LATEX_WORDS: Record<string, string> = {
  pi: 'π',
  theta: 'θ',
  cdot: '·',
  times: '×',
  infty: '∞',
  le: '≤',
  ge: '≥',
  sqrt: '√',
};

/**
 * Board labels are plain text with `{name}` interpolation, so LaTeX from the
 * model (`\frac{\sin 5x}{x}`) must become plain text without braces.
 */
export function plainLabel(label: string): string {
  let out = label;
  for (let i = 0; i < 4; i += 1) {
    out = out
      .replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)')
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)');
  }
  return out
    .replace(/\\(left|right)\b/g, '')
    .replace(/\\([A-Za-z]+)/g, (_, word: string) => LATEX_WORDS[word] ?? word)
    .replace(/\\[,;! ]/g, ' ')
    .replace(/[{}$\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The board plots in x: a function of t (or any one letter) is renamed. */
function inX(expr: string): string {
  const compiled = tryCompile(expr);
  if (!compiled || compiled.variables.size !== 1) return expr;
  const [name] = [...compiled.variables];
  if (name === 'x') return expr;
  return normalizeSolverExpr(expr).replace(
    new RegExp(`(?<![A-Za-z_])${name}(?![A-Za-z_(])`, 'g'),
    'x'
  );
}

export function buildSolveBoard(graph: SolverGraph): BoardSpec | undefined {
  const fns = graph.functions
    .map((fn) => {
      const expr = inX(fn.expr);
      return { ...fn, expr, compiled: tryCompile(expr) };
    })
    .filter(
      (fn) => fn.compiled && [...fn.compiled.variables].every((v) => v === 'x')
    );
  if (fns.length === 0) return undefined;

  const points = graph.points
    .map((p) => ({
      x: evalConstant(p.x),
      y: evalConstant(p.y),
      label: p.label,
    }))
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));

  // x-range: requested, else around the marked points, else [-10, 10].
  let xRange: [number, number] = [-10, 10];
  const requestedX = graph.x?.map(evalConstant);
  if (
    requestedX &&
    requestedX[0] < requestedX[1] &&
    requestedX.every(Number.isFinite)
  ) {
    xRange = [requestedX[0], requestedX[1]];
  } else if (points.length) {
    const xs = points.map((p) => p.x);
    const lo = Math.min(...xs, 0);
    const hi = Math.max(...xs, 0);
    const span = Math.max(4, hi - lo);
    xRange = [lo - span * 0.5, hi + span * 0.5];
  }

  // y-range: requested, else the middle 90% of sampled values plus points.
  let yRange: [number, number];
  const requestedY = graph.y?.map(evalConstant);
  if (
    requestedY &&
    requestedY[0] < requestedY[1] &&
    requestedY.every(Number.isFinite)
  ) {
    yRange = [requestedY[0], requestedY[1]];
  } else {
    const samples: number[] = [];
    for (const fn of fns) {
      for (let i = 0; i <= 200; i += 1) {
        const x = xRange[0] + ((xRange[1] - xRange[0]) * i) / 200;
        samples.push(fn.compiled!.at({ x }));
      }
    }
    const ys = finite(samples).sort((a, b) => a - b);
    if (ys.length < 10) return undefined;
    let lo = quantile(ys, 0.05);
    let hi = quantile(ys, 0.95);
    for (const p of points) {
      lo = Math.min(lo, p.y);
      hi = Math.max(hi, p.y);
    }
    // Keep the x-axis in view when it is close.
    if (lo > 0 && lo < (hi - lo) * 0.6) lo = 0;
    if (hi < 0 && -hi < (hi - lo) * 0.6) hi = 0;
    yRange = niceRange(lo, hi);
  }

  const sources = fns.map((fn) => normalizeSolverExpr(fn.expr));
  const helpers = Object.entries(EXTRA_FUNCTION_SOURCES)
    .filter(([name]) =>
      sources.some((s) => new RegExp(`\\b${name}\\s*\\(`).test(s))
    )
    .map(([id, expr]) => ({ id, arg: 'u', expr }));

  const objects: BoardSpecInput['objects'] = [];
  if (graph.shade) {
    const index = Math.min(graph.shade.fn, fns.length - 1);
    const from = evalConstant(graph.shade.from);
    const to = evalConstant(graph.shade.to);
    const other =
      graph.shade.fn2 !== undefined && graph.shade.fn2 < fns.length
        ? graph.shade.fn2
        : undefined;
    if (Number.isFinite(from) && Number.isFinite(to) && from < to) {
      if (other === undefined || other === index) {
        objects.push({
          type: 'area',
          fn: FN_IDS[index],
          from,
          to,
          color: 'amber',
          opacity: 0.22,
        });
      } else {
        // Region between two curves: one polygon, top edge out, bottom back.
        // Board polygons take at most 24 vertices: 12 per edge.
        const n = 11;
        const xs = Array.from(
          { length: n + 1 },
          (_, i) => from + ((to - from) * i) / n
        );
        const upper = xs.map(
          (x) => [x, fns[index].compiled!.at({ x })] as const
        );
        const lower = xs.map(
          (x) => [x, fns[other].compiled!.at({ x })] as const
        );
        const ring = [...upper, ...lower.reverse()];
        if (ring.every(([, y]) => Number.isFinite(y))) {
          objects.push({
            type: 'polygon',
            points: ring.map(([x, y]) => [x, y] as [number, number]),
            fill: true,
            color: 'amber',
            opacity: 0.22,
            width: 0.5,
          });
        }
      }
    }
  }
  fns.forEach((fn, i) => {
    objects.push({
      type: 'function',
      fn: FN_IDS[i],
      color: FN_COLORS[i],
      width: 2.4,
      ...(fn.label ? { label: plainLabel(fn.label).slice(0, 60) } : {}),
    });
  });
  points.forEach((p) => {
    objects.push({
      type: 'point',
      at: [p.x, p.y],
      color: 'ink',
      size: 5,
      ...(p.label ? { label: plainLabel(p.label).slice(0, 40) } : {}),
    });
  });

  try {
    const spec = parseBoardSpec({
      view: { x: xRange, y: yRange, grid: true, axes: true, equal: false },
      functions: [
        ...helpers,
        ...sources.map((expr, i) => ({ id: FN_IDS[i], arg: 'x', expr })),
      ],
      objects,
    } satisfies BoardSpecInput);
    compileBoard(spec);
    return spec;
  } catch {
    return undefined;
  }
}
