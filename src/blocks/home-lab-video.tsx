import { ArrowRight, Sparkles } from 'lucide-react';

import { Link } from '@/core/i18n/navigation';
import { m } from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { SectionHeading } from '@/components/section-heading';
import { getLab, labPath, labVideo, labVideoHref } from '@/content/labs';

/** The lab whose guide is shown, and a rendered sample of the same curve. */
const LAB = 'quadratic-transformations';
const SAMPLE = {
  src: '/videos/gallery/parabola-plot.mp4',
  poster: '/videos/gallery/parabola-plot-poster.webp',
};

/**
 * Homepage video band: three short points and the CTA beside a rendered
 * sample, so a solved problem or a lab and the paid video read as one
 * thing. The button opens the lab's video template with its numbers filled
 * in (LAB_VIDEO_TEMPLATES). Shows the lab's own narrated film once it is
 * published, the gallery sample (silent, captioned) until then.
 */
export function HomeLabVideo() {
  const lang = getLocale() === 'zh' ? 'zh' : 'en';
  const lab = getLab(LAB);
  if (!lab) return null;
  const film = labVideo(lab, lang);
  const video = film ?? SAMPLE;
  const points = [
    [m['home.video.point_1_title'](), m['home.video.point_1_body']()],
    [m['home.video.point_2_title'](), m['home.video.point_2_body']()],
    [m['home.video.point_3_title'](), m['home.video.point_3_body']()],
  ];

  return (
    <section id="lab-to-video" aria-labelledby="lab-to-video-title">
      <div className="curvg-stage curvg-frame curvg-section-field curvg-section-spacing relative border-b">
        <span className="curvg-corner top-5 left-5" aria-hidden />
        <span className="curvg-corner top-5 right-5" aria-hidden />
        <div className="grid gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-center lg:gap-16">
          <div>
            <SectionHeading
              id="lab-to-video-title"
              eyebrow={m['home.video.eyebrow']()}
              title={m['home.video.title']()}
              description={m['home.video.description']()}
            />
            <ol className="mt-8 space-y-5">
              {points.map(([title, body], i) => (
                <li key={title} className="grid grid-cols-[2rem_1fr] gap-x-3">
                  <span className="curvg-display text-primary pt-0.5 text-xl leading-none">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <div>
                    <p className="text-[15px] font-semibold">{title}</p>
                    <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                      {body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link
                href={labVideoHref(lab) ?? '/creator'}
                className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-medium transition-colors"
              >
                <Sparkles className="size-4" aria-hidden />
                {m['home.video.cta']()}
              </Link>
              <Link
                href={labPath(lab)}
                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm font-medium transition-colors"
              >
                {m['home.video.secondary']()}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </div>
          <figure>
            <div className="relative overflow-hidden rounded-2xl border bg-black shadow-[0_1px_2px_rgba(29,35,33,0.06),0_28px_60px_-34px_rgba(29,35,33,0.55)]">
              <video
                src={video.src}
                poster={video.poster}
                controls
                // The sample is silent; a lab film is narrated.
                muted={!film}
                playsInline
                preload="none"
                aria-label={m['home.video.aria']()}
                className="aspect-video w-full"
              />
              <span className="bg-background/90 text-foreground pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px]">
                <span className="bg-brand size-1.5 rounded-full" aria-hidden />
                {m['home.video.sample_label']()}
              </span>
            </div>
            {!film && (
              <figcaption className="text-muted-foreground mt-3 text-sm leading-relaxed">
                {m['home.video.sample_caption']()}
              </figcaption>
            )}
          </figure>
        </div>
      </div>
    </section>
  );
}
