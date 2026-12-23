import { ArrowRight, Printer } from 'lucide-react';

import { Link, useRouter } from '@/core/i18n/navigation';
import { envConfigs } from '@/config';
import { SPECIAL_ANGLES } from '@/lib/tools/unit-circle';
import { m } from '@/paraglide/messages.js';
import { FaqList } from '@/components/faq-list';
import { PageHero } from '@/components/page-hero';
import { PracticeLinkCard } from '@/components/practice-link-card';
import { SolverMarkdown } from '@/components/solver/solver-markdown';
import { UnitCircleChart } from '@/components/tools/unit-circle-chart';
import { unitCirclePractice } from '@/content/practice-links';
import { UNIT_CIRCLE_LAB, unitCircleCopy } from '@/content/unit-circle';

import { SitePage } from './site-page';

/**
 * Printing keeps only the chart and the table (`#unit-circle-print`), on
 * one page, whatever frame the page sits in.
 */
const PRINT_CSS = `@media print {
  body * { visibility: hidden !important; }
  #unit-circle-print, #unit-circle-print * { visibility: visible !important; }
  #unit-circle-print { position: absolute; inset: 0; padding: 0; }
  #unit-circle-print [data-print-hide] { display: none !important; }
  @page { margin: 12mm; }
}`;

function tex(source: string) {
  return <SolverMarkdown source={`$${source}$`} className="[&_p]:my-0" />;
}

export function UnitCirclePage() {
  const copy = unitCircleCopy(envConfigs.app_name);
  const practice = unitCirclePractice();
  const router = useRouter();
  return (
    <SitePage>
      <style>{PRINT_CSS}</style>
      <PageHero
        crumbs={[
          { href: '/', label: m['common.nav.home']() },
          { href: '/unit-circle', label: copy.eyebrow },
        ]}
        crumbLabel={m['common.nav.breadcrumb']()}
        eyebrow={copy.eyebrow}
        title={copy.h1}
        lead={copy.lead}
      />
      <div id="unit-circle-print">
        <section className="curvg-stage curvg-frame border-b px-6 py-10 sm:px-10">
          <div className="mb-4 flex justify-end" data-print-hide>
            <button
              type="button"
              onClick={() => window.print()}
              className="hover:bg-muted inline-flex h-9 items-center gap-2 rounded-full border px-4 text-sm font-medium"
            >
              <Printer className="size-4" />
              {copy.print}
            </button>
          </div>
          <UnitCircleChart copy={copy.chart} />
        </section>
        <section className="curvg-stage curvg-frame border-b px-6 py-12 sm:px-10">
          <h2 className="curvg-heading text-2xl sm:text-3xl">
            {copy.tableTitle}
          </h2>
          <p
            className="text-muted-foreground mt-3 max-w-2xl leading-relaxed"
            data-print-hide
          >
            {copy.tableLead}
          </p>
          <div className="mt-6 overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[36rem] text-sm">
              <thead className="bg-muted/60 text-muted-foreground text-left text-xs">
                <tr>
                  {copy.columns.map((column) => (
                    <th
                      key={column}
                      scope="col"
                      className="px-4 py-2.5 font-medium"
                    >
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SPECIAL_ANGLES.map((a) => (
                  <tr key={a.deg} className="border-t">
                    <th
                      scope="row"
                      className="px-4 py-2 text-left font-medium tabular-nums"
                    >
                      {a.deg}°
                    </th>
                    <td className="px-4 py-2">{tex(a.rad)}</td>
                    <td className="px-4 py-2">{tex(a.cos)}</td>
                    <td className="px-4 py-2">{tex(a.sin)}</td>
                    <td className="px-4 py-2">
                      {a.tan === undefined ? (
                        <span className="text-muted-foreground">
                          {copy.chart.undefinedValue}
                        </span>
                      ) : (
                        tex(a.tan)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <section className="curvg-stage curvg-frame border-b px-6 py-12 sm:px-10">
        <h2 className="curvg-heading text-2xl sm:text-3xl">
          {copy.rememberTitle}
        </h2>
        <div className="mt-8 grid gap-x-10 gap-y-6 md:grid-cols-2">
          {copy.remember.map((item) => (
            <div key={item.title}>
              <h3 className="font-semibold">{item.title}</h3>
              <SolverMarkdown
                source={item.body}
                className="text-muted-foreground mt-1.5 text-sm leading-relaxed [&_p]:my-0"
              />
            </div>
          ))}
        </div>
      </section>
      <section className="curvg-stage curvg-frame grid gap-10 border-b px-6 py-12 sm:px-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div>
          <h2 className="curvg-heading text-2xl sm:text-3xl">
            {copy.examplesTitle}
          </h2>
          <p className="text-muted-foreground mt-3 leading-relaxed">
            {copy.examplesLead}
          </p>
          <ul className="mt-6 grid gap-2">
            {copy.examples.map((example) => (
              <li key={example}>
                {/* A button, not a link: /solve?q= runs a solve, so crawlers must not follow it. */}
                <button
                  type="button"
                  onClick={() =>
                    router.push(`/solve?q=${encodeURIComponent(example)}`)
                  }
                  className="bg-card hover:border-primary/40 group flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors"
                >
                  <span className="min-w-0 flex-1">{example}</span>
                  <ArrowRight className="text-muted-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="grid gap-4 self-start">
          <div className="bg-card rounded-2xl border p-5">
            <h2 className="text-lg font-semibold">{copy.labTitle}</h2>
            <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
              {copy.labLead}
            </p>
            <Link
              href={UNIT_CIRCLE_LAB}
              className="text-primary mt-4 inline-flex items-center gap-1 text-sm font-medium"
            >
              {copy.labCta}
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {practice ? <PracticeLinkCard link={practice} /> : null}
        </div>
      </section>
      <section className="curvg-stage curvg-frame px-6 py-16 sm:px-10">
        <FaqList
          eyebrow="FAQ"
          title="Unit circle questions"
          description="Definitions, conversions and how to use the chart."
          items={copy.faq}
        />
      </section>
    </SitePage>
  );
}
