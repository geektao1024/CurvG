import { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';

import type { BoardSpec } from '@/lib/board/spec';
import { timelineValues, type DemoTimeline } from '@/lib/solver/home-demos';
import { cn } from '@/lib/utils';

import { PromptLine } from './prompt-typewriter';
import { SolveGraph } from './solve-graph';
import { SolverMarkdown } from './solver-markdown';
import { prefersReducedMotion, useTimeline } from './use-timeline';

export type SolutionPreviewItem = {
  /** The request, "[…]" marks the math. */
  question: string;
  /** One line of markdown per step (two fit). */
  steps: string[];
  /** Markdown. */
  answer: string;
  check: string;
  board?: BoardSpec;
  timeline: DemoTimeline;
};

export type SolutionPreviewCopy = {
  /** Small label in the card's corner, e.g. "Solution". */
  label: string;
  /** The badge once the answer is checked. */
  checked: string;
  graphAria: string;
  graphReset: string;
};

/**
 * The home hero's right half: what a solved problem looks like, for the
 * request the box beside it is typing. On every switch the graph draws
 * itself, the two key steps arrive, then the checked answer. The finished
 * card is in the server HTML; reduced motion skips the build-up.
 */
export function SolutionPreview({
  items,
  index,
  copy,
  className,
}: {
  items: SolutionPreviewItem[];
  index: number;
  copy: SolutionPreviewCopy;
  className?: string;
}) {
  const item = items[index] ?? items[0];
  const { at, play } = useTimeline(item?.timeline.end ?? 0);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!prefersReducedMotion()) play();
  }, [index, play]);

  if (!item) return null;
  const { timeline } = item;
  const values = timelineValues(timeline, at);
  const stepsShown = timeline.stepsAt.filter((t) => at >= t).length;
  const answerShown = at >= timeline.answerAt;

  return (
    <div className={cn('relative', className)}>
      {/* The stack behind: more solved problems underneath this one. */}
      <div
        aria-hidden
        className="bg-card/70 absolute inset-x-5 top-2 -bottom-2.5 rounded-2xl border shadow-[0_1px_2px_rgba(29,35,33,0.04)]"
      />
      <div
        aria-hidden
        className="bg-card/45 absolute inset-x-10 top-4 -bottom-5 rounded-2xl border"
      />
      <figure className="bg-card relative overflow-hidden rounded-2xl border shadow-[0_1px_2px_rgba(29,35,33,0.05),0_24px_56px_-30px_rgba(29,35,33,0.42)]">
        <figcaption className="flex h-12 items-center gap-3 border-b px-4">
          <span className="text-primary bg-primary/[0.08] shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-[0.14em] uppercase">
            {copy.label}
          </span>
          <PromptLine
            key={index}
            source={item.question}
            className="curvg-fade-in min-w-0 flex-1 truncate text-[13.5px] font-medium"
          />
          <span
            className={cn(
              'inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-600/20 bg-emerald-500/[0.08] px-2 py-0.5 text-[11px] font-medium text-emerald-700 transition-opacity duration-300 dark:text-emerald-300',
              answerShown ? 'opacity-100' : 'opacity-0'
            )}
          >
            <Check className="size-3" aria-hidden />
            {copy.checked}
          </span>
        </figcaption>

        <div className="relative h-[210px] sm:h-[250px] xl:h-[270px]">
          {item.board ? (
            <SolveGraph
              spec={item.board}
              values={values}
              ariaLabel={copy.graphAria}
              resetLabel={copy.graphReset}
              mode="static"
              initialSize={{ width: 620, height: 270 }}
              className="absolute inset-0"
            />
          ) : null}
        </div>

        <ol
          key={index}
          className="min-h-[92px] space-y-2 border-t px-4 py-3.5 text-[14px] leading-6 sm:px-5"
        >
          {item.steps.map((step, i) => (
            <li
              key={i}
              className={cn(
                'flex items-start gap-2.5 transition-[opacity,transform] duration-300 ease-out',
                i < stepsShown
                  ? 'translate-y-0 opacity-100'
                  : 'translate-y-1 opacity-0'
              )}
            >
              <span className="border-primary/30 text-primary mt-[3px] flex size-[18px] shrink-0 items-center justify-center rounded-full border font-mono text-[10px] font-semibold">
                {i + 1}
              </span>
              <SolverMarkdown
                source={step}
                className="min-w-0 text-[14px] [&_p]:my-0"
              />
            </li>
          ))}
        </ol>

        <div
          className={cn(
            'flex min-h-[58px] items-center gap-3 border-t bg-emerald-500/[0.07] px-4 py-2.5 transition-opacity duration-300 sm:px-5',
            answerShown ? 'opacity-100' : 'opacity-0'
          )}
        >
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
            <Check className="size-3.5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <SolverMarkdown
              source={item.answer}
              className="text-[15px] font-semibold [&_p]:my-0"
            />
            <p className="truncate text-[11.5px] text-emerald-800/90 dark:text-emerald-300/90">
              {item.check}
            </p>
          </div>
        </div>
      </figure>
    </div>
  );
}
