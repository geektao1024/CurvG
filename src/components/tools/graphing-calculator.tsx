import { useDeferredValue, useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';

import { buildSolveBoard } from '@/lib/solver/graph';
import { graphableExpr } from '@/lib/tools/graphing';
import { cn } from '@/lib/utils';
import { SolveGraph } from '@/components/solver/solve-graph';

import type { ToolGraphCopy } from './tool-graph';

export type GraphingCalculatorCopy = {
  rowLabel: (n: number) => string;
  add: string;
  remove: (n: number) => string;
  invalid: string;
  examplesLabel: string;
  examples: string[][];
  empty: string;
  graph: ToolGraphCopy;
};

const MAX_ROWS = 4;
/** The board's function colours (paper palette), in the order it draws them. */
const SWATCHES = ['#2f6fd0', '#d9a21b', '#2f8f4e', '#7d54d6'];

/** Up to four functions of x on one pannable, zoomable graph. */
export function GraphingCalculator({
  copy,
  initial = ['x^2 - 2', 'sin(x)'],
}: {
  copy: GraphingCalculatorCopy;
  initial?: string[];
}) {
  const [rows, setRows] = useState(initial);
  const deferred = useDeferredValue(rows);
  const parsed = useMemo(
    () => deferred.map((row) => ({ row, expr: graphableExpr(row) })),
    [deferred]
  );
  // Rows that do not parse are skipped, so colours follow the drawn order.
  const swatchOf = useMemo(() => {
    let drawn = 0;
    return parsed.map((p) => (p.expr ? SWATCHES[drawn++] : undefined));
  }, [parsed]);
  const board = useMemo(() => {
    const functions = parsed
      .filter((p): p is { row: string; expr: string } => Boolean(p.expr))
      .map((p) => ({ expr: p.expr, label: `y = ${p.expr}` }));
    if (!functions.length) return undefined;
    // A fixed 4:3 window like a handheld calculator's, so one steep curve
    // does not flatten the others; pan and zoom from there.
    return buildSolveBoard({
      functions,
      points: [],
      x: [-10, 10],
      y: [-7.5, 7.5],
    });
  }, [parsed]);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <div className="grid gap-2">
        {rows.map((row, index) => {
          const bad =
            row.trim() !== '' &&
            parsed[index]?.row === row &&
            !parsed[index].expr;
          return (
            <div key={index} className="grid gap-1">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="border-muted-foreground/40 size-3 shrink-0 rounded-full border"
                  style={{
                    backgroundColor: swatchOf[index],
                    borderWidth: swatchOf[index] ? 0 : 1,
                  }}
                />
                <label className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="sr-only">{copy.rowLabel(index + 1)}</span>
                  <span className="text-muted-foreground shrink-0 font-mono text-sm">
                    y =
                  </span>
                  <input
                    value={row}
                    onChange={(event) =>
                      setRows(
                        rows.map((r, i) =>
                          i === index ? event.target.value : r
                        )
                      )
                    }
                    spellCheck={false}
                    autoComplete="off"
                    aria-invalid={bad || undefined}
                    className={cn(
                      'bg-background focus-visible:ring-ring/40 h-11 min-w-0 flex-1 rounded-xl border px-3.5 font-mono text-[15px] outline-none focus-visible:ring-2',
                      bad && 'border-[#d97706]'
                    )}
                  />
                </label>
                {rows.length > 1 ? (
                  <button
                    type="button"
                    aria-label={copy.remove(index + 1)}
                    onClick={() => setRows(rows.filter((_, i) => i !== index))}
                    className="hover:bg-muted text-muted-foreground inline-flex size-9 shrink-0 items-center justify-center rounded-full border"
                  >
                    <Minus className="size-4" />
                  </button>
                ) : null}
              </div>
              {bad ? (
                <p className="pl-5 text-xs text-[#7a4a05] dark:text-[#ffcf85]">
                  {copy.invalid}
                </p>
              ) : null}
            </div>
          );
        })}
        {rows.length < MAX_ROWS ? (
          <button
            type="button"
            onClick={() => setRows([...rows, ''])}
            className="hover:bg-muted inline-flex h-8 w-fit items-center gap-1 rounded-full border px-3 text-xs font-medium"
          >
            <Plus className="size-3.5" />
            {copy.add}
          </button>
        ) : null}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground text-xs">
            {copy.examplesLabel}
          </span>
          {copy.examples.map((example) => (
            <button
              key={example.join('|')}
              type="button"
              onClick={() => setRows(example)}
              className="hover:bg-muted rounded-full border px-3 py-1 text-left font-mono text-xs"
            >
              {example.join(', ')}
            </button>
          ))}
        </div>
      </div>
      <div className="bg-card overflow-hidden rounded-2xl border lg:sticky lg:top-6">
        {board ? (
          <SolveGraph
            spec={board}
            ariaLabel={copy.graph.aria}
            resetLabel={copy.graph.reset}
            hint={copy.graph.hint}
            mode="page"
            initialSize={{ width: 640, height: 480 }}
            className="aspect-[4/3] w-full"
          />
        ) : (
          <div className="text-muted-foreground flex aspect-[4/3] items-center justify-center p-6 text-sm">
            {copy.empty}
          </div>
        )}
      </div>
    </div>
  );
}
