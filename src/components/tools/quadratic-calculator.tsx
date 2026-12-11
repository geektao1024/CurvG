import { useMemo, useState } from 'react';

import { solveQuadratic } from '@/lib/tools/quadratic';
import { SolverMarkdown } from '@/components/solver/solver-markdown';

import { StepList } from './step-list';
import { ToolGraph, type ToolGraphCopy } from './tool-graph';

export type QuadraticCalculatorCopy = {
  label: string;
  placeholder: string;
  examples: string[];
  roots: string;
  noReal: string;
  steps: string;
  graph: ToolGraphCopy;
};

/**
 * Quadratic solver: everything is computed in the page as the reader
 * types, so it is free and renders its default example on the server.
 */
export function QuadraticCalculator({
  copy,
  initial = '2x^2 - 3x - 5 = 0',
}: {
  copy: QuadraticCalculatorCopy;
  initial?: string;
}) {
  const [input, setInput] = useState(initial);
  const result = useMemo(() => solveQuadratic(input), [input]);
  return (
    <div className="grid gap-6">
      <div>
        <label className="grid gap-1.5">
          <span className="text-sm font-medium">{copy.label}</span>
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={copy.placeholder}
            spellCheck={false}
            autoComplete="off"
            className="bg-background focus-visible:ring-ring/40 h-12 rounded-xl border px-4 font-mono text-base outline-none focus-visible:ring-2"
          />
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          {copy.examples.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => setInput(example)}
              className="hover:bg-muted rounded-full border px-3 py-1 text-left font-mono text-xs"
            >
              {example}
            </button>
          ))}
        </div>
      </div>
      {result.ok ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="bg-card rounded-2xl border p-5">
            <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              {copy.roots}
            </p>
            <SolverMarkdown
              source={`$$${result.solution.roots
                .map((r, i) =>
                  result.solution.roots.length > 1
                    ? `${result.solution.variable}_${i + 1} = ${r}`
                    : `${result.solution.variable} = ${r}`
                )
                .join(',\\quad ')}$$`}
              className="text-lg [&_p]:my-1"
            />
            {result.solution.kind === 'complex' ? (
              <p className="text-muted-foreground text-xs">{copy.noReal}</p>
            ) : null}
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
