import { z } from 'zod';

/**
 * The machine-readable block the solver model appends after its worked
 * steps (docs/SOLVER_PLAN.md §3). The steps stream to the reader as
 * Markdown; this block is cut off the stream, validated here, verified in
 * TypeScript (`check.ts`) and turned into a graph (`graph.ts`).
 */

export const ANSWER_BLOCK_OPEN = '<<<CURVG';
export const ANSWER_BLOCK_CLOSE = 'CURVG>>>';

const constant = z.union([z.number().finite(), z.string().min(1).max(80)]);
const expr = z.string().min(1).max(300);
const variable = z
  .string()
  .regex(/^[A-Za-z_][A-Za-z0-9_]*$/)
  .max(16);

export const solverAnswerSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('set'), values: z.array(constant).max(24) }),
  z.object({ kind: z.literal('number'), value: constant }),
  z.object({
    kind: z.literal('vars'),
    values: z.record(variable, constant),
  }),
  z.object({ kind: z.literal('expr'), expr, var: variable.default('x') }),
  z.object({
    kind: z.literal('antiderivative'),
    expr,
    var: variable.default('x'),
  }),
  z.object({ kind: z.literal('none') }),
]);
export type SolverAnswer = z.infer<typeof solverAnswerSchema>;

export const solverCheckSchema = z.discriminatedUnion('type', [
  /** Solve f(var) = 0; `expr` is lhs - rhs. */
  z.object({
    type: z.literal('roots'),
    expr,
    var: variable.default('x'),
    interval: z.tuple([constant, constant]).optional(),
  }),
  /** Each expression = 0 (lhs - rhs). */
  z.object({ type: z.literal('system'), exprs: z.array(expr).min(1).max(6) }),
  /** The derivative function, or its value at `at` when the answer is a number. */
  z.object({
    type: z.literal('derivative'),
    of: expr,
    var: variable.default('x'),
    at: constant.optional(),
  }),
  /** Definite with from/to (plus a starting amount), otherwise indefinite. */
  z.object({
    type: z.literal('integral'),
    of: expr,
    var: variable.default('x'),
    from: constant.optional(),
    to: constant.optional(),
    plus: constant.optional(),
  }),
  /** The answer is the inverse function of `of`. */
  z.object({
    type: z.literal('inverse'),
    of: expr,
    var: variable.default('x'),
  }),
  z.object({
    type: z.literal('limit'),
    of: expr,
    var: variable.default('x'),
    at: constant,
    side: z.enum(['left', 'right', 'both']).default('both'),
  }),
  z.object({
    type: z.literal('tangent'),
    of: expr,
    var: variable.default('x'),
    at: constant,
  }),
  /** x-values where the derivative of `of` is zero. */
  z.object({
    type: z.literal('critical'),
    of: expr,
    var: variable.default('x'),
    interval: z.tuple([constant, constant]).optional(),
  }),
  /** The maximum or minimum VALUE of `of` (on `interval` when given). */
  z.object({
    type: z.literal('extremum'),
    of: expr,
    var: variable.default('x'),
    kind: z.enum(['max', 'min']),
    interval: z.tuple([constant, constant]).optional(),
  }),
  z.object({ type: z.literal('value'), expr }),
  z.object({
    type: z.literal('equivalent'),
    to: expr,
    var: variable.default('x'),
  }),
]);
export type SolverCheck = z.infer<typeof solverCheckSchema>;

export const solverGraphSchema = z.object({
  functions: z
    .array(
      z.object({
        expr,
        label: z.string().max(60).optional(),
      })
    )
    .min(1)
    .max(4),
  points: z
    .array(
      z.object({
        x: constant,
        y: constant,
        label: z.string().max(40).optional(),
      })
    )
    .max(8)
    .default([]),
  /** Shade under functions[fn], or between fn and fn2, from `from` to `to`. */
  shade: z
    .object({
      fn: z.number().int().min(0).max(3).default(0),
      fn2: z.number().int().min(0).max(3).optional(),
      from: constant,
      to: constant,
    })
    .optional(),
  x: z.tuple([constant, constant]).optional(),
  y: z.tuple([constant, constant]).optional(),
});
export type SolverGraph = z.infer<typeof solverGraphSchema>;

export const solverBlockSchema = z.object({
  title: z.string().min(1).max(90),
  /** The problem as we read it, in LaTeX, shown above the steps. */
  readAs: z.string().max(300).optional(),
  answer: solverAnswerSchema,
  check: solverCheckSchema.optional(),
  graph: solverGraphSchema.optional(),
});
export type SolverBlock = z.infer<typeof solverBlockSchema>;

