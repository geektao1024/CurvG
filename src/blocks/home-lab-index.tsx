import { ArrowRight, FlaskConical } from 'lucide-react';

import { Link } from '@/core/i18n/navigation';
import { m } from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { LabSuiteTile } from '@/components/lab-card';
import { SectionHeading } from '@/components/section-heading';
import { publicLabs, publicSubjects, suitesForSubject } from '@/content/labs';

/**
 * Homepage labs, after the solver: "solved it, now see why". One compact
 * grid of every suite (math first, then physics), each with its first four
 * chapters, and a last tile into the full index at /labs. On phones the grid
 * becomes a swipe rail (`.curvg-rail`).
 */
export function HomeLabIndex() {
  const lang = getLocale() === 'zh' ? 'zh' : 'en';
  const suites = publicSubjects().flatMap((subject) =>
    suitesForSubject(subject.id).map((suite) => ({ subject, suite }))
  );
  const total = publicLabs().length;

  return (
    <section id="labs" aria-labelledby="labs-title">
      <div className="curvg-stage curvg-frame curvg-section-spacing relative border-b">
        <SectionHeading
          id="labs-title"
          eyebrow={m['home.labs.eyebrow']()}
          title={m['home.labs.title']()}
          description={m['home.labs.description']({ count: total })}
        />
        <div className="curvg-rail mt-10 gap-3 sm:grid sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
          {suites.map(({ subject, suite }) => (
            <LabSuiteTile
              key={suite.slug}
              suite={suite}
              locale={lang}
              eyebrow={`${subject.name[lang]} · ${m['labs.index.chapters']({
                count: suite.chapters.length,
              })}`}
              boardAria={m['labs.board.aria']({ title: suite.name[lang] })}
              moreLabel={(count) => m['home.labs.more_chapters']({ count })}
            />
          ))}
          <Link
            href="/labs"
            className="group border-primary/30 bg-primary/[0.04] hover:bg-primary/[0.07] flex flex-col justify-between rounded-2xl border border-dashed p-5 transition-colors"
          >
            <span className="bg-primary/10 text-primary inline-flex size-10 items-center justify-center rounded-xl">
              <FlaskConical className="size-5" aria-hidden />
            </span>
            <span className="mt-8 block">
              <span className="curvg-heading block text-2xl">
                {m['home.labs.all_title']({ count: total })}
              </span>
              <span className="text-muted-foreground mt-2 block text-sm leading-relaxed">
                {m['home.labs.all_body']()}
              </span>
              <span className="text-primary mt-4 inline-flex items-center gap-1.5 text-sm font-medium">
                {m['home.labs.more']()}
                <ArrowRight
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </span>
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}
