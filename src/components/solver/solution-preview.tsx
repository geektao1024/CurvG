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
  /** Short type name in the card's header ("Inequality"). */
  tag?: string;
  /** One line of markdown per step (two fit). */
  steps: string[];
  /** Markdown. */
  answer: string;
  check: string;
  board?: BoardSpec;
  timeline: DemoTimeline;
};

export type SolutionPreviewCopy = {
  /** Small label before the problem, e.g. "Problem". */
  label: string;
  /** Name of the example dots, for screen readers. */
  tabs: string;
  /** The badge once the answer is checked. */
  checked: string;
  graphAria: string;
  graphReset: string;
};

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The home hero's right half: what a solved problem looks like, for the
 * request the box beside it is typing. A header strip counts the examples
 * (`04 / 05 · Inequality`, dots to jump), a band holds the problem, then on
 * every switch the graph draws itself, the two key steps arrive, then the
 * checked answer. The finished card is in the server HTML; reduced motion
 * skips the build-up.
 */
export function SolutionPreview({
  items,
  index,
  copy,
  onPick,
  className,
}: {
  items: SolutionPreviewItem[];
  index: number;
  copy: SolutionPreviewCopy;
  /** A dot was clicked: show that example. */
  onPick?: (index: number) => void;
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
      {/* The stack behind: more solved problems underneath this one. The
          far sheet paints first so the near one covers its edges. */}
      <div
        aria-hidden
        className="bg-card border-border/60 absolute inset-x-9 top-6 -bottom-[18px] rounded-2xl border"
      />
      <div
        aria-hidden
        className="bg-card absolute inset-x-[18px] top-3 -bottom-[9px] rounded-2xl border shadow-[0_1px_2px_rgba(29,35,33,0.04)]"
      />
      <figure className="bg-card relative overflow-hidden rounded-2xl border shadow-[0_1px_2px_rgba(29,35,33,0.05),0_24px_56px_-30px_rgba(29,35,33,0.42)]">
        <figcaption>
          <div className="flex h-11 items-center gap-3 border-b px-4">
            <p className="min-w-0 flex-1 truncate text-sm">
              <span className="text-primary font-mono text-xs font-semibold tabular-nums">
                {pad(index + 1)}
                <span className="text-muted-foreground/60">
                  {' / '}
                  {pad(items.length)}
                </span>
              </span>
              {item.tag ? (
                <>
                  <span className="text-muted-foreground mx-2" aria-hidden>
                    ·
                  </span>
                  <span key={index} className="curvg-fade-in font-medium">
                    {item.tag}
                  </span>
                </>
              ) : null}
            </p>
            <span
              className={cn(
                'inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-600/20 bg-emerald-500/[0.08] px-2 py-0.5 text-[11px] font-medium text-emerald-700 transition-opacity duration-300 dark:text-emerald-300',
                answerShown ? 'opacity-100' : 'opacity-0'
              )}
            >
              <Check className="size-3" aria-hidden />
              {copy.checked}
            </span>
            {onPick && items.length > 1 ? (
              <div
                role="group"
                aria-label={copy.tabs}
                className="-mr-1 flex shrink-0 items-center"
              >
                {items.map((entry, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={entry.tag ?? pad(i + 1)}
                    aria-pressed={i === index}
                    title={entry.tag}
                    onClick={() => onPick(i)}
                    className="group grid h-6 place-items-center px-[3px]"
                  >
                    <span
                      className={cn(
                        'block h-1.5 rounded-full transition-all duration-300',
                        i === index
                          ? 'bg-primary w-4'
                          : 'bg-border group-hover:bg-muted-foreground/50 w-1.5'
                      )}
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <div className="bg-muted/35 flex min-h-11 items-center gap-2.5 border-b px-4 py-2">
            <span className="text-muted-foreground shrink-0 font-mono text-[10px] font-semibold tracking-[0.14em] uppercase">
              {copy.label}
            </span>
            <PromptLine
              key={index}
              source={item.question}
              className="curvg-fade-in min-w-0 flex-1 truncate text-[13.5px] font-medium"
            />
          </div>
        </figcaption>

        <div className="relative h-[200px] sm:h-[236px] xl:h-[250px]">
          {item.board ? (
            <SolveGraph
              spec={item.board}
              values={values}
              ariaLabel={copy.graphAria}
              resetLabel={copy.graphReset}
              mode="static"
              initialSize={{ width: 620, height: 250 }}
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
