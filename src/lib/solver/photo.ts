import { repairLatexEscapes } from './answer';
import type { SolvePlan } from './types';

/**
 * Photo input for the solver (docs/SOLVER_PLAN.md §6 step 1.5). The browser
 * shrinks and re-encodes the photo (which also drops EXIF, location
 * included), the server asks a vision model to transcribe the problems on
 * it, and the student confirms or edits the text before solving. The photo
 * itself is never stored.
 */

/** Longest side after the browser shrinks the photo. */
export const PHOTO_MAX_SIDE = 1600;

/** Upper bound on the data URL the server accepts (~1.1 MB of JPEG). */
export const PHOTO_MAX_DATA_URL = 1_500_000;

/** Photo reads per UTC day; solving the read problem still uses the quota. */
export const PHOTO_DAILY_LIMITS: Record<SolvePlan, number> = {
  guest: 10,
  free: 20,
  paid: 200,
};

/** Problems offered from one photo (a worksheet shows a picker). */
export const PHOTO_MAX_PROBLEMS = 8;

export type PhotoReadResult = {
  /** Each problem found, as text the solver reads (math in $...$). */
  problems: string[];
};

export const PHOTO_READ_PROMPT = `Transcribe the math problem(s) in this photo for a math solver.

Rules:
- Copy each problem exactly as written: the instruction words ("Solve", "Find the derivative of", "Evaluate") and every number, sign, exponent and bound. Do not solve, simplify or fix anything.
- Write math in LaTeX inside $...$ (e.g. $\\int_0^1 x^2\\,dx$, $\\lim_{x \\to 0} \\frac{\\sin x}{x}$). Keep plain words as plain text.
- Money keeps its dollar sign escaped as \\$ (e.g. \\$25 a month), so it is not read as math.
- If the photo shows several numbered problems, list each one separately, in order, without its number. Skip worked solutions, answers, headings and crossed-out work.
- If a problem refers to a graph or table you cannot transcribe, describe it briefly in words.
- If there is no readable math problem, return an empty list.

Reply with strict JSON only, no code fence: {"problems": ["...", "..."]}
In JSON, double every backslash ("$\\\\frac{1}{2}$").`;

/** Pull the problem list out of the model's reply; tolerant of fences. */
export function parsePhotoRead(content: string): string[] {
  const text = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return [];
  try {
    // Single backslashes (`\frac`, `\$`) are invalid JSON escapes.
    const data = JSON.parse(repairLatexEscapes(text.slice(start, end + 1))) as {
      problems?: unknown;
    };
    if (!Array.isArray(data.problems)) return [];
    return data.problems
      .filter((p): p is string => typeof p === 'string')
      .map((p) => p.replace(/\s+\n/g, '\n').trim())
      .filter((p) => p.length > 0 && p.length <= 2000)
      .slice(0, PHOTO_MAX_PROBLEMS);
  } catch {
    return [];
  }
}
