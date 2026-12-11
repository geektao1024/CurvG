import { useMemo } from 'react';
import katex from 'katex';
import MarkdownIt from 'markdown-it';

import 'katex/dist/katex.min.css';

import { cn } from '@/lib/utils';

/**
 * Markdown with TeX for solver answers (docs/SOLVER_PLAN.md §3). Math is
 * cut out before markdown-it sees the text (so `_` and `*` inside TeX stay
 * TeX), rendered by KaTeX, and put back. Raw HTML is off: answers are model
 * output. Works on half-streamed text: an unclosed `$$` stays plain text
 * until its closing delimiter arrives.
 */

const md = new MarkdownIt({ html: false, linkify: false, breaks: false });

// Steps read as a worksheet: "### Step 1: …" gets its own style hook.
md.renderer.rules.heading_open = (tokens, idx) => {
  const token = tokens[idx];
  const text = tokens[idx + 1]?.content ?? '';
  const kind = /^final answer/i.test(text)
    ? 'final'
    : /^step\s*\d+/i.test(text)
      ? 'step'
      : 'plain';
  return `<${token.tag} data-kind="${kind}">`;
};

const MATH =
  /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$\n]+?)\$/g;

/** `\$` is a literal dollar (money in a word problem), not a delimiter. */
const DOLLAR = 'SOLVERDOLLARX';

function tex(source: string, display: boolean): string {
  return katex.renderToString(source.split(DOLLAR).join('\\$').trim(), {
    displayMode: display,
    throwOnError: false,
    strict: 'ignore',
    trust: false,
    output: 'htmlAndMathml',
  });
}

export function renderSolverMarkdown(source: string): string {
  const pieces: string[] = [];
  const protectedText = source
    .replace(/\\\$/g, DOLLAR)
    .replace(MATH, (_all, displayA, displayB, inlineA, inlineB) => {
      const display = displayA ?? displayB;
      const html =
        display !== undefined
          ? `<div class="solver-math-display">${tex(display, true)}</div>`
          : tex(inlineA ?? inlineB, false);
      pieces.push(html);
      // Display math sits on its own line so markdown keeps it a block.
      return display !== undefined
        ? `\n\nSOLVERMATH${pieces.length - 1}X\n\n`
        : `SOLVERMATH${pieces.length - 1}X`;
    });
  return md
    .render(protectedText)
    .replace(/<p>SOLVERMATH(\d+)X<\/p>/g, (_m, i) => pieces[Number(i)])
    .replace(/SOLVERMATH(\d+)X/g, (_m, i) => pieces[Number(i)])
    .split(DOLLAR)
    .join('$');
}

export const solverMarkdownStyles = cn(
  'text-[15px] leading-7 text-foreground/90',
  '[&_p]:my-2',
  '[&_h3]:mt-6 [&_h3]:mb-1 [&_h3]:text-[15px] [&_h3]:font-semibold [&_h3]:text-foreground',
  '[&_h3[data-kind=step]]:border-t [&_h3[data-kind=step]]:border-border [&_h3[data-kind=step]]:pt-5',
  '[&_h3[data-kind=final]]:border-t [&_h3[data-kind=final]]:border-border [&_h3[data-kind=final]]:pt-5',
  // No rule above the first heading: it would sit on an empty line.
  '[&>h3[data-kind]:first-child]:mt-0 [&>h3[data-kind]:first-child]:border-t-0 [&>h3[data-kind]:first-child]:pt-0',
  '[&_h2]:mt-6 [&_h2]:mb-1 [&_h2]:text-base [&_h2]:font-semibold',
  '[&_ul]:my-2 [&_ul]:ml-5 [&_ul]:list-disc [&_ul]:space-y-1',
  '[&_ol]:my-2 [&_ol]:ml-5 [&_ol]:list-decimal [&_ol]:space-y-1',
  '[&_strong]:font-semibold [&_strong]:text-foreground',
  '[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono [&_code]:text-sm',
  '[&_.solver-math-display]:my-3 [&_.solver-math-display]:overflow-x-auto [&_.solver-math-display]:overflow-y-hidden [&_.solver-math-display]:py-1',
  '[&_.katex]:text-[1.05em]'
);

export function SolverMarkdown({
  source,
  className,
}: {
  source: string;
  className?: string;
}) {
  const html = useMemo(() => renderSolverMarkdown(source), [source]);
  return (
    <div
      className={cn(solverMarkdownStyles, className)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
