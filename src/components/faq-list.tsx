import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export type FaqItem = { key: string; question: string; answer: string };

/**
 * FAQ: eyebrow, heading, lead, then native <details> rows that expand
 * smoothly (`.curvg-disclosure` in globals.css); answers stay in the HTML
 * while folded. `center` stacks the heading over the list (pricing);
 * `split` puts the heading, and an optional `aside` under it, in a sticky
 * left column beside the list (homepage). FAQPage structured data is
 * emitted by each route.
 */
export function FaqList({
  eyebrow,
  title,
  description,
  items,
  layout = 'center',
  aside,
}: {
  eyebrow: string;
  title: string;
  description: string;
  items: readonly FaqItem[];
  layout?: 'center' | 'split';
  aside?: ReactNode;
}) {
  const split = layout === 'split';
  return (
    <div
      className={cn(
        split
          ? 'grid gap-10 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:gap-16'
          : 'mx-auto max-w-3xl'
      )}
    >
      <div
        className={cn(
          split
            ? 'lg:sticky lg:top-28 lg:self-start'
            : 'mb-10 text-center sm:mb-12'
        )}
      >
        <p className="text-primary font-mono text-xs font-semibold tracking-[0.18em] uppercase">
          {eyebrow}
        </p>
        <h2
          className={cn(
            'curvg-heading',
            split ? 'mt-3 text-3xl sm:text-4xl' : 'mt-4 text-4xl sm:text-5xl'
          )}
        >
          {title}
        </h2>
        <p
          className={cn(
            'text-muted-foreground leading-7',
            split ? 'mt-3' : 'mx-auto mt-5 max-w-xl'
          )}
        >
          {description}
        </p>
        {aside ? <div className="mt-6">{aside}</div> : null}
      </div>
      <div className="border-border w-full border-y">
        {items.map(({ key, question, answer }) => (
          <details
            key={key}
            className="curvg-disclosure group border-border border-b last:border-b-0"
          >
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-6 py-5 text-left text-base font-semibold [&::-webkit-details-marker]:hidden">
              <span>{question}</span>
              <span
                aria-hidden
                className="text-primary group-open:bg-accent grid size-7 shrink-0 place-items-center rounded-full border text-lg font-normal transition-[transform,background-color] duration-300 group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <p className="text-muted-foreground max-w-2xl pb-6 leading-relaxed">
              {answer}
            </p>
          </details>
        ))}
      </div>
    </div>
  );
}
