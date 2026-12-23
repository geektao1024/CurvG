import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardList,
  ListChecks,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';

import type { PracticeTestView } from '@/lib/practice/types';
import { cn } from '@/lib/utils';
import { SolveGraph } from '@/components/solver/solve-graph';
import { SolverMarkdown } from '@/components/solver/solver-markdown';

/**
 * The practice-test player (docs/SOLVER_PLAN.md §3 item 3): one question at
 * a time, pick a choice, Check, Show steps (with the graph when there is
 * one), a progress bar and a running score; at the end, the score per unit
 * and "practice my mistakes". Progress is kept per test in this browser.
 * Used in the solver's right panel, inline on phones, and server-rendered
 * with a sample test on /practice-tests pages.
 */

export type PracticePlayerCopy = {
  questionOf: (n: number, total: number) => string;
  score: (right: number, answered: number) => string;
  check: string;
  showSteps: string;
  hideSteps: string;
  previous: string;
  next: string;
  seeResults: string;
  correct: string;
  incorrect: string;
  keyChecked: string;
  resultsTitle: string;
  byUnit: string;
  retryMistakes: string;
  /** Under the score: a fresh test on the same topic. */
  another: string;
  restart: string;
  reviewAnswers: string;
  graphAria: string;
  graphReset: string;
  graphHint: string;
};

type Progress = {
  index: number;
  picks: Record<string, number>;
  checked: Record<string, true>;
  done: boolean;
};

const EMPTY: Progress = { index: 0, picks: {}, checked: {}, done: false };
const LETTERS = ['A', 'B', 'C', 'D', 'E'];

function storageKey(id: string) {
  return `curvg.practice.${id}`;
}

function load(id: string): Progress {
  try {
    const raw = window.localStorage.getItem(storageKey(id));
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Progress;
    return { ...EMPTY, ...parsed };
  } catch {
    return EMPTY;
  }
}

function save(id: string, progress: Progress) {
  try {
    window.localStorage.setItem(storageKey(id), JSON.stringify(progress));
  } catch {}
}

