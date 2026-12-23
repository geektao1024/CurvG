import { useEffect, useMemo } from 'react';
import { ArrowRight, Clapperboard, Play } from 'lucide-react';

import type { SolveVideo } from '@/lib/solver/types';
import { buildVideoTemplate, getVideoTemplate } from '@/lib/video-templates';
import { PreviewCanvas } from '@/components/video-studio/preview-canvas';

/**
 * The film that pictures the problem just solved: its key frame sketched
 * from the problem's own numbers, one line on what it shows, and one button
 * that makes it. Loaded on demand (the templates are heavy) and only when
 * the server matched a film; there is no card otherwise.
 */

export type SolveVideoCopy = {
  eyebrow: string;
  make: string;
  adjust: string;
  /** Under the buttons: what it costs and how long it takes. */
  terms: string;
  seconds: (value: number) => string;
};

export default function SolveVideoCard({
  video,
  copy,
  locale,
  adjustHref,
  onView,
  onMake,
  onAdjust,
}: {
  video: SolveVideo;
  copy: SolveVideoCopy;
  locale: 'en' | 'zh';
  adjustHref: string;
  onView?: () => void;
  /** `title`: the film's name, for the sign-in wall. */
  onMake: (title: string) => void;
  onAdjust: () => void;
}) {
  const film = useMemo(() => {
    const template = getVideoTemplate(video.templateId);
    if (!template) return undefined;
    try {
      const built = buildVideoTemplate({
        id: template.id,
        params: video.params,
        context: { locale, frame: '16:9', theme: 'paper' },
      });
      return {
        title: template.title[locale],
        preview: template.preview(built.params),
        seconds: Math.round(built.durationSeconds),
      };
    } catch {
      // A template changed since this answer was stored: no card.
      return undefined;
    }
  }, [video, locale]);

  const shown = !!film;
  useEffect(() => {
    if (shown) onView?.();
    // Once per card.
  }, [shown]);

  if (!film) return null;
  return (
    <section
      aria-label={copy.eyebrow}
      className="bg-card mt-5 grid gap-4 overflow-hidden rounded-2xl border p-3 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] sm:p-4"
    >
      <button
        type="button"
        onClick={() => onMake(film.title)}
        aria-label={copy.make}
        className="group focus-visible:ring-primary/45 relative block w-full rounded-xl focus-visible:ring-2 focus-visible:outline-none"
      >
        <PreviewCanvas
          preview={film.preview}
          frame="16:9"
          theme="paper"
          label={film.title}
          className="curvg-sketch-draw shadow-none"
        />
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="bg-foreground/85 text-background flex size-11 items-center justify-center rounded-full shadow-lg transition-transform group-hover:scale-105 motion-reduce:transition-none">
            <Play className="ml-0.5 size-5 fill-current" />
          </span>
        </span>
        <span className="absolute right-2 bottom-2 rounded-md bg-black/65 px-1.5 py-0.5 font-mono text-[10px] text-white">
          {copy.seconds(film.seconds)}
        </span>
      </button>
      <div className="flex min-w-0 flex-col">
        <p className="text-primary flex items-center gap-1.5 text-xs font-medium">
          <Clapperboard className="size-3.5" />
          {copy.eyebrow}
        </p>
        <h3 className="mt-1 text-[15px] leading-snug font-semibold">
          {film.title}
        </h3>
        {video.note ? (
          <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
            {video.note}
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 sm:mt-auto sm:pt-3">
          <button
            type="button"
            onClick={() => onMake(film.title)}
            className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors"
          >
            <Play className="size-3.5 fill-current" />
            {copy.make}
          </button>
          <a
            href={adjustHref}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.button !== 0) return;
              event.preventDefault();
              onAdjust();
            }}
            className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm font-medium"
          >
            {copy.adjust}
            <ArrowRight className="size-3.5" />
          </a>
        </div>
        <p className="text-muted-foreground mt-2 text-xs">{copy.terms}</p>
      </div>
    </section>
  );
}
