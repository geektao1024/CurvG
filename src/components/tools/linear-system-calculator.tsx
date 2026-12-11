import { useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';

import { solveLinearSystem } from '@/lib/tools/linear-system';
import { tex } from '@/lib/tools/rational';
import { SolverMarkdown } from '@/components/solver/solver-markdown';

import { StepList } from './step-list';
import { ToolGraph, type ToolGraphCopy } from './tool-graph';

export type LinearSystemCalculatorCopy = {
  label: (n: number) => string;
  addEquation: string;
  removeEquation: string;
  examplesLabel: string;
  examples: string[][];
  solution: string;
  none: string;
  infinite: string;
  steps: string;
  graph: ToolGraphCopy;
};

/** Systems of 2 or 3 linear equations, solved exactly in the page. */
export function LinearSystemCalculator({
  copy,
  initial = ['2x + 3y = 7', 'x - y = 1'],
}: {
  copy: LinearSystemCalculatorCopy;
  initial?: string[];
}) {
  const [rows, setRows] = useState(initial);
  const result = useMemo(() => solveLinearSystem(rows), [rows]);
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        {rows.map((row, index) => (
          <label key={index} className="flex items-center gap-2">
            <span className="text-muted-foreground w-24 shrink-0 text-xs font-medium">
              {copy.label(index + 1)}
            </span>
            <input
              value={row}
              onChange={(event) =>
                setRows(
                  rows.map((r, i) => (i === index ? event.target.value : r))
                )
              }
              spellCheck={false}
              autoComplete="off"
              className="bg-background focus-visible:ring-ring/40 h-11 min-w-0 flex-1 rounded-xl border px-3.5 font-mono text-[15px] outline-none focus-visible:ring-2"
            />
          </label>
        ))}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {rows.length < 3 ? (
            <button
              type="button"
              onClick={() => setRows([...rows, ''])}
              className="hover:bg-muted inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-medium"
            >
              <Plus className="size-3.5" />
              {copy.addEquation}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setRows(rows.slice(0, 2))}
              className="hover:bg-muted inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-medium"
            >
              <Minus className="size-3.5" />
              {copy.removeEquation}
            </button>
          )}
          <span className="text-muted-foreground ml-2 text-xs">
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
      {result.ok ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="bg-card rounded-2xl border p-5">
            <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              {copy.solution}
            </p>
            {result.solution.kind === 'unique' ? (
              <SolverMarkdown
                source={`$$${result.solution.variables
                  .map((v, i) => `${v} = ${tex(result.solution.values[i])}`)
                  .join(',\\quad ')}$$`}
                className="text-lg [&_p]:my-1"
              />
            ) : (
              <p className="mt-2 text-lg font-medium">
                {result.solution.kind === 'none' ? copy.none : copy.infinite}
              </p>
            )}
            <h3 className="mt-6 mb-3 text-sm font-semibold">{copy.steps}</h3>
            <StepList steps={result.solution.steps} />
          </div>
          {result.solution.graph ? (
            <ToolGraph
              spec={result.solution.graph}
              copy={copy.graph}
              className="lg:sticky lg:top-6"
            />
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-[#7a4a05] dark:text-[#ffcf85]">
          {result.error}
        </p>
      )}
    </div>
  );
}
