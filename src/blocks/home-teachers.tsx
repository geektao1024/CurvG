import { Film, ListChecks, Maximize, PenLine } from 'lucide-react';

import { m } from '@/paraglide/messages.js';
import { SectionHeading } from '@/components/section-heading';

/** What a teacher gets from a lab page: teachers are the paying audience. */
export function HomeTeachers() {
  const items = [
    {
      icon: Maximize,
      title: m['home.teachers.present.title'](),
      body: m['home.teachers.present.body'](),
    },
    {
      icon: PenLine,
      title: m['home.teachers.pen.title'](),
      body: m['home.teachers.pen.body'](),
    },
    {
      icon: ListChecks,
      title: m['home.teachers.quiz.title'](),
      body: m['home.teachers.quiz.body'](),
    },
    {
      icon: Film,
      title: m['home.teachers.video.title'](),
      body: m['home.teachers.video.body'](),
    },
  ];

  return (
    <section id="teachers" aria-labelledby="teachers-title">
      <div className="curvg-stage curvg-frame curvg-section-spacing relative border-b">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:gap-16">
          <SectionHeading
            id="teachers-title"
            eyebrow={m['home.teachers.eyebrow']()}
            title={m['home.teachers.title']()}
            description={m['home.teachers.description']()}
            className="lg:block"
          />
          <ul className="grid gap-px overflow-hidden rounded-2xl border bg-[var(--border)] sm:grid-cols-2">
            {items.map(({ icon: Icon, title, body }) => (
              <li key={title} className="bg-card flex gap-4 p-5 sm:p-6">
                <span className="bg-primary/10 text-primary inline-flex size-10 shrink-0 items-center justify-center rounded-xl">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div>
                  <h3 className="text-[15px] font-semibold">{title}</h3>
                  <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                    {body}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
