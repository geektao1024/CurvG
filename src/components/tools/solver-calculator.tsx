import { useState } from 'react';
import { ArrowRight, Sigma } from 'lucide-react';

import { useRouter } from '@/core/i18n/navigation';

export type SolverCalculatorCopy = {
  prefix: string;
  placeholder: string;
  submit: string;
  moreLabel: string;
  more: string[];
  note: string;
};

function solveHref(problem: string) {
  return `/solve?q=${encodeURIComponent(problem.trim())}`;
}

/**
 * The input box of an AI-backed calculator. It does not solve in the page:
 * the problem opens in the solver (and counts toward its daily limit).
 * Buttons, not links: /solve?q= runs a solve, so crawlers must not follow it.
 */
export function SolverCalculator({ copy }: { copy: SolverCalculatorCopy }) {
  const router = useRouter();
  const [input, setInput] = useState('');
  const go = (problem: string) => {
    if (!problem.trim()) return;
    router.push(solveHref(problem));
  };
  return (
    <div className="grid gap-3">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          go(`${copy.prefix}${input || copy.placeholder}`);
        }}
        className="bg-card focus-within:ring-ring/30 flex flex-col gap-2 rounded-2xl border p-2 shadow-[0_1px_2px_rgba(29,35,33,0.04),0_14px_32px_-24px_rgba(29,35,33,0.35)] focus-within:ring-2 sm:flex-row sm:items-center"
      >
        <label className="flex min-w-0 flex-1 items-center gap-2 px-2">
          <span className="text-muted-foreground shrink-0 text-sm whitespace-nowrap">
            {copy.prefix.trim()}
          </span>
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={copy.placeholder}
            spellCheck={false}
            autoComplete="off"
            className="h-11 min-w-0 flex-1 bg-transparent font-mono text-base outline-none"
          />
        </label>
        <button
          type="submit"
          className="bg-foreground text-background inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-5 text-sm font-medium hover:opacity-90"
        >
          <Sigma className="size-4" />
          {copy.submit}
        </button>
      </form>
      <p className="text-muted-foreground text-xs">{copy.note}</p>
      <div className="mt-2">
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          {copy.moreLabel}
        </p>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {copy.more.map((problem) => (
            <li key={problem}>
              <button
                type="button"
                onClick={() => go(problem)}
                className="bg-card hover:border-primary/40 group flex w-full items-center gap-3 rounded-xl border px-4 py-2.5 text-left text-sm transition-colors"
              >
                <span className="min-w-0 flex-1">{problem}</span>
                <ArrowRight className="text-muted-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
