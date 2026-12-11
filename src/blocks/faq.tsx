import { ArrowRight } from 'lucide-react';

import { Link } from '@/core/i18n/navigation';
import { envConfigs } from '@/config';
import { getPricingProduct } from '@/config/pricing';
import { SOLVE_DAILY_LIMITS } from '@/lib/solver/types';
import { m } from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import { FaqList } from '@/components/faq-list';

/** The daily solve limits every answer may quote. */
type Limits = { guest: string; free: string; paid: string };
type Msg = (inputs: Limits, options?: { locale?: never }) => string;

function priceLabel(productId: string, locale?: string) {
  const product = getPricingProduct(productId);
  if (!product) return null;
  const price = new Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en-US', {
    style: 'currency',
    currency: product.currency,
    maximumFractionDigits: product.priceInCents % 100 === 0 ? 0 : 2,
  }).format(product.priceInCents / 100);
  return { name: product.productName, price, credits: product.credits };
}

/**
 * CurvG Unlimited's three billing periods for the video-cost answer, from the
 * catalog checkout uses. Video counts divide each period's credits by the
 * default HD render cost (admin `animation_render_credits`, 20).
 */
function videoCostInputs(locale?: string) {
  const weekly = priceLabel('unlimited_weekly', locale);
  const monthly = priceLabel('unlimited_monthly', locale);
  const yearly = priceLabel('unlimited_yearly', locale);
  if (!weekly || !monthly || !yearly) return null;
  const renderCredits =
    Number.parseInt(envConfigs.animation_render_credits || '20', 10) || 20;
  const count = new Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en-US');
  const videos = (credits: number) =>
    count.format(Math.floor(credits / renderCredits));
  return {
    plan: weekly.name,
    weeklyPrice: weekly.price,
    weeklyVideos: videos(weekly.credits),
    monthlyPrice: monthly.price,
    monthlyVideos: videos(monthly.credits),
    yearlyPrice: yearly.price,
    yearlyVideos: videos(yearly.credits),
    fairUse: count.format(SOLVE_DAILY_LIMITS.paid),
  };
}

/**
 * Solver questions first (the homepage leads with the solver): what CurvG
 * is, what is free, what it solves, how answers are checked, the graph, how
 * it differs from a chat AI, who it is for; then the plan, the labs, videos
 * and exports. The checklist in docs/GPT_TRAFFIC_CHECKLIST.md asks for 10+
 * direct answers here. Daily limits come from SOLVE_DAILY_LIMITS.
 */
const ENTRIES: [key: string, question: Msg, answer: Msg][] = [
  [
    'what_is',
    m['landing.faq.what_is.question'],
    m['landing.faq.what_is.answer'],
  ],
  [
    'solve_free',
    m['landing.faq.solve_free.question'],
    m['landing.faq.solve_free.answer'],
  ],
  [
    'solve_topics',
    m['landing.faq.solve_topics.question'],
    m['landing.faq.solve_topics.answer'],
  ],
  [
    'solve_check',
    m['landing.faq.solve_check.question'],
    m['landing.faq.solve_check.answer'],
  ],
  [
    'solve_graph',
    m['landing.faq.solve_graph.question'],
    m['landing.faq.solve_graph.answer'],
  ],
  [
    'difference',
    m['landing.faq.difference.question'],
    m['landing.faq.difference.answer'],
  ],
  [
    'who_for',
    m['landing.faq.who_for.question'],
    m['landing.faq.who_for.answer'],
  ],
  [
    'labs_free',
    m['landing.faq.labs_free.question'],
    m['landing.faq.labs_free.answer'],
  ],
  [
    'labs_video',
    m['landing.faq.labs_video.question'],
    m['landing.faq.labs_video.answer'],
  ],
  ['export', m['landing.faq.export.question'], m['landing.faq.export.answer']],
];

/** Homepage FAQ entries; the route's FAQPage structured data uses the same list. */
export function homeFaqEntries(locale?: string) {
  const opts = locale ? { locale: locale as never } : undefined;
  const limits: Limits = {
    guest: String(SOLVE_DAILY_LIMITS.guest),
    free: String(SOLVE_DAILY_LIMITS.free),
    paid: String(SOLVE_DAILY_LIMITS.paid),
  };
  const entries = ENTRIES.map(([key, question, answer]) => ({
    key,
    question: question(limits, opts),
    answer: answer(limits, opts),
  }));
  const cost = videoCostInputs(locale ?? getLocale());
  if (cost) {
    // After "Who is it for?", before the labs: what the paid plan costs.
    const at = entries.findIndex((entry) => entry.key === 'who_for') + 1;
    entries.splice(at, 0, {
      key: 'video_cost',
      question: m['landing.faq.video_cost.question']({}, opts),
      answer: m['landing.faq.video_cost.answer'](cost, opts),
    });
  }
  return entries;
}

export function FAQ() {
  return (
    <section id="faq">
      <div className="curvg-stage curvg-frame curvg-section-field curvg-section-spacing relative">
        <span className="curvg-corner top-5 left-5" aria-hidden />
        <span className="curvg-corner top-5 right-5" aria-hidden />
        <FaqList
          eyebrow={m['landing.faq.eyebrow']()}
          title={m['landing.faq.title']()}
          description={m['landing.faq.description']()}
          items={homeFaqEntries()}
          layout="split"
          aside={
            <Link
              href="/solve"
              className="bg-foreground text-background hover:bg-foreground/90 group inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors"
            >
              {m['landing.faq.side_cta']()}
              <ArrowRight
                className="size-4 transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </Link>
          }
        />
      </div>
    </section>
  );
}
