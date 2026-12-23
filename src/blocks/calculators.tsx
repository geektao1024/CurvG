import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';

import { Link } from '@/core/i18n/navigation';
import { calculatorExample } from '@/lib/tools/examples';
import { m } from '@/paraglide/messages.js';
import { FaqList } from '@/components/faq-list';
import { PageHero } from '@/components/page-hero';
import { PracticeLinkCard } from '@/components/practice-link-card';
import { GraphingCalculator } from '@/components/tools/graphing-calculator';
import { LinearSystemCalculator } from '@/components/tools/linear-system-calculator';
import { QuadraticCalculator } from '@/components/tools/quadratic-calculator';
import { SolvedExample } from '@/components/tools/solved-example';
import { SolverCalculator } from '@/components/tools/solver-calculator';
import { StepList } from '@/components/tools/step-list';
import type { ToolGraphCopy } from '@/components/tools/tool-graph';
import {
  CALCULATORS,
  calculatorsHubCopy,
  findCalculator,
  SOLVER_LIMIT_NOTE,
  type Calculator,
} from '@/content/calculators';
import { calculatorPractice } from '@/content/practice-links';

import { SitePage } from './site-page';

/**
 * /calculators and /calculators/<slug> (docs/SOLVER_SITE_ARCHITECTURE.md
 * §5.3), English only. The tool comes first, then how to do it by hand, the
 * usual mistakes, the FAQ and the other calculators.
 */

const GRAPH: ToolGraphCopy = {
  aria: 'Graph',
  reset: 'Reset view',
  hint: 'Drag to pan · pinch or Ctrl-scroll to zoom',
};

const UNIT_CIRCLE = {
  href: '/unit-circle',
  name: 'Unit Circle',
  short:
    'Interactive unit circle with exact sin, cos and tan for every special angle, printable.',
};

function Section({
  title,
  lead,
  children,
  id,
}: {
  title: string;
  lead?: string;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section
      id={id}
      className="curvg-stage curvg-frame border-b px-6 py-12 sm:px-10 sm:py-16"
    >
      <h2 className="curvg-heading text-2xl sm:text-3xl">{title}</h2>
      {lead ? (
        <p className="text-muted-foreground mt-3 max-w-2xl leading-relaxed">
          {lead}
        </p>
      ) : null}
      <div className="mt-8">{children}</div>
    </section>
  );
}

