import { useEffect, useMemo, useState } from 'react';

import { cn } from '@/lib/utils';

/** A prompt split into plain text and the math it is about (a chip). */
export type PromptPart = { text: string; chip?: boolean };

/** "[…]" marks a chip: "Find the area between [y = 2x] and [y = x²]". */
export function parsePrompt(source: string): PromptPart[] {
  const parts: PromptPart[] = [];
  const pattern = /\[([^\]]+)\]/g;
  let last = 0;
  for (let match = pattern.exec(source); match; match = pattern.exec(source)) {
    if (match.index > last)
      parts.push({ text: source.slice(last, match.index) });
    parts.push({ text: match[1], chip: true });
    last = match.index + match[0].length;
  }
  if (last < source.length) parts.push({ text: source.slice(last) });
  return parts;
}

/** The prompt as the solver should receive it: chips become plain text. */
export const promptText = (source: string) =>
  parsePrompt(source)
    .map((part) => part.text)
    .join('');

/** One keystroke: a character, or a whole chip that pops in at once. */
type Unit = { part: number; chip: boolean };

function unitsOf(parts: PromptPart[]): Unit[] {
  return parts.flatMap((part, index): Unit[] =>
    part.chip
      ? [{ part: index, chip: true }]
      : Array.from(part.text, () => ({ part: index, chip: false }))
  );
}

export const HOLD_MS = 2400;
const FADE_MS = 240;

/**
 * Example requests typed into an empty question box, one after another:
 * characters arrive one by one, the math in each request pops in as a chip,
 * a finished request holds, fades, and the next one starts. The server
 * renders the first request in full; the first change is a fade to the
 * second, so nothing flashes on hydration. Pauses while `active` is false;
 * reduced motion keeps the first request still.
 */
export function PromptTypewriter({
  prompts,
  active,
  onIndexChange,
  onHoldChange,
  className,
}: {
  /** Requests with "[…]" chips (see parsePrompt). */
  prompts: string[];
  active: boolean;
  onIndexChange?: (index: number) => void;
  /** True while a finished request holds (for HOLD_MS) before the next. */
  onHoldChange?: (holding: boolean) => void;
  className?: string;
}) {
  const parsed = useMemo(() => prompts.map(parsePrompt), [prompts]);
  const [state, setState] = useState({
    index: 0,
    typed: Number.POSITIVE_INFINITY,
    fading: false,
  });
  const [still, setStill] = useState(true);

  useEffect(() => {
    setStill(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);

  useEffect(() => {
    onIndexChange?.(state.index);
  }, [state.index, onIndexChange]);

  const holding =
    active &&
    !still &&
    !state.fading &&
    state.typed >= unitsOf(parsed[state.index] ?? []).length;
  useEffect(() => {
    onHoldChange?.(holding);
  }, [holding, onHoldChange]);

  useEffect(() => {
    if (!active || still || parsed.length === 0) return;
    const units = unitsOf(parsed[state.index]);
    let delay: number;
    let next: (s: typeof state) => typeof state;
    if (state.fading) {
      delay = FADE_MS;
      next = (s) => ({
        index: (s.index + 1) % parsed.length,
        typed: 0,
        fading: false,
      });
    } else if (state.typed < units.length) {
      const unit = units[state.typed];
      delay = unit.chip ? 170 : 30 + Math.random() * 34;
      next = (s) => ({ ...s, typed: s.typed + 1 });
    } else {
      delay = HOLD_MS;
      next = (s) => ({ ...s, fading: true });
    }
    const timer = window.setTimeout(() => setState(next), delay);
    return () => window.clearTimeout(timer);
  }, [active, still, parsed, state]);

  const parts = parsed[state.index] ?? [];
  const units = unitsOf(parts);
  const typed = Math.min(state.typed, units.length);
  // How much of each part is on screen.
  const shown = new Map<number, number>();
  for (const unit of units.slice(0, typed)) {
    shown.set(unit.part, (shown.get(unit.part) ?? 0) + 1);
  }

  return (
    <div
      aria-hidden
      className={cn(
        'transition-opacity duration-200',
        state.fading && 'opacity-0',
        className
      )}
    >
      {parts.map((part, index) => {
        const count = shown.get(index) ?? 0;
        if (count === 0) return null;
        return part.chip ? (
          <span
            key={`${state.index}-${index}`}
            className="curvg-chip-pop border-primary/25 bg-primary/[0.07] text-foreground mx-0.5 inline-block rounded-md border px-1.5 font-mono text-[0.86em] leading-[1.65] font-medium shadow-[0_1px_2px_rgba(29,35,33,0.05)]"
          >
            {part.text}
          </span>
        ) : (
          <span key={`${state.index}-${index}`}>
            {Array.from(part.text).slice(0, count).join('')}
          </span>
        );
      })}
      {!still ? <span className="curvg-cursor" /> : null}
    </div>
  );
}

/** A request shown in full, its math in chips (card headers). */
export function PromptLine({
  source,
  className,
}: {
  source: string;
  className?: string;
}) {
  const parts = useMemo(() => parsePrompt(source), [source]);
  return (
    <p className={className}>
      {parts.map((part, i) =>
        part.chip ? (
          <span
            key={i}
            className="border-primary/25 bg-primary/[0.07] mx-0.5 inline-block rounded-md border px-1.5 font-mono text-[0.88em] leading-[1.6] whitespace-nowrap"
          >
            {part.text}
          </span>
        ) : (
          <span key={i}>{part.text}</span>
        )
      )}
    </p>
  );
}
