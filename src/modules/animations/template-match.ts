/**
 * Free text → (template, parameters). The model only chooses among verified
 * templates and fills their parameters; the parameters then pass the same
 * gate as a hand-filled form (`resolveTemplateParams`). A request no template
 * answers comes back as no match, and the creator says so and offers the
 * nearest templates.
 *
 * Two callers: the creator (a request for a video) and the solver
 * (`matchVideoForProblem`: a problem that was just solved, where a card is
 * offered only when a film would show that very problem).
 */

import type { ChatProvider } from '@/core/ai/chat';
import type { SolveVideo } from '@/lib/solver/types';
import { parseStructuredJsonObject } from '@/lib/structured-json';
import {
  buildVideoTemplate,
  getVideoTemplate,
  resolveTemplateParams,
  VIDEO_TEMPLATES,
  type TemplateParam,
  type TemplateParamValues,
} from '@/lib/video-templates';

export interface TemplateMatch {
  templateId: string;
  params: TemplateParamValues;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
}

export interface TemplateMatchResult {
  match: TemplateMatch | null;
  /** Other templates worth offering (ids), best first. */
  alternatives: string[];
  /** Why nothing matched, in the user's language. */
  reason?: string;
}

function describeParam(param: TemplateParam): string {
  switch (param.type) {
    case 'expression':
      return `${param.key}: expression in ${param.variables.join(', ')} (default "${param.default}")`;
    case 'number':
      return `${param.key}: ${param.integer ? 'integer' : 'number'} ${param.min}..${param.max} (default ${param.default})`;
    case 'choice':
      return `${param.key}: one of ${param.options.map((option) => option.value).join(' | ')} (default ${param.default})`;
  }
}

export function templateCatalogPrompt(): string {
  return VIDEO_TEMPLATES.map((template) =>
    [
      `## ${template.id}`,
      `${template.title.en}. ${template.summary.en}`,
      `Use for: ${template.matchHint}`,
      `Parameters: ${template.params.map(describeParam).join('; ')}`,
      `Examples: ${template.examples
        .map(
          (example) =>
            `"${example.prompt}" -> ${JSON.stringify(example.params)}`
        )
        .join(' | ')}`,
    ].join('\n')
  ).join('\n\n');
}

/** The reason is shown to people; one that names our ids is not for them. */
function namesTemplate(reason: string): boolean {
  return VIDEO_TEMPLATES.some(
    (template) => template.id.includes('-') && reason.includes(template.id)
  );
}

const SYSTEM = `You route requests for math explainer videos to CurvG's verified video templates.

Pick the ONE template whose film answers the core of the request, and fill its parameters so the film shows exactly what was asked (the function, the point, the interval, the matrix...). If no template answers the core of the request, return templateId null: do not stretch a template to a different topic (a request about the chain rule is not "derivative-tangent"; a geometry proof is not any template).

Expression syntax: explicit * for every product (3*x^2, 2*sin(x)), ^ for powers, functions sin cos tan asin acos atan sinh cosh tanh exp ln log10 log2 sqrt cbrt abs, constants pi and e, and only the variable names the parameter lists. Numbers must stay inside the listed ranges; use decimals for π multiples (3.141593, 6.283185).

Reply with one JSON object and nothing else:
{"templateId": string | null, "params": {...}, "confidence": "high" | "medium" | "low", "reason": string, "alternatives": [templateId, ...]}

reason: shown to the user as is. One plain sentence of at most 20 words in the user's language saying what the video will show; if nothing fits, what this topic would need that we don't have a video for yet. Never write a template id or the words "template", "scope" or "parameter". alternatives: up to 3 other template ids a user with this request might want, best first, or [].`;

interface RawMatch {
  templateId?: unknown;
  params?: unknown;
  confidence?: unknown;
  reason?: unknown;
  alternatives?: unknown;
}

function knownIds(value: unknown, exclude?: string): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (id): id is string =>
        typeof id === 'string' && !!getVideoTemplate(id) && id !== exclude
    )
    .slice(0, 3);
}

type MatchCall = {
  provider: ChatProvider;
  model: string;
  signal?: AbortSignal;
};

const languageLine = (locale: string) =>
  `User language: ${locale.startsWith('zh') ? 'Chinese' : 'English'}`;

export async function matchVideoTemplate(
  params: MatchCall & { prompt: string; locale: string }
): Promise<TemplateMatchResult> {
  const { alternatives, reason, match } = await runMatch(
    params,
    `${languageLine(params.locale)}\nRequest: ${params.prompt.slice(0, 2000)}`
  );
  return { match, alternatives, ...(reason ? { reason } : {}) };
}

/**
 * The rules for a solved problem, in the user turn so that the long system
 * prompt (the template catalog) stays one cached prefix for both callers.
 */