function CalculatorCard({
  href,
  name,
  short,
}: {
  href: string;
  name: string;
  short: string;
}) {
  return (
    <Link
      href={href}
      className="bg-card hover:border-primary/40 group flex h-full flex-col rounded-2xl border p-5 transition-colors"
    >
      <span className="text-[17px] font-semibold">{name}</span>
      <span className="text-muted-foreground mt-2 flex-1 text-sm leading-relaxed">
        {short}
      </span>
      <span className="text-primary mt-4 inline-flex items-center gap-1 text-sm font-medium">
        Open
        <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

function CalculatorTool({ calculator }: { calculator: Calculator }) {
  switch (calculator.kind) {
    case 'quadratic':
      return (
        <QuadraticCalculator
          copy={{
            label: 'Quadratic equation',
            placeholder: 'e.g. 2x^2 - 3x - 5 = 0',
            examples: [
              'x^2 - 5x + 6 = 0',
              'x^2 + 2x + 5 = 0',
              '3x^2 = 2x + 4',
              '0.5x^2 + 1/3x - 2 = 0',
            ],
            roots: 'Roots',
            noReal: 'No real roots: the parabola does not cross the x-axis.',
            steps: 'Steps',
            graph: GRAPH,
          }}
        />
      );
    case 'linear-system':
      return (
        <LinearSystemCalculator
          copy={{
            label: (n) => `Equation ${n}`,
            addEquation: 'Add a third equation',
            removeEquation: 'Back to two equations',
            examplesLabel: 'Try',
            examples: [
              ['3x - 2y = 4', 'x + 4y = 13'],
              ['x + y + z = 6', '2x - y + z = 3', 'x + 2y - z = 2'],
              ['x + 2y = 3', '2x + 4y = 5'],
            ],
            solution: 'Solution',
            none: 'No solution',
            infinite: 'Infinitely many solutions',
            steps: 'Steps',
            graph: GRAPH,
          }}
        />
      );
    case 'graphing':
      return (
        <GraphingCalculator
          copy={{
            rowLabel: (n) => `Function ${n}`,
            add: 'Add a function',
            remove: (n) => `Remove function ${n}`,
            invalid:
              'Not a function of x the graph can read. Check the brackets and use * for products.',
            examplesLabel: 'Try',
            examples: [
              ['sin(x)', 'cos(x)', 'tan(x)'],
              ['e^x', 'ln(x)', 'x'],
              ['abs(x - 2) - 3', 'sqrt(x + 4)'],
            ],
            empty: 'Type a function of x to see its graph.',
            graph: GRAPH,
          }}
        />
      );
    case 'solver':
      return calculator.solver ? (
        <SolverCalculator
          copy={{
            prefix: calculator.solver.prefix,
            placeholder: calculator.solver.placeholder,
            submit: 'Solve',
            moreLabel: 'More problems to try',
            more: calculator.solver.more,
            note: SOLVER_LIMIT_NOTE,
          }}
        />
      ) : null;
  }
}

export function CalculatorPage({ slug }: { slug: string }) {
  const calculator = findCalculator(slug);
  if (!calculator) return null;
  const example = calculatorExample(slug);
  const practice = calculatorPractice(slug);
  const others = CALCULATORS.filter((c) => c.slug !== slug);
  const isSolver = calculator.kind === 'solver';
  return (
    <SitePage>
      <PageHero
        crumbs={[
          { href: '/', label: m['common.nav.home']() },
          { href: '/calculators', label: 'Calculators' },
          { href: `/calculators/${slug}`, label: calculator.name },
        ]}
        crumbLabel={m['common.nav.breadcrumb']()}
        eyebrow="Calculators"
        title={calculator.name}
        lead={calculator.lead}
      >
        {isSolver ? (
          <div className="max-w-3xl">
            <CalculatorTool calculator={calculator} />
          </div>
        ) : null}
      </PageHero>
      {isSolver ? (
        example ? (
          <Section
            title="Solved example"
            lead="Solved by the AI solver and checked by a program. Drag the graph to explore it."
            id="example"
          >
            <SolvedExample
              example={example}
              copy={{
                label: 'Problem',
                checked: 'Checked by a program:',
                graph: GRAPH,
              }}
            />
          </Section>
        ) : null
      ) : (
        <section className="curvg-stage curvg-frame border-b px-6 py-10 sm:px-10">
          <CalculatorTool calculator={calculator} />
        </section>
      )}
      <Section title={calculator.howTitle}>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="max-w-2xl">
            <StepList steps={calculator.how} />
          </div>
          <div className="grid gap-4 self-start">
            <div className="bg-card rounded-2xl border p-5">
              <h3 className="font-semibold">Common mistakes</h3>
              <ul className="text-muted-foreground mt-3 grid list-disc gap-2 pl-5 text-sm leading-relaxed">
                {calculator.mistakes.map((mistake) => (
                  <li key={mistake}>{mistake}</li>
                ))}
              </ul>
            </div>
            {practice ? <PracticeLinkCard link={practice} /> : null}
          </div>
        </div>
      </Section>
      <section className="curvg-stage curvg-frame border-b px-6 py-16 sm:px-10">
        <FaqList
          eyebrow="FAQ"
          title={`${calculator.name} questions`}
          description="What it does, how it checks answers, and how to type a problem."
          items={calculator.faq}
        />
      </section>
      <Section title="More calculators">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {others.map((c) => (
            <li key={c.slug}>
              <CalculatorCard
                href={`/calculators/${c.slug}`}
                name={c.name}
                short={c.short}
              />
            </li>
          ))}
          <li>
            <CalculatorCard {...UNIT_CIRCLE} />
          </li>
        </ul>
      </Section>
    </SitePage>
  );
}

export function CalculatorsHub() {
  const copy = calculatorsHubCopy();
  const groups: { title: string; lead: string; items: Calculator[] }[] = [
    {
      title: 'Algebra and graphing',
      lead: 'Computed in your browser: exact, free, no limit.',
      items: CALCULATORS.filter((c) => c.kind !== 'solver'),
    },
    {
      title: 'Calculus',
      lead: 'Solved by the AI solver, every answer checked by a program.',
      items: CALCULATORS.filter((c) => c.kind === 'solver'),
    },
  ];
  return (
    <SitePage>
      <PageHero
        crumbs={[
          { href: '/', label: m['common.nav.home']() },
          { href: '/calculators', label: copy.eyebrow },
        ]}
        crumbLabel={m['common.nav.breadcrumb']()}
        eyebrow={copy.eyebrow}
        title={copy.h1}
        lead={copy.lead}
      />
      {groups.map((group) => (
        <Section key={group.title} title={group.title} lead={group.lead}>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {group.items.map((c) => (
              <li key={c.slug}>
                <CalculatorCard
                  href={`/calculators/${c.slug}`}
                  name={c.name}
                  short={c.short}
                />
              </li>
            ))}
            {group.title === 'Algebra and graphing' ? (
              <li>
                <CalculatorCard {...UNIT_CIRCLE} />
              </li>
            ) : null}
          </ul>
        </Section>
      ))}
      <section className="curvg-stage curvg-frame border-b px-6 py-16 sm:px-10">
        <FaqList
          eyebrow="FAQ"
          title="Calculator questions"
          description="What is free, how steps are shown and how answers are checked."
          items={copy.faq}
        />
      </section>
    </SitePage>
  );
}
