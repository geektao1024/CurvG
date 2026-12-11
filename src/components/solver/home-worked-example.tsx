import { useEffect, useMemo, useRef } from 'react';
import { ArrowRight, Check, RotateCcw } from 'lucide-react';

import type { BoardColor, BoardSpec } from '@/lib/board/spec';
import { timelineValues, type DemoTimeline } from '@/lib/solver/home-demos';
import { cn } from '@/lib/utils';
import { BOARD_PALETTES } from '@/components/lab-board';
import { SectionHeading } from '@/components/section-heading';

import { PromptLine } from './prompt-typewriter';
import { SolveGraph } from './solve-graph';
import { SolverMarkdown } from './solver-markdown';
import { prefersReducedMotion, useTimeline } from './use-timeline';

export type HomeWorkedExampleCopy = {
  eyebrow: string;
  title: string;
  description: string;
  /** Small label before the problem ("Problem"). */
  questionLabel: string;
  /** The problem, "[…]" marks the math. */
  question: string;
  /** "### Title\nbody" per step; the last section is the answer. */
  steps: string;
  check: string;
  graphAria: string;
  graphReset: string;
  graphHint: string;
  cta: string;
  replay: string;
};

/** One key entry under the steps: how a colour on the graph reads. */
export type GraphLegendItem = {
  kind: 'line' | 'dash' | 'fill';
  color: BoardColor;
  label: string;
};

type Section = { title: string; body: string };

const pad = (n: number) => String(n).padStart(2, '0');

function sections(source: string): Section[] {
  return source
    .split(/^###\s+/m)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const [title, ...rest] = chunk.split('\n');
      return { title: title.trim(), body: rest.join('\n').trim() };
    });
}

/**
 * One problem worked on the home page: the steps arrive one by one while the
 * graph builds what each step talks about, then the checked answer lands.
 * Plays once when scrolled into view; Replay plays it again. Every step is
 * in the server HTML (and stays visible without script); reduced motion
 * shows the finished state. The board animates itself through params (see
 * lib/solver/home-demos), so the finished graph is the same board.
 */