export function PracticePlayer({
  test,
  copy,
  onRetryMistakes,
  onAnother,
  anotherLabel,
  persist = true,
  className,
}: {
  test: PracticeTestView;
  copy: PracticePlayerCopy;
  /** Units the student missed; omitted where a new test can't be made. */
  onRetryMistakes?: (units: string[]) => void;
  /** A new test like this one (the sample test opens the builder instead). */
  onAnother?: () => void;
  anotherLabel?: string;
  /** Keep progress in localStorage (off for the static sample). */
  persist?: boolean;
  className?: string;
}) {
  const [progress, setProgress] = useState<Progress>(EMPTY);
  const [showSteps, setShowSteps] = useState(false);
  // Restore after hydration: the server render is always question 1.
  useEffect(() => {
    if (persist) setProgress(load(test.id));
  }, [persist, test.id]);
  const update = (next: Progress) => {
    setProgress(next);
    if (persist) save(test.id, next);
  };

  const total = test.questions.length;
  const index = Math.min(progress.index, total - 1);
  const question = test.questions[index];
  const answered = Object.keys(progress.checked).length;
  const right = test.questions.filter(
    (q) => progress.checked[q.id] && progress.picks[q.id] === q.correct
  ).length;
  const pick = progress.picks[question.id];
  const checked = !!progress.checked[question.id];

  useEffect(() => setShowSteps(false), [index]);

  const units = useMemo(() => {
    const map = new Map<string, { right: number; total: number }>();
    for (const q of test.questions) {
      const unit = q.unit || test.title;
      const entry = map.get(unit) ?? { right: 0, total: 0 };
      entry.total += 1;
      if (progress.picks[q.id] === q.correct) entry.right += 1;
      map.set(unit, entry);
    }
    return [...map];
  }, [progress.picks, test.questions, test.title]);

  if (progress.done) {
    const missed = units
      .filter(([, u]) => u.right < u.total)
      .map(([name]) => name);
    return (
      <div className={cn('flex flex-col gap-5 p-5', className)}>
        <div>
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            {copy.resultsTitle}
          </p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">
            {right}/{total}
          </p>
          <ProgressBar value={right} total={total} tone="score" />
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">{copy.byUnit}</p>
          <ul className="grid gap-2">
            {units.map(([name, u]) => (
              <li key={name} className="text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate">{name}</span>
                  <span className="text-muted-foreground shrink-0 tabular-nums">
                    {u.right}/{u.total}
                  </span>
                </div>
                <ProgressBar
                  value={u.right}
                  total={u.total}
                  tone="score"
                  thin
                />
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-wrap gap-2">
          {onRetryMistakes && missed.length > 0 ? (
            <button
              type="button"
              onClick={() => onRetryMistakes(missed)}
              className="bg-primary text-primary-foreground inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium"
            >
              <ListChecks className="size-4" />
              {copy.retryMistakes}
            </button>
          ) : null}
          {onAnother ? (
            <button
              type="button"
              onClick={onAnother}
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium',
                // One main button: mistakes first, then a fresh set.
                onRetryMistakes && missed.length > 0
                  ? 'hover:bg-muted border'
                  : 'bg-primary text-primary-foreground'
              )}
            >
              <ClipboardList className="size-4" />
              {anotherLabel ?? copy.another}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => update({ ...progress, done: false, index: 0 })}
            className="hover:bg-muted inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-sm font-medium"
          >
            {copy.reviewAnswers}
          </button>
          <button
            type="button"
            onClick={() => update(EMPTY)}
            className="hover:bg-muted inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-sm font-medium"
          >
            <RotateCcw className="size-3.5" />
            {copy.restart}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      <div className="border-b px-5 pt-4 pb-3">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="text-muted-foreground font-medium">
            {copy.questionOf(index + 1, total)}
          </span>
          <span className="text-muted-foreground tabular-nums">
            {copy.score(right, answered)}
          </span>
        </div>
        <ProgressBar value={answered} total={total} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {question.unit ? (
          <p className="bg-muted text-muted-foreground mb-3 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium">
            {question.unit}
          </p>
        ) : null}
        <SolverMarkdown source={question.q} className="[&_p]:my-1" />
        <ul className="mt-4 grid gap-2" role="radiogroup">
          {question.choices.map((choice, i) => {
            const chosen = pick === i;
            const isRight = i === question.correct;
            return (
              <li key={`${question.id}-${i}`}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={chosen}
                  disabled={checked}
                  onClick={() =>
                    update({
                      ...progress,
                      picks: { ...progress.picks, [question.id]: i },
                    })
                  }
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors',
                    !checked && 'hover:border-primary/50 hover:bg-accent/60',
                    !checked && chosen && 'border-primary bg-accent',
                    checked &&
                      isRight &&
                      'border-[#2f8f4e]/50 bg-[rgba(47,143,78,0.08)]',
                    checked &&
                      chosen &&
                      !isRight &&
                      'border-[#c9800f]/60 bg-[rgba(201,128,15,0.1)]'
                  )}
                >
                  <span
                    className={cn(
                      'inline-flex size-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs',
                      chosen && !checked && 'border-primary text-primary',
                      checked && isRight && 'border-[#2f8f4e] text-[#2f8f4e]'
                    )}
                  >
                    {checked && isRight ? (
                      <Check className="size-3.5" />
                    ) : checked && chosen ? (
                      <X className="size-3.5" />
                    ) : (
                      LETTERS[i]
                    )}
                  </span>
                  <SolverMarkdown
                    source={choice}
                    className="min-w-0 flex-1 [&_p]:my-0"
                  />
                </button>
              </li>
            );
          })}
        </ul>

        {checked ? (
          <div className="mt-4">
            <p
              className={cn(
                'text-sm font-semibold',
                pick === question.correct
                  ? 'text-[#2f8f4e] dark:text-[#5fe08f]'
                  : 'text-[#7a4a05] dark:text-[#ffcf85]'
              )}
            >
              {pick === question.correct ? copy.correct : copy.incorrect}
            </p>
            <button
              type="button"
              onClick={() => setShowSteps((v) => !v)}
              className="text-primary mt-1 text-sm font-medium"
            >
              {showSteps ? copy.hideSteps : copy.showSteps}
            </button>
            {showSteps ? (
              <div className="bg-muted/40 mt-3 rounded-xl border p-4">
                <SolverMarkdown source={question.steps} />
                {question.board ? (
                  <div className="bg-card mt-3 overflow-hidden rounded-lg border">
                    <SolveGraph
                      spec={question.board}
                      ariaLabel={copy.graphAria}
                      resetLabel={copy.graphReset}
                      hint={copy.graphHint}
                      className="aspect-[4/3] w-full"
                    />
                  </div>
                ) : null}
                <p className="text-muted-foreground mt-3 flex items-start gap-1.5 text-xs">
                  <ShieldCheck className="mt-px size-3.5 shrink-0 text-[#2f8f4e]" />
                  <span>
                    {copy.keyChecked} {question.check.note}
                  </span>
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-2 border-t px-5 py-3">
        <button
          type="button"
          onClick={() => update({ ...progress, index: index - 1 })}
          disabled={index === 0}
          className="hover:bg-muted inline-flex h-9 items-center gap-1 rounded-full px-3 text-sm disabled:opacity-35"
        >
          <ArrowLeft className="size-4" />
          {copy.previous}
        </button>
        {!checked ? (
          <button
            type="button"
            disabled={pick === undefined}
            onClick={() =>
              update({
                ...progress,
                checked: { ...progress.checked, [question.id]: true },
              })
            }
            className="bg-foreground text-background inline-flex h-9 items-center rounded-full px-5 text-sm font-medium disabled:opacity-35"
          >
            {copy.check}
          </button>
        ) : index < total - 1 ? (
          <button
            type="button"
            onClick={() => update({ ...progress, index: index + 1 })}
            className="bg-foreground text-background inline-flex h-9 items-center gap-1 rounded-full px-5 text-sm font-medium"
          >
            {copy.next}
            <ArrowRight className="size-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => update({ ...progress, done: true })}
            className="bg-primary text-primary-foreground inline-flex h-9 items-center rounded-full px-5 text-sm font-medium"
          >
            {copy.seeResults}
          </button>
        )}
      </div>
    </div>
  );
}

function ProgressBar({
  value,
  total,
  tone,
  thin,
}: {
  value: number;
  total: number;
  tone?: 'score';
  thin?: boolean;
}) {
  const pct = total ? Math.round((100 * value) / total) : 0;
  return (
    <div
      className={cn(
        'bg-muted mt-2 overflow-hidden rounded-full',
        thin ? 'h-1' : 'h-1.5'
      )}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={value}
    >
      <div
        className={cn(
          'h-full rounded-full transition-[width] duration-300',
          tone === 'score' ? 'bg-[#2f8f4e]' : 'bg-primary'
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
