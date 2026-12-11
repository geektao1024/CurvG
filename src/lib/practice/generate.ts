import { z } from 'zod';

import {
  repairLatexEscapes,
  solverAnswerSchema,
  solverCheckSchema,
  solverGraphSchema,
  type SolverAnswer,
  type SolverCheck,
} from '@/lib/solver/answer';
import { close, verifySolverAnswer } from '@/lib/solver/check';
import { evalConstant, tryCompile } from '@/lib/solver/expr';

import type { ExamUnit } from './exams';
import type { PracticeDifficulty, PracticeQuestion } from './types';

/**
 * Practice-test generation, the pure half (docs/SOLVER_PLAN.md §6 step 2):
 * the prompt, the parser, and the gate every question passes before a
 * student sees it — the correct choice must pass the program check, every
 * wrong choice must fail it, the four choices must be different values, and
 * a choice's printed TeX must agree with its machine value where we can
 * read it. Questions that fail are dropped, never shown.
 */

export const PRACTICE_SYSTEM_PROMPT = `You write multiple-choice practice questions for high-school and AP math students (Algebra 2 through AP Calculus BC). Every question has exactly one correct choice, and a program will test every choice, so each question needs a machine-readable check.

Reply with strict JSON only, no code fence:
{"title": "...", "questions": [ ... ]}

title: 3-8 words naming the test, e.g. "Chain rule practice test".
Each question:
{"unit": "<the unit name you were given, or a 2-5 word topic>",
 "q": "<the question in Markdown, math in $...$>",
 "kind": "number" | "set" | "point" | "expr" | "antiderivative",
 "var": "x",
 "choices": [{"tex": "<the choice as printed, math in $...$>", "value": ...}, exactly 4 items],
 "correct": <index 0-3 of the correct choice>,
 "check": {...},
 "steps": "<2-4 short Markdown steps, no headings, ending with **Answer:** and the correct choice>",
 "graph": {...}}

kind and value (the same kind for all 4 choices):
- number: one number. value is a JSON number or an exact string like "pi/3", "sqrt(2)/2", "-4/3".
- set: all real solutions of an equation (or every value of c, every x). value is an array of such numbers.
- point: values of several variables (a system's solution, rectangular coordinates). value is an object like {"x": -3, "y": "-3*sqrt(3)"}.
- expr: a function of var (derivatives, inverses, tangent lines as "m*x+b", simplified expressions). value is an expression string.
- antiderivative: an indefinite integral without +C. value is an expression string.
Expressions use explicit * (2*x), ^ for powers, ln(x), log10(x), log2(x), sqrt, abs, exp, sin cos tan sec csc cot asin acos atan, pi, e. Other log bases as ln(x)/ln(3). Expressions contain only numbers, the variable and those functions: never int(...), sum(...), f(3), g'(x) or any function the question defines — substitute it out.

check restates the question so the program can test any choice. One of:
 {"type":"roots","expr":"lhs-(rhs)","var":"x","interval":[a,b]}   equations; interval when the question limits x
 {"type":"system","exprs":["lhs1-(rhs1)","lhs2-(rhs2)"]}
 {"type":"derivative","of":"f(x)","var":"x","at":a}   at only when the answer is the derivative's value at a point
 {"type":"integral","of":"f(x)","var":"x","from":a,"to":b,"plus":c}   omit from/to when indefinite; plus = a starting amount
 {"type":"inverse","of":"f(x)","var":"x"}
 {"type":"limit","of":"f(x)","var":"x","at":a,"side":"both"}   at may be "inf"; side left|right|both
 {"type":"tangent","of":"f(x)","var":"x","at":a}
 {"type":"critical","of":"f(x)","var":"x","interval":[a,b]}
 {"type":"extremum","of":"f(x)","var":"x","kind":"max","interval":[a,b]}   the max or min VALUE
 {"type":"value","expr":"..."}   the computation written out from the question's own numbers, e.g. "4/(1-(-2/3))" for a geometric series, "1 + 0.5*(0+1) + 0.5*(0.5+1.5)" for Euler's method. A bare number like "12/5" checks nothing and the question is thrown away.
 {"type":"equivalent","to":"original expression","var":"x"}   simplify / rewrite questions
"of", "expr" and "to" always come from the question as written, never from an answer.
Checks for common AP questions:
- Average value of f on [a,b], or a definite integral: integral with from/to (for the average, put the 1/(b-a) factor inside "of").
- d/dx of an integral with a variable bound, F(x) = integral from a to g(x) of f(t) dt: value with the closed form f(g(c))*g'(c), e.g. "ln(e^2)*2*e".
- Particular solution of a differential equation at a point: value of the solved formula there, e.g. "2*exp(1)"; the steps show the separation.
- Mean value theorem c: roots of f'(x) - (f(b)-f(a))/(b-a) with f(b), f(a) worked out as numbers, interval [a,b].
- Series sums, Taylor coefficients, error bounds, parametric second derivatives: value with the formula written out from the question's numbers.
- Improper integrals: integral with "to": "inf" is not supported; use value with the antiderivative's limit written out, e.g. "0 - (-1/ln(2))".
- Horizontal asymptote y = L: limit at "inf", kind number.

graph (optional, for questions about a function of x where a picture helps):
 {"functions":[{"expr":"x^2-4","label":"y = x^2 - 4"}],"points":[{"x":2,"y":0,"label":"(2, 0)"}],"shade":{"fn":0,"from":a,"to":b},"x":[xmin,xmax]}

Rules:
- Wrong choices are what students really get from common mistakes: a sign error, a missed chain-rule factor, the wrong bound, a dropped solution, a reciprocal. All 4 choices are different values, and only the correct one satisfies the check.
- Write only questions the checks above can verify: no proofs, no "which statement is true", no reading a graph or table, no "none of the above".
- No calculator: pick numbers that work out by hand, and give exact answers.
- Put the correct choice in different positions across the test.
- Write words in the student's language.
- The JSON is strict: double every backslash ("$\\\\frac{1}{2}$"), and escape a money dollar sign as \\\\$.`;

