import { useMemo } from 'react';

import { parseBoardSpec, type BoardSpecInput } from '@/lib/board/spec';
import { cn } from '@/lib/utils';
import { SolveGraph } from '@/components/solver/solve-graph';

export type ToolGraphCopy = { aria: string; reset: string; hint: string };

/** A calculator's graph: the board spec parsed once, pan and zoom in page mode. */
export function ToolGraph({
  spec,
  copy,
  className,
}: {
  spec: BoardSpecInput;
  copy: ToolGraphCopy;
  className?: string;
}) {
  const board = useMemo(() => {
    try {
      return parseBoardSpec(spec);
    } catch {
      return undefined;
    }
  }, [spec]);
  if (!board) return null;
  return (
    <div
      className={cn('bg-card overflow-hidden rounded-2xl border', className)}
    >
      <SolveGraph
        spec={board}
        ariaLabel={copy.aria}
        resetLabel={copy.reset}
        hint={copy.hint}
        mode="page"
        initialSize={{ width: 640, height: 480 }}
        className="aspect-[4/3] w-full"
      />
    </div>
  );
}
