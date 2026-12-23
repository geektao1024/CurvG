import { useMemo } from 'react';

import { buildSolveBoard } from '@/lib/solver/graph';
import type { CalculatorExample } from '@/lib/tools/examples';
import { SolveGraph } from '@/components/solver/solve-graph';
import { SolverMarkdown } from '@/components/solver/solver-markdown';

import type { ToolGraphCopy } from './tool-graph';

export type SolvedExampleCopy = {
  label: string;
  checked: string;
  graph: ToolGraphCopy;
};

/** A stored solver answer: the problem, the worked solution and its graph. */
export function SolvedExample({
  example,
  copy,
}: {
  example: CalculatorExample;
  copy: SolvedExampleCopy;
}) {
  const board = useMemo(() => buildSolveBoard(example.graph), [example.graph]);
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="bg-card min-w-0 rounded-2xl border p-5">
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          {copy.label}
        </p>
        <p className="mt-1 text-lg font-semibold">{example.question}</p>
        {example.readAs ? (
          <SolverMarkdown
            source={`$$${example.readAs}$$`}
            className="mt-1 overflow-x-auto overflow-y-hidden [&_p]:my-1"
          />
        ) : null}
        <SolverMarkdown
          source={example.display}
          className="mt-4 overflow-x-auto overflow-y-hidden text-[15px] leading-relaxed"
        />
        {example.check.status === 'verified' ? (
          <p className="mt-4 rounded-lg bg-[#e8f3ea] px-3 py-2 text-xs text-[#1f5c2e] dark:bg-[#16301d] dark:text-[#9fd9ad]">
            {copy.checked}
            {example.check.note ? ` ${example.check.note}` : ''}
          </p>
        ) : null}
      </div>
      {board ? (
        <div className="bg-card overflow-hidden rounded-2xl border lg:sticky lg:top-6">
          <SolveGraph
            spec={board}
            ariaLabel={copy.graph.aria}
            resetLabel={copy.graph.reset}
            hint={copy.graph.hint}
            mode="page"
            initialSize={{ width: 640, height: 480 }}
            className="aspect-[4/3] w-full"
          />
        </div>
      ) : null}
    </div>
  );
}
