import { LoaderCircle, TriangleAlert, X } from 'lucide-react';

import { cn } from '@/lib/utils';

import { SolverMarkdown } from './solver-markdown';
import type { PhotoState } from './use-photo-reader';

export type PhotoTrayCopy = {
  reading: string;
  readAs: string;
  choose: string;
  remove: string;
};

/**
 * Above the question box while a photo is in play: the thumbnail, what is
 * happening ("Reading your photo…", "We read this as…"), and on a worksheet
 * the problems found, one button each. Never shows for the idle state.
 */
export function PhotoTray({
  state,
  copy,
  onChoose,
  onClear,
  className,
}: {
  state: PhotoState;
  copy: PhotoTrayCopy;
  onChoose: (text: string) => void;
  onClear: () => void;
  className?: string;
}) {
  if (state.status === 'idle') return null;
  const preview = 'preview' in state ? state.preview : undefined;
  return (
    <div
      className={cn('bg-card rounded-xl border p-2.5 text-sm', className)}
      aria-live="polite"
    >
      <div className="flex items-start gap-3">
        {preview ? (
          <img
            src={preview}
            alt=""
            className="size-12 shrink-0 rounded-md border object-cover"
          />
        ) : null}
        <div className="min-w-0 flex-1 pt-0.5">
          {state.status === 'reading' ? (
            <p className="text-muted-foreground flex items-center gap-2">
              <LoaderCircle className="text-primary size-4 animate-spin" />
              {copy.reading}
            </p>
          ) : state.status === 'read' ? (
            <p className="text-muted-foreground">{copy.readAs}</p>
          ) : state.status === 'choose' ? (
            <p className="text-muted-foreground">{copy.choose}</p>
          ) : (
            <p className="flex items-start gap-2 text-[#7a4a05] dark:text-[#ffcf85]">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              {state.message}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClear}
          aria-label={copy.remove}
          title={copy.remove}
          className="hover:bg-muted text-muted-foreground inline-flex size-7 shrink-0 items-center justify-center rounded-md"
        >
          <X className="size-4" />
        </button>
      </div>
      {state.status === 'choose' ? (
        <ol className="mt-2.5 grid gap-1.5">
          {state.problems.map((problem, i) => (
            <li key={`${i}-${problem}`}>
              <button
                type="button"
                onClick={() => onChoose(problem)}
                className="hover:border-primary/50 hover:bg-accent flex w-full items-start gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors"
              >
                <span className="text-muted-foreground mt-1 font-mono text-xs">
                  {i + 1}.
                </span>
                <SolverMarkdown
                  source={problem}
                  className="min-w-0 flex-1 text-sm leading-6 [&_p]:my-0"
                />
              </button>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