const DIFFICULTY: Record<PracticeDifficulty, string> = {
  mixed: 'mixed: about a third easy, half medium, the rest hard',
  easy: 'easy: one or two steps, like a warm-up',
  medium: 'medium: typical homework and exam questions',
  hard: 'hard: multi-step exam questions',
};

export type PracticeSlot = { unit?: string; scope?: string };

/** The user turn for one generation call. */
export function practiceUserPrompt(params: {
  topic: string;
  examName?: string;
  slots: PracticeSlot[];
  difficulty: PracticeDifficulty;
}): string {
  const lines = [`Write ${params.slots.length} questions.`];
  const byUnit = new Map<string, { scope?: string; count: number }>();
  for (const slot of params.slots) {
    if (!slot.unit) continue;
    const entry = byUnit.get(slot.unit) ?? { scope: slot.scope, count: 0 };
    entry.count += 1;
    byUnit.set(slot.unit, entry);
  }
  if (params.examName) lines.push(`Course: ${params.examName}.`);
  if (byUnit.size > 0) {
    lines.push('Questions per unit (use these exact unit names):');
    for (const [unit, { scope, count }] of byUnit) {
      lines.push(`- ${unit}${scope ? ` (${scope})` : ''}: ${count}`);
    }
  }
  if (params.topic) lines.push(`Topic: ${params.topic}`);
  lines.push(`Difficulty: ${DIFFICULTY[params.difficulty]}.`);
  return lines.join('\n');
}

/**
 * Plan the calls for a test: slots in unit order, cut into batches of at
 * most `size`, each asked for one spare question (some are always dropped).
 */
export function planBatches(
  units: { name: string; count: number; scope?: string }[] | undefined,
  count: number,
  size = 5
): PracticeSlot[][] {
  const slots: PracticeSlot[] = units?.length
    ? units.flatMap((u) =>
        Array.from({ length: u.count }, () => ({
          unit: u.name,
          scope: u.scope,
        }))
      )
    : Array.from({ length: count }, () => ({}));
  const batches: PracticeSlot[][] = [];
  for (let i = 0; i < slots.length; i += size) {
    const batch = slots.slice(i, i + size);
    batches.push([...batch, { ...batch[0] }]);
  }
  return batches;
}

export function unitsWithScope(
  units: ExamUnit[],
  counts: { name: string; count: number }[]
) {
  return counts.map((c) => ({
    ...c,
    scope: units.find((u) => u.name === c.name)?.scope,
  }));
}

// ------------------------------------------------------------------ parse

const constant = z.union([z.number().finite(), z.string().min(1).max(80)]);

const rawQuestionSchema = z.object({
  unit: z.string().max(120).optional(),
  q: z.string().min(5).max(1500),
  kind: z.enum(['number', 'set', 'point', 'expr', 'antiderivative']),
  var: z
    .string()
    .regex(/^[A-Za-z_][A-Za-z0-9_]*$/)
    .max(16)
    .default('x'),
  choices: z
    .array(
      z.object({
        tex: z.string().min(1).max(400),
        value: z.union([
          constant,
          z.array(constant).max(12),
          z.record(z.string().max(16), constant),
        ]),
      })
    )
    .length(4),
  correct: z.number().int().min(0).max(3),
  check: solverCheckSchema,
  steps: z.string().min(5).max(4000),
  graph: solverGraphSchema.optional(),
});
export type RawQuestion = z.infer<typeof rawQuestionSchema>;

