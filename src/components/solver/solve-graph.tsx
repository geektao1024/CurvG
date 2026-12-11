import { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';

import { compileBoard, evaluateBoard, type Vec } from '@/lib/board/evaluate';
import type { BoardSpec } from '@/lib/board/spec';
import { cn } from '@/lib/utils';
import {
  applyViewTransform,
  BoardCanvas,
  fitViewport,
  IDENTITY_VIEW,
  type BoardSize,
  type ViewTransform,
} from '@/components/lab-board';

/**
 * The graph beside an answer: the lab canvas, pannable and zoomable, with a
 * reset. Rendered from the board spec the server built (lib/solver/graph).
 */
export function SolveGraph({
  spec,
  ariaLabel,
  resetLabel,
  hint,
  className,
  values,
  mode,
  initialSize,
}: {
  spec: BoardSpec;
  ariaLabel: string;
  resetLabel: string;
  hint?: string;
  className?: string;
  /** Param values, for a graph that animates its own params. */
  values?: Record<string, number>;
  /**
   * `static`: a picture, no pan or zoom (the page scrolls over it).
   * `page`: pans by dragging, zooms only with Ctrl/⌘ or a pinch, and lets
   * vertical swipes scroll the page. Default: the /solve workspace graph.
   */
  mode?: 'static' | 'page';
  /**
   * The box size to draw at before it is measured (the server render and
   * the first paint). Without it the graph takes its natural 640×420 shape
   * and can spill out of a wider, shorter box until scripts load.
   */
  initialSize?: BoardSize;
}) {
  const board = useMemo(() => {
    try {
      return compileBoard(spec);
    } catch {
      return undefined;
    }
  }, [spec]);
  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<BoardSize | null>(null);
  const [transform, setTransform] = useState<ViewTransform>(IDENTITY_VIEW);

  useEffect(() => setTransform(IDENTITY_VIEW), [spec]);
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setSize({ width, height });
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const measured = size ?? initialSize ?? { width: 640, height: 420 };
  const viewport = useMemo(
    () => applyViewTransform(fitViewport(spec.view, measured), transform),
    [spec.view, measured, transform]
  );
  const frame = useMemo(
    () => (board ? evaluateBoard(board, values ?? {}, viewport) : undefined),
    [board, values, viewport]
  );
  const sx = measured.width / (viewport.x[1] - viewport.x[0]);
  const sy = measured.height / (viewport.y[1] - viewport.y[0]);
  const interaction = useMemo(
    () => ({
      onPan: (dx: number, dy: number) =>
        setTransform((v) => ({ ...v, dx: v.dx - dx / sx, dy: v.dy + dy / sy })),
      onZoom: (factor: number, at: Vec) =>
        setTransform((v) => {
          const zoom = Math.min(8, Math.max(0.25, v.zoom * factor));
          const scale = v.zoom / zoom;
          const fx = at[0] / measured.width - 0.5;
          const fy = 0.5 - at[1] / measured.height;
          return {
            zoom,
            dx: v.dx + fx * (viewport.x[1] - viewport.x[0]) * (1 - scale),
            dy: v.dy + fy * (viewport.y[1] - viewport.y[0]) * (1 - scale),
          };
        }),
    }),
    [measured, sx, sy, viewport]
  );
  const boardInteraction = useMemo(
    () =>
      mode === 'static'
        ? undefined
        : mode === 'page'
          ? { ...interaction, zoomNeedsModifier: true }
          : interaction,
    [mode, interaction]
  );

  if (!board || !frame) return null;
  const moved = transform !== IDENTITY_VIEW;

  return (
    <div className={cn('relative overflow-hidden', className)}>
      <div
        ref={boxRef}
        className={cn(
          'h-full w-full',
          mode === undefined && 'touch-none',
          mode === 'page' && 'touch-pan-y'
        )}
      >
        <BoardCanvas
          spec={spec}
          frame={frame}
          ariaLabel={ariaLabel}
          size={size ?? initialSize}
          viewport={viewport}
          interaction={boardInteraction}
          adaptive
        />
      </div>
      {hint && !moved ? (
        <p className="text-muted-foreground bg-card/85 pointer-events-none absolute bottom-2 left-2 rounded-full border px-2.5 py-0.5 text-[11px]">
          {hint}
        </p>
      ) : null}
      {moved ? (
        <button
          type="button"
          onClick={() => setTransform(IDENTITY_VIEW)}
          className="bg-card hover:bg-muted absolute top-2 right-2 inline-flex size-8 items-center justify-center rounded-full border"
          aria-label={resetLabel}
          title={resetLabel}
        >
          <RotateCcw className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}