const PROBLEM_RULES = `The text below is not a request for a video. It is a math problem a student just had solved. A small card under the solution can offer one film, so pick a template only if its film would picture THIS problem: this function, this point, this interval, this matrix.
- Fill every expression and coefficient from the problem itself. If you would have to invent or keep a default expression, return templateId null.
- A plain "solve this quadratic equation" is "quadratic-function" with its coefficients (move every term to one side first). A derivative of a formula, at a point or not, is "derivative-tangent" with that function (choose a sensible point if none is given). A definite integral is "integral-accumulation" or "riemann-sum" with its own bounds. Plotting or analysing a function is "function-graph".
- Return null for arithmetic, unit conversion, word problems without a given function, factoring numbers, algebraic simplification, systems of equations, the area between two curves, statistics, probability, geometry with given lengths, proofs, theory questions, chat, and anything not about math.
- If the text itself asks for a video or an animation, treat it as a normal request.
- reason: one plain sentence of at most 14 words (24 characters in Chinese) naming what the film shows for this problem, for example "See the parabola cross the x-axis at x = 2 and x = 3."`;

/**
 * The film that pictures a problem the solver just answered, or null. Never
 * a stand-in: a low-confidence pick, a default expression or a film that does
 * not build is no film.
 */
export async function matchVideoForProblem(
  params: MatchCall & { problem: string; previous?: string; locale: string }
): Promise<SolveVideo | null> {
  const { match, given } = await runMatch(
    params,
    [
      PROBLEM_RULES,
      languageLine(params.locale),
      params.previous
        ? `Earlier in this conversation: ${params.previous.slice(0, 600)}`
        : '',
      `Problem: ${params.problem.slice(0, 2000)}`,
    ]
      .filter(Boolean)
      .join('\n')
  );
  if (!match || match.confidence === 'low') return null;
  const template = getVideoTemplate(match.templateId);
  if (!template) return null;
  const invented = template.params.some(
    (param) =>
      param.type === 'expression' &&
      (given[param.key] === undefined || given[param.key] === '')
  );
  if (invented) return null;
  try {
    // The card promises a film, so it has to build and sketch now.
    buildVideoTemplate({
      id: match.templateId,
      params: match.params,
      context: { locale: 'en', frame: '16:9', theme: 'paper' },
    });
    template.preview(match.params);
  } catch {
    return null;
  }
  return {
    templateId: match.templateId,
    params: match.params,
    note: match.reason.slice(0, 160),
  };
}

async function runMatch(
  params: MatchCall,
  userContent: string
): Promise<
  TemplateMatchResult & {
    /** The parameters as the model wrote them, before defaults. */
    given: Record<string, unknown>;
  }
> {
  const messages = [
    {
      role: 'system' as const,
      content: `${SYSTEM}\n\n# Templates\n\n${templateCatalogPrompt()}`,
    },
    { role: 'user' as const, content: userContent },
  ];
  let lastError = '';
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const result = await params.provider.complete({
      model: params.model,
      messages: lastError
        ? [
            ...messages,
            {
              role: 'user' as const,
              content: `Your parameters were rejected: ${lastError}. Return the corrected JSON object.`,
            },
          ]
        : messages,
      maxTokens: 2_000,
      reasoningEffort: 'low',
      deadlineAt: Date.now() + 45_000,
      signal: params.signal,
    });
    let raw: RawMatch;
    try {
      raw = parseStructuredJsonObject(result.content) as RawMatch;
    } catch {
      lastError = 'the reply was not one JSON object';
      continue;
    }
    const reason =
      typeof raw.reason === 'string' && !namesTemplate(raw.reason)
        ? raw.reason.slice(0, 300)
        : '';
    if (
      raw.templateId === null ||
      raw.templateId === undefined ||
      raw.templateId === ''
    ) {
      return {
        match: null,
        alternatives: knownIds(raw.alternatives),
        reason,
        given: {},
      };
    }
    const template =
      typeof raw.templateId === 'string'
        ? getVideoTemplate(raw.templateId)
        : undefined;
    if (!template) {
      lastError = `unknown templateId ${JSON.stringify(raw.templateId)}`;
      continue;
    }
    const given =
      raw.params && typeof raw.params === 'object' && !Array.isArray(raw.params)
        ? (raw.params as Record<string, unknown>)
        : {};
    try {
      const values = resolveTemplateParams(template, given);
      const confidence =
        raw.confidence === 'high' || raw.confidence === 'low'
          ? raw.confidence
          : 'medium';
      return {
        match: { templateId: template.id, params: values, confidence, reason },
        alternatives: knownIds(raw.alternatives, template.id),
        given,
      };
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
  }
  throw new Error(`Template matching failed: ${lastError}`);
}
