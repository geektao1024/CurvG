import { SolverMarkdown } from '@/components/solver/solver-markdown';

/** Numbered steps, each a title and a Markdown + TeX body. */
export function StepList({
  steps,
}: {
  steps: { title: string; body: string }[];
}) {
  return (
    <ol className="grid gap-4">
      {steps.map((step, index) => (
        <li key={`${index}-${step.title}`} className="flex gap-3">
          <span className="bg-muted text-muted-foreground mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium tabular-nums">
            {index + 1}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{step.title}</p>
            <SolverMarkdown
              source={step.body}
              className="mt-1 overflow-x-auto overflow-y-hidden text-[15px] leading-relaxed [&_p]:my-0"
            />
          </div>
        </li>
      ))}
    </ol>
  );
}