/**
 * Split model text into what the reader sees and the trailing block. Works
 * on partial text while streaming: anything from the opening marker on —
 * or a dangling prefix of it — is held back from display.
 */
export function splitSolverText(text: string): {
  display: string;
  block?: string;
} {
  const open = text.indexOf(ANSWER_BLOCK_OPEN);
  if (open === -1) {
    // Hold back a partial marker at the very end ("<<<CU").
    for (let n = ANSWER_BLOCK_OPEN.length - 1; n > 0; n -= 1) {
      if (text.endsWith(ANSWER_BLOCK_OPEN.slice(0, n))) {
        return { display: text.slice(0, -n).trimEnd() };
      }
    }
    return { display: text };
  }
  const rest = text.slice(open + ANSWER_BLOCK_OPEN.length);
  const close = rest.indexOf(ANSWER_BLOCK_CLOSE);
  return {
    display: text.slice(0, open).trimEnd(),
    block: (close === -1 ? rest : rest.slice(0, close)).trim(),
  };
}

/**
 * Models often write LaTeX inside the JSON block with single backslashes:
 * `\,` and `\int` are invalid JSON escapes (the parse fails) and `\frac`,
 * `\theta` silently become a form feed or a tab. Double every backslash that
 * is not a real JSON escape, treating `\f`, `\t`, `\r`, `\b` followed by a
 * letter as a LaTeX command. `\n` before a word is far more often a line
 * break ("...\nSubstitute x"), so it stays a newline unless the letters
 * spell a LaTeX command that starts with n (`\neq`, `\nabla`, `\nu`).
 */
const LATEX_N_COMMANDS = new Set([
  'nabla',
  'natural',
  'ncong',
  'ne',
  'nearrow',
  'neg',
  'neq',
  'newcommand',
  'newline',
  'nexists',
  'ngeq',
  'ngtr',
  'ni',
  'nleftarrow',
  'nLeftarrow',
  'nleftrightarrow',
  'nLeftrightarrow',
  'nleq',
  'nless',
  'nmid',
  'noindent',
  'nolimits',
  'nonumber',
  'normalsize',
  'not',
  'notin',
  'nparallel',
  'nprec',
  'nrightarrow',
  'nRightarrow',
  'nsim',
  'nsubset',
  'nsubseteq',
  'nsucc',
  'nsupseteq',
  'nu',
  'nvdash',
  'nwarrow',
]);

function isLatexCommand(json: string, i: number): boolean {
  const next = json[i + 1];
  if (next !== 'n') return true;
  const word = /^[A-Za-z]+/.exec(json.slice(i + 1, i + 40))?.[0] ?? '';
  return LATEX_N_COMMANDS.has(word);
}

export function repairLatexEscapes(json: string): string {
  let out = '';
  for (let i = 0; i < json.length; i += 1) {
    const ch = json[i];
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    const next = json[i + 1] ?? '';
    const after = json[i + 2] ?? '';
    if (next === '\\' || next === '"' || next === '/') {
      out += ch + next;
      i += 1;
    } else if (
      'bfnrt'.includes(next) &&
      next !== '' &&
      (!/[A-Za-z]/.test(after) || !isLatexCommand(json, i))
    ) {
      out += ch + next;
      i += 1;
    } else if (
      next === 'u' &&
      /^[0-9a-fA-F]{4}$/.test(json.slice(i + 2, i + 6))
    ) {
      out += ch;
    } else {
      out += '\\\\';
    }
  }
  return out;
}

/**
 * Parse the block; tolerant of a ```json fence around it. Fields are
 * validated one by one so a malformed graph or check costs only that part,
 * never the answer.
 */
export function parseSolverBlock(
  raw: string | undefined
): SolverBlock | undefined {
  if (!raw) return undefined;
  const unfenced = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();
  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  if (start === -1 || end <= start) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(repairLatexEscapes(unfenced.slice(start, end + 1)));
  } catch {
    return undefined;
  }
  if (!value || typeof value !== 'object') return undefined;
  const record = value as Record<string, unknown>;
  const field = <T>(schema: z.ZodType<T>, key: string): T | undefined => {
    const parsed = schema.safeParse(record[key]);
    return parsed.success ? parsed.data : undefined;
  };
  const answer = field(solverAnswerSchema, 'answer');
  if (!answer) return undefined;
  return {
    title: field(solverBlockSchema.shape.title, 'title') ?? 'Math problem',
    readAs: field(solverBlockSchema.shape.readAs, 'readAs'),
    answer,
    check: field(solverCheckSchema, 'check'),
    graph: field(solverGraphSchema, 'graph'),
  };
}
