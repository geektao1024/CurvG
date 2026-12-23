import { useEffect, useRef, useState } from 'react';

import { cn } from '@/lib/utils';

import { PromptLine } from './prompt-typewriter';

export type VideoPreviewItem = {
  /** The request, "[…]" marks the math. */
  prompt: string;
  /** Short name on its button and in the card's header. */
  tag: string;
  /** A math mark before the tag. */
  mark: string;
  /** A film rendered from exactly this request. */
  src: string;
  poster: string;
};

export type VideoPreviewCopy = {
  /** Small label before the request. */
  label: string;
  /** Name of the example dots, for screen readers. */
  tabs: string;
  /** The badge in the header: this is a real film, not a mock-up. */
  badge: string;
  /** Facts in the strip under the film. */
  facts: string[];
};

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The home hero's right half in video mode: the film CurvG rendered for the
 * request the box is typing. Same card as SolutionPreview, so switching the
 * mode swaps the content and not the page. Films load only in this mode;
 * the poster stands in until one plays, and reduced motion keeps the poster.
 */
export function VideoPreview({
  items,
  index,
  copy,
  onPick,
}: {
  items: VideoPreviewItem[];
  index: number;
  copy: VideoPreviewCopy;
  onPick?: (index: number) => void;
}) {
  const item = items[index] ?? items[0];
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setPlaying(false);
    const video = ref.current;
    if (!video) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    video.play().catch(() => undefined);
  }, [item?.src]);

  if (!item) return null;
  return (
    <div className="relative">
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
              <span className="text-muted-foreground mx-2" aria-hidden>
                ·
              </span>
              <span key={index} className="curvg-fade-in font-medium">
                {item.tag}
              </span>
            </p>
            <span className="border-primary/20 bg-primary/[0.07] text-primary inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-medium">
              {copy.badge}
            </span>
            {onPick && items.length > 1 ? (
              <div
                role="group"
                aria-label={copy.tabs}
                className="-mr-1 flex shrink-0 items-center"
              >
                {items.map((entry, i) => (
                  <button
                    key={entry.src}
                    type="button"
                    aria-label={entry.tag}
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
              source={item.prompt}
              className="curvg-fade-in min-w-0 flex-1 truncate text-[13.5px] font-medium"
            />
          </div>
        </figcaption>
        <div className="relative aspect-video overflow-hidden bg-[#f6f4ef]">
          <video
            key={item.src}
            ref={ref}
            src={item.src}
            poster={item.poster}
            muted
            loop
            playsInline
            preload="none"
            aria-label={item.tag}
            onPlaying={() => setPlaying(true)}
            className="absolute inset-0 size-full object-cover"
          />
          {/* Keeps the frame filled while the film is still loading. */}
          <img
            src={item.poster}
            alt=""
            className={cn(
              'pointer-events-none absolute inset-0 size-full object-cover transition-opacity duration-300',
              playing ? 'opacity-0' : 'opacity-100'
            )}
          />
        </div>
        <ul className="text-muted-foreground flex min-h-[58px] flex-wrap items-center gap-x-5 gap-y-1 border-t px-4 py-3 text-[12.5px] sm:px-5">
          {copy.facts.map((fact) => (
            <li key={fact} className="inline-flex items-center gap-2">
              <span className="bg-brand size-1 rounded-full" aria-hidden />
              {fact}
            </li>
          ))}
        </ul>
      </figure>
    </div>
  );
}