/** Title and the questions that parse; malformed ones are skipped. */
export function parsePracticeReply(content: string): {
  title?: string;
  questions: RawQuestion[];
} {
  const text = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return { questions: [] };
  let data: unknown;
  try {
    data = JSON.parse(repairLatexEscapes(text.slice(start, end + 1)));
  } catch {
    return { questions: [] };
  }
  const record = (data ?? {}) as Record<string, unknown>;
  const title =
    typeof record.title === 'string' && record.title.trim()
      ? record.title.trim().slice(0, 90)
      : undefined;
  const list = Array.isArray(record.questions) ? record.questions : [];
  const questions: RawQuestion[] = [];
  for (const item of list) {
    const parsed = rawQuestionSchema.safeParse(item);
    if (parsed.success) questions.push(parsed.data);
  }
  return { title, questions };
}

// ----------------------------------------------------------------- verify

type ChoiceValue = RawQuestion['choices'][number]['value'];

function isConstant(value: ChoiceValue): value is string | number {
  return typeof value === 'number' || typeof value === 'string';
}

/**
 * Models sometimes label a plain number "expr" (a horizontal asymptote
 * "3"): when no choice mentions the variable, the question is numeric.
 */
function effectiveKind(q: RawQuestion): RawQuestion['kind'] {
  if (q.kind !== 'expr') return q.kind;
  const numeric = q.choices.every(
    (c) => isConstant(c.value) && Number.isFinite(evalConstant(c.value))
  );
  return numeric ? 'number' : q.kind;
}

function toAnswer(
  q: Pick<RawQuestion, 'kind' | 'var'>,
  value: ChoiceValue
): SolverAnswer | undefined {
  const candidate =
    q.kind === 'number'
      ? isConstant(value)
        ? { kind: 'number', value }
        : undefined
      : q.kind === 'set'
        ? Array.isArray(value)
          ? { kind: 'set', values: value }
          : isConstant(value)
            ? { kind: 'set', values: [value] }
            : undefined
        : q.kind === 'point'
          ? !isConstant(value) && !Array.isArray(value)
            ? { kind: 'vars', values: value }
            : undefined
          : typeof value === 'string'
            ? { kind: q.kind, expr: value, var: q.var }
            : undefined;
  if (!candidate) return undefined;
  const parsed = solverAnswerSchema.safeParse(candidate);
  return parsed.success ? parsed.data : undefined;
}

const SAMPLES = [-1.7, -0.6, 0.45, 1.3, 2.2, 3.1];

/** Comparable numbers for a choice: its values, or a function's samples. */
function signature(
  answer: SolverAnswer,
  upToConstant: boolean
): number[] | undefined {
  if (answer.kind === 'number') {
    const v = evalConstant(answer.value);
    return Number.isFinite(v) ? [v] : undefined;
  }
  if (answer.kind === 'set') {
    const vs = answer.values.map(evalConstant).sort((a, b) => a - b);
    return vs.every(Number.isFinite) ? vs : undefined;
  }
  if (answer.kind === 'vars') {
    const vs = Object.keys(answer.values)
      .sort()
      .map((k) => evalConstant(answer.values[k]));
    return vs.every(Number.isFinite) ? vs : undefined;
  }
  if (answer.kind === 'expr' || answer.kind === 'antiderivative') {
    const f = tryCompile(answer.expr);
    if (!f) return undefined;
    const ys = SAMPLES.map((x) => f.at({ [answer.var]: x }));
    if (ys.filter(Number.isFinite).length < 4) return undefined;
    // Differences between neighbours ignore the constant of integration.
    return upToConstant ? ys.slice(1).map((y, i) => y - ys[i]) : ys;
  }
  return undefined;
}

function sameSignature(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((v, i) =>
    Number.isFinite(v) && Number.isFinite(b[i])
      ? close(v, b[i], 1e-6, 1e-9)
      : Number.isFinite(v) === Number.isFinite(b[i])
  );
}

/** A `value` check that only restates a number checks nothing. */
function weakCheck(check: SolverCheck): boolean {
  if (check.type !== 'value') return false;
  return /^\(?-?[\d.]+\)?(\/\(?-?[\d.]+\)?)?$/.test(
    check.expr.replace(/\s/g, '')
  );
}

/**
 * Read simple printed TeX ($\frac{3}{4}$, $2\sqrt{3}$, $-\frac{\pi}{6}$,
 * $3x^{2}-2$) as an expression, to catch a choice whose printed form and
 * machine value disagree. Returns undefined when the TeX is beyond this
 * small reader; those choices are trusted to the value check alone.
 */
