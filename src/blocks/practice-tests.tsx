import { useState, type ReactNode } from 'react';
import { ArrowRight, ClipboardList } from 'lucide-react';

import { Link, useRouter } from '@/core/i18n/navigation';
import { envConfigs } from '@/config';
import { findExam, PRACTICE_EXAMS } from '@/lib/practice/exams';
import {
  mixedSamplePracticeTest,
  samplePracticeTest,
} from '@/lib/practice/samples';
import { m } from '@/paraglide/messages.js';
import { FaqList } from '@/components/faq-list';
import { PageHero } from '@/components/page-hero';
import {
  PracticeBuilder,
  type PracticeBuilderCopy,
  type PracticeStartOptions,
} from '@/components/practice/practice-builder';
import { PracticePlayer } from '@/components/practice/practice-player';
import {
  PRACTICE_TRADEMARK,
  practiceExamCopy,
  practiceHubCopy,
} from '@/content/practice-tests';

import { SitePage } from './site-page';
import { practicePlayerCopy } from './solve-workspace';

/**
 * /practice-tests and /practice-tests/<exam> (docs/SOLVER_SITE_ARCHITECTURE.md
 * §5.2): settings that open the solver with a new test, a sample test that
 * plays in the page (server-rendered, nothing saved), then what the tests
 * cover and an FAQ. English only.
 */

const BUILDER_COPY: PracticeBuilderCopy = {
  topicLabel: 'What do you want to practice?',
  topicPlaceholder: 'e.g. chain rule, solving log equations, related rates',
  count: 'Questions',
  difficulty: 'Difficulty',
  difficulties: {
    mixed: 'Mixed',
    easy: 'Easy',
    medium: 'Medium',
    hard: 'Hard',
  },
  questions: (n) => String(n),
  start: 'Create practice test',
};

/** A unit button starts this many questions at mixed difficulty. */
const UNIT_TEST_COUNT = 10;

function solveHref(options: PracticeStartOptions & { exam?: string }): string {
  const search = new URLSearchParams();
  if (options.topic) search.set('practice', options.topic);
  if (options.exam) search.set('exam', options.exam);
  if (options.units?.length) search.set('units', options.units.join(','));
  search.set('n', String(options.count));
  search.set('d', options.difficulty);
  return `/solve?${search.toString()}`;
}

function unitPreview(units: { name: string; verifiable?: boolean }[]) {
  const names = units.filter((u) => u.verifiable !== false).map((u) => u.name);
  return names.length > 3
    ? `${names.slice(0, 3).join(' · ')} …`
    : names.join(' · ');
}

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

function SampleTest({
  test,
  onAnother,
  anotherLabel,
}: {
  test: NonNullable<ReturnType<typeof samplePracticeTest>>;
  /** Offered on the sample's results: the way on to a real test. */
  onAnother: () => void;
  anotherLabel: string;
}) {
  return (
    <div className="bg-card mx-auto max-w-3xl overflow-hidden rounded-2xl border">
      <div className="flex items-center gap-2 border-b px-5 py-3 text-sm font-medium">
        <ClipboardList className="text-primary size-4" />
        {test.title}
      </div>
      <PracticePlayer
        test={test}
        copy={practicePlayerCopy()}
        persist={false}
        onAnother={onAnother}
        anotherLabel={anotherLabel}
      />
    </div>
  );
}

function Trademark() {
  return (
    <p className="curvg-stage text-muted-foreground px-6 py-8 text-xs leading-relaxed sm:px-10">
      {PRACTICE_TRADEMARK} Every question on this site is written for practice
      and checked by a program; none are copied from released exams.
    </p>
  );
}

function usePracticeStart(exam?: string) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return {
    busy,
    start(options: PracticeStartOptions) {
      setBusy(true);
      router.push(solveHref({ ...options, exam }));
    },
  };
}