export function HomeWorkedExample({
  id,
  copy,
  board,
  timeline,
  legend,
  onTry,
}: {
  id: string;
  copy: HomeWorkedExampleCopy;
  board?: BoardSpec;
  timeline: DemoTimeline;
  legend?: GraphLegendItem[];
  onTry: () => void;
}) {
  const all = useMemo(() => sections(copy.steps), [copy.steps]);
  const steps = all.slice(0, -1);
  const answer = all.at(-1);
  const { at, play, hold } = useTimeline(timeline.end);
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = card.current;
    if (!el || prefersReducedMotion()) return;
    hold();
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        play();
      },
      { threshold: 0.35 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hold, play]);

  const done = at === Number.POSITIVE_INFINITY;
  const values = timelineValues(timeline, at);
  const stepsShown = timeline.stepsAt.filter((t) => at >= t).length;
  const answerShown = at >= timeline.answerAt;

  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="relative scroll-mt-16"
    >
      <div className="curvg-stage curvg-frame border-b">
        <div className="curvg-section-spacing">
          <SectionHeading
            id={`${id}-title`}
            eyebrow={copy.eyebrow}
            title={copy.title}
            description={copy.description}
          />
          <div
            ref={card}
            className="bg-card mt-10 overflow-hidden rounded-2xl border shadow-[0_1px_2px_rgba(29,35,33,0.04),0_22px_48px_-32px_rgba(29,35,33,0.4)]"
          >
            <div className="flex items-center gap-3 border-b px-5 py-3 sm:px-6">
              <span className="text-primary bg-primary/[0.08] shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-[0.14em] uppercase">
                {copy.questionLabel}
              </span>
              <PromptLine
                source={copy.question}
                className="min-w-0 flex-1 text-[15px] leading-7 font-medium"
              />
              <span
                className="text-muted-foreground hidden shrink-0 font-mono text-xs tabular-nums sm:inline"
                aria-hidden
              >
                <span className="text-primary font-semibold">
                  {pad(stepsShown)}
                </span>
                {' / '}
                {pad(steps.length)}
              </span>
              <button
                type="button"
                onClick={play}
                className="text-muted-foreground hover:text-foreground hover:bg-muted inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors"
              >
                <RotateCcw className="size-3.5" aria-hidden />
                {copy.replay}
              </button>
            </div>

            <div className="grid lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
              <div className="flex flex-col px-5 py-6 sm:px-6 sm:py-7">
                <ol className="relative">
                  {steps.map((step, i) => {
                    const shown = i < stepsShown;
                    return (
                      <li
                        key={step.title}
                        className="relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3.5 pb-6 last:pb-0"
                      >
                        {/* The rail between step numbers; it fills as the
                            next step arrives. */}
                        {i < steps.length - 1 ? (
                          <span
                            aria-hidden
                            className="bg-border absolute top-8 bottom-1 left-[0.8125rem] w-px overflow-hidden"
                          >
                            <span
                              className={cn(
                                'bg-primary/45 absolute inset-0 origin-top transition-transform duration-500 ease-out',
                                i + 1 < stepsShown ? 'scale-y-100' : 'scale-y-0'
                              )}
                            />
                          </span>
                        ) : null}
                        <span
                          className={cn(
                            'bg-card relative flex size-7 items-center justify-center rounded-full border font-mono text-xs font-semibold transition-colors duration-300',
                            shown
                              ? 'border-primary/30 text-primary'
                              : 'text-muted-foreground/60 border-dashed'
                          )}
                        >
                          {i + 1}
                        </span>
                        {/* Steps still to come wait blurred in place, so the
                            column keeps its shape while the graph draws. */}
                        <div
                          className={cn(
                            'min-w-0 transition-[opacity,filter,transform] duration-500 ease-out',
                            shown
                              ? 'blur-0 translate-y-0 opacity-100'
                              : 'translate-y-1 opacity-30 blur-[3px] select-none'
                          )}
                        >
                          <p className="pt-0.5 text-[15px] font-semibold">
                            {step.title}
                          </p>
                          <SolverMarkdown
                            source={step.body}
                            className="text-[14.5px] [&_.katex]:whitespace-nowrap [&_.solver-math-display]:my-2 [&_p]:my-1"
                          />
                        </div>
                      </li>
                    );
                  })}
                </ol>
                {legend?.length ? (
                  <ul className="text-muted-foreground mt-8 grid gap-x-6 gap-y-2 border-t border-dashed pt-4 text-xs sm:grid-cols-2 lg:mt-auto">
                    {legend.map((item) => (
                      <li
                        key={item.label}
                        className="flex items-center gap-2.5"
                      >
                        <LegendSwatch item={item} />
                        {item.label}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
              {board ? (
                <div className="relative min-h-[300px] border-t sm:min-h-[360px] lg:min-h-[420px] lg:border-t-0 lg:border-l">
                  <SolveGraph
                    spec={board}
                    values={values}
                    ariaLabel={copy.graphAria}
                    resetLabel={copy.graphReset}
                    hint={done ? copy.graphHint : undefined}
                    mode="page"
                    initialSize={{ width: 690, height: 420 }}
                    className="absolute inset-0"
                  />
                </div>
              ) : null}
            </div>

            {answer ? (
              <div
                className={cn(
                  'flex flex-wrap items-center gap-x-4 gap-y-3 border-t px-5 py-4 transition-colors duration-500 sm:px-6',
                  answerShown ? 'bg-emerald-500/[0.07]' : 'bg-muted/30'
                )}
              >
                <span
                  className={cn(
                    'flex size-7 shrink-0 items-center justify-center rounded-full border transition-colors duration-300',
                    answerShown
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'text-muted-foreground/50 border-dashed'
                  )}
                >
                  <Check className="size-4" aria-hidden />
                </span>
                <div
                  className={cn(
                    'min-w-0 transition-[opacity,filter] duration-500 ease-out',
                    answerShown
                      ? 'blur-0 opacity-100'
                      : 'opacity-30 blur-[3px] select-none'
                  )}
                >
                  <SolverMarkdown
                    source={answer.body}
                    className="text-base font-semibold [&_.katex]:text-[1.1em] [&_p]:my-0"
                  />
                  <p className="text-xs text-emerald-800 dark:text-emerald-300">
                    {copy.check}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onTry}
                  className="bg-foreground text-background group ml-auto inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-opacity hover:opacity-90"
                >
                  {copy.cta}
                  <ArrowRight
                    className="size-4 transition-transform group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

function LegendSwatch({ item }: { item: GraphLegendItem }) {
  const color = BOARD_PALETTES.paper[item.color];
  if (item.kind === 'fill') {
    return (
      <span
        aria-hidden
        className="h-3 w-5 shrink-0 rounded-[3px] border"
        style={{
          background: `color-mix(in srgb, ${color} 18%, transparent)`,
          borderColor: `color-mix(in srgb, ${color} 55%, transparent)`,
        }}
      />
    );
  }
  return (
    <svg aria-hidden className="h-3 w-5 shrink-0" viewBox="0 0 20 12">
      <line
        x1="1"
        y1="6"
        x2="19"
        y2="6"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeDasharray={item.kind === 'dash' ? '4 3' : undefined}
      />
    </svg>
  );
}