export function texToExpr(tex: string): string | undefined {
  let s = tex.trim();
  if (
    /[=<>,;]|\\text|\\mathrm|\\(?:in|cup|cap|infty|pm)\b|[a-zA-Z]\s*=|\\{|\\}/.test(
      s
    )
  )
    return undefined;
  s = s
    .replace(/^\$+|\$+$/g, '')
    .replace(/\\left|\\right|\\,|\\;|\\!|\\displaystyle/g, '')
    .replace(/\\[dt]frac/g, '\\frac')
    .replace(/\\cdot|\\times/g, '*')
    .replace(/\\pi/g, 'pi')
    .replace(/\\(ln|sin|cos|tan|sec|csc|cot|arcsin|arccos|arctan|exp)\b/g, '$1')
    .trim();
  if (s.includes('$')) return undefined;
  // Innermost first, alternating, so `\frac{\sqrt{3}}{2}` unwraps too.
  for (
    let guard = 0;
    guard < 12 && /\\(?:frac|sqrt)\s*\{/.test(s);
    guard += 1
  ) {
    const before = s;
    s = s
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, (_m, a) => `sqrt(${a})`)
      .replace(
        /\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g,
        (_m, a, b) => `((${a})/(${b}))`
      );
    if (s === before) break;
  }
  s = s.replace(/\^\s*\{([^{}]*)\}/g, '^($1)');
  if (/[\\{}]/.test(s)) return undefined;
  // A function name straight before its argument: `sin x` → `sin(x)`.
  s = s.replace(
    /\b(ln|sin|cos|tan|sec|csc|cot|arcsin|arccos|arctan)\s+([A-Za-z0-9.]+)/g,
    '$1($2)'
  );
  return s || undefined;
}

function printedMatches(q: RawQuestion, index: number): boolean {
  const choice = q.choices[index];
  if (q.kind === 'set' || q.kind === 'point') return true;
  const expr = texToExpr(choice.tex);
  if (!expr) return true;
  const printed = tryCompile(expr);
  if (!printed) return true;
  const answer = toAnswer(q, choice.value);
  if (!answer) return false;
  const want = signature(answer, false);
  if (!want) return true;
  if (q.kind === 'number') {
    if (printed.variables.size > 0) return true;
    const v = printed.at({});
    return !Number.isFinite(v) || close(v, want[0], 1e-6, 1e-9);
  }
  const got = SAMPLES.map((x) => printed.at({ [q.var]: x }));
  if (got.filter(Number.isFinite).length < 4) return true;
  if (q.kind === 'antiderivative') {
    const diffs = signature(answer, true);
    if (!diffs) return true;
    return sameSignature(
      got.slice(1).map((y, i) => y - got[i]),
      diffs
    );
  }
  return sameSignature(got, want);
}

export type Rejection =
  | 'answer'
  | 'weak-check'
  | 'correct-fails'
  | 'distractor-passes'
  | 'duplicate-choices'
  | 'printed-mismatch';

export type Verified =
  | { ok: true; question: PracticeQuestion }
  | { ok: false; reason: Rejection };

function shuffled<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The gate. Passing questions come back with their choices shuffled. */
export function verifyPracticeQuestion(
  input: RawQuestion,
  id: string,
  random: () => number = Math.random
): Verified {
  const q = { ...input, kind: effectiveKind(input) };
  const answers = q.choices.map((c) => toAnswer(q, c.value));
  if (answers.some((a) => !a)) return { ok: false, reason: 'answer' };
  if (weakCheck(q.check)) return { ok: false, reason: 'weak-check' };
  const results = answers.map((a) => verifySolverAnswer(a!, q.check));
  if (results[q.correct].status !== 'verified')
    return { ok: false, reason: 'correct-fails' };
  if (results.some((r, i) => i !== q.correct && r.status === 'verified'))
    return { ok: false, reason: 'distractor-passes' };
  const upToConstant = q.kind === 'antiderivative';
  const sigs = answers.map((a) => signature(a!, upToConstant));
  for (let i = 0; i < 4; i += 1) {
    for (let j = i + 1; j < 4; j += 1) {
      const a = sigs[i];
      const b = sigs[j];
      if (a && b && sameSignature(a, b))
        return { ok: false, reason: 'duplicate-choices' };
      if (q.choices[i].tex.trim() === q.choices[j].tex.trim())
        return { ok: false, reason: 'duplicate-choices' };
    }
  }
  if (!q.choices.every((_c, i) => printedMatches(q, i)))
    return { ok: false, reason: 'printed-mismatch' };

  const order = shuffled([0, 1, 2, 3], random);
  return {
    ok: true,
    question: {
      id,
      ...(q.unit ? { unit: q.unit } : {}),
      q: q.q,
      choices: order.map((i) => q.choices[i].tex),
      correct: order.indexOf(q.correct),
      steps: q.steps,
      ...(q.graph ? { graph: q.graph } : {}),
      check: results[q.correct],
    },
  };
}