export function PracticeTestsHub() {
  const copy = practiceHubCopy(envConfigs.app_name);
  const sample = mixedSamplePracticeTest();
  const { busy, start } = usePracticeStart();
  return (
    <SitePage>
      <PageHero
        crumbs={[
          { href: '/', label: m['common.nav.home']() },
          { href: '/practice-tests', label: copy.eyebrow },
        ]}
        crumbLabel={m['common.nav.breadcrumb']()}
        eyebrow={copy.eyebrow}
        title={copy.h1}
        lead={copy.lead}
      >
        <div
          id="builder"
          className="bg-card max-w-2xl rounded-2xl border p-5 shadow-sm"
        >
          <PracticeBuilder
            copy={BUILDER_COPY}
            withTopic
            busy={busy}
            onStart={start}
          />
        </div>
      </PageHero>
      <Section title={copy.examsTitle}>
        <ul className="grid gap-4 md:grid-cols-3">
          {PRACTICE_EXAMS.map((exam) => (
            <li key={exam.slug}>
              <Link
                href={`/practice-tests/${exam.slug}`}
                className="bg-card hover:border-primary/40 group flex h-full flex-col rounded-2xl border p-5 transition-colors"
              >
                <span className="text-lg font-semibold">
                  {exam.name} practice test
                </span>
                <span className="text-muted-foreground mt-2 text-sm leading-relaxed">
                  {unitPreview(exam.units)}
                </span>
                <span className="text-primary mt-4 inline-flex items-center gap-1 text-sm font-medium">
                  {exam.units.length} units
                  <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>
      <Section title={copy.sampleTitle} lead={copy.sampleLead} id="sample">
        <SampleTest
          test={sample}
          anotherLabel="Create your own test"
          onAnother={() => {
            const builder = document.getElementById('builder');
            builder?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            builder
              ?.querySelector<HTMLElement>('input, textarea')
              ?.focus({ preventScroll: true });
          }}
        />
      </Section>
      <section className="curvg-stage curvg-frame border-b px-6 py-16 sm:px-10">
        <FaqList
          eyebrow="FAQ"
          title="Practice test questions"
          description="How the tests are made, checked and scored."
          items={copy.faq}
        />
      </section>
      <Trademark />
    </SitePage>
  );
}

export function PracticeExamTests({ slug }: { slug: string }) {
  const copy = practiceExamCopy(slug, envConfigs.app_name);
  const exam = findExam(slug);
  const sample = samplePracticeTest(slug);
  const { busy, start } = usePracticeStart(slug);
  if (!copy || !exam) return null;
  const units = exam.units.filter((u) => u.verifiable !== false);
  return (
    <SitePage>
      <PageHero
        crumbs={[
          { href: '/', label: m['common.nav.home']() },
          { href: '/practice-tests', label: 'Practice tests' },
          { href: `/practice-tests/${slug}`, label: exam.name },
        ]}
        crumbLabel={m['common.nav.breadcrumb']()}
        eyebrow="Practice tests"
        title={copy.h1}
        lead={copy.lead}
      />
      <section className="curvg-stage curvg-frame grid gap-8 border-b px-6 py-10 sm:px-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
        <div>
          <h2 className="text-lg font-semibold">{copy.unitsTitle}</h2>
          <ul className="mt-4 grid gap-2">
            {units.map((unit, index) => (
              <li key={unit.slug}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    start({
                      units: [unit.slug],
                      count: UNIT_TEST_COUNT,
                      difficulty: 'mixed',
                    })
                  }
                  className="bg-card hover:border-primary/40 group flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors disabled:opacity-60"
                >
                  <span className="bg-muted text-muted-foreground inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-medium tabular-nums">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-medium">
                    {unit.name}
                  </span>
                  <ArrowRight className="text-muted-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                </button>
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground mt-3 text-xs">
            {UNIT_TEST_COUNT} questions per unit test, mixed difficulty.
          </p>
        </div>
        <div className="bg-card self-start rounded-2xl border p-5 shadow-sm">
          <h2 className="text-lg font-semibold">{copy.mixedTitle}</h2>
          <p className="text-muted-foreground mt-1.5 mb-5 text-sm leading-relaxed">
            {copy.mixedLead}
          </p>
          <PracticeBuilder copy={BUILDER_COPY} busy={busy} onStart={start} />
        </div>
      </section>
      {sample ? (
        <Section title={copy.sampleTitle} lead={copy.sampleLead} id="sample">
          <SampleTest
            test={sample}
            anotherLabel={`New ${exam.name} test`}
            onAnother={() =>
              start({ count: UNIT_TEST_COUNT, difficulty: 'mixed' })
            }
          />
        </Section>
      ) : null}
      <Section title={copy.coverTitle} lead={copy.coverLead}>
        <ol className="grid gap-x-10 gap-y-6 md:grid-cols-2">
          {units.map((unit, index) => (
            <li key={unit.slug}>
              <h3 className="font-semibold">
                Unit {index + 1}: {unit.name}
              </h3>
              <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">
                {unit.scope.charAt(0).toUpperCase() + unit.scope.slice(1)}.
              </p>
            </li>
          ))}
        </ol>
        {copy.notCovered ? (
          <p className="text-muted-foreground mt-8 max-w-2xl text-sm leading-relaxed">
            {copy.notCovered}
          </p>
        ) : null}
        <h3 className="mt-12 font-semibold">{copy.howTitle}</h3>
        <ol className="text-muted-foreground mt-3 grid max-w-2xl list-decimal gap-2 pl-5 text-sm leading-relaxed">
          {copy.how.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </Section>
      <section className="curvg-stage curvg-frame border-b px-6 py-16 sm:px-10">
        <FaqList
          eyebrow="FAQ"
          title={`${exam.name} practice test questions`}
          description="How the tests are made, checked and scored."
          items={copy.faq}
        />
      </section>
      <Trademark />
    </SitePage>
  );
}
