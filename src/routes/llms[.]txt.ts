import { createFileRoute } from '@tanstack/react-router';

import { envConfigs } from '@/config';
import { baseLocale } from '@/paraglide/runtime.js';
import { CURVES } from '@/content/curves';
import {
  labPath,
  publicSubjects,
  subjectPath,
  suitesForSubject,
} from '@/content/labs';
import { getLocalPosts, mergePosts } from '@/content/posts';
import { localeText } from '@/content/text';
import { publicWonders, wonderPath } from '@/content/wonders';

const STATIC_PAGES: { path: string; title: string; description: string }[] = [
  {
    path: '',
    title: 'CurvG — AI Math Solver That Graphs Every Step',
    description:
      'Home: a question box for the AI math solver (algebra, functions and calculus; 3 free problems a day, no sign-up), plus interactive labs you can drag, animated math wonders, the curve encyclopedia, and lesson videos made from verified Manim templates.',
  },
  {
    path: '/solve',
    title: 'AI Math Solver',
    description:
      'The solver workspace: type a problem from algebra, functions or calculus and get clear steps, an interactive graph and a final answer checked by a program. Guests get 3 problems a day and free accounts 5; CurvG Unlimited lifts the daily limit (fair use: 100 problems a day).',
  },
  {
    path: '/creator',
    title: 'Manim AI Generator (Creator)',
    description:
      'The video creator: pick a verified template (or let the AI pick one and fill in the parameters), adjust the parameters, render a captioned MP4 and download the Manim source. Free-form AI generation for topics without a template is a beta.',
  },
  {
    path: '/pricing',
    title: 'Pricing',
    description:
      'Labs, wonders and curves are free. Free: 3 solved problems a day as a guest, 5 with a free account, and 3 preview videos (720p, watermarked) per verified account. One paid plan, CurvG Unlimited: $7.99 a week, $14.99 a month or $89.99 a year, with unlimited AI math solving (fair use: 100 problems a day) and video credits for about 5 clean 1080p videos a week (about 22 a month, 260 a year). Renews automatically until cancelled.',
  },
  {
    path: '/math-animation-tool',
    title: 'Online Math Animation Tool',
    description:
      'Online math animation tool built on 12 verified templates: pick a template or describe a topic, set the parameters (function, range, counts, 16:9 or 9:16), and render a captioned Manim MP4 in the cloud. Covers function graphs, trigonometry and curves, calculus, and 2×2 matrix transformations; other topics go to a free-form beta.',
  },
  {
    path: '/free-math-video-creator',
    title: 'Free Math Video Creator',
    description:
      'What the free tier includes: 3 free preview videos (720p, watermarked), every video template, Manim code export, and refund rules.',
  },
  {
    path: '/manim-alternative',
    title: 'Manim Alternatives Compared',
    description:
      'Nine Manim alternatives compared (Motion Canvas and its fork Revideo, Remotion, Blender, Synfig, GeoGebra, Tracé, LemmaReel, fastanim, CurvG): cost, whether you need code, where each falls short, and when raw Manim is the better choice. Checked November 2026.',
  },
  {
    path: '/labs',
    title: 'Interactive Math & Physics Labs',
    description:
      'Free interactive lessons: drag a live board, follow a guided tour, read the explanation and take a short quiz. Functions and calculus, conic sections, geometry, probability, motion, forces and waves.',
  },
  {
    path: '/curves',
    title: 'Math Curve Encyclopedia',
    description: `${CURVES.length} classic and fractal curves: interactive graphs with presets, formulas with key values (arc length, area), a drawing animation of how each curve is made, free SVG/PNG/CSV export, and a one-click video brief.`,
  },
  {
    path: '/about',
    title: 'About CurvG',
    description:
      'What CurvG is, how the mathematics on the site is checked (labs, curves, wonders, template videos, the free-form beta), how to report a mistake, and contact: hello@curvg.com.',
  },
  {
    path: '/privacy-policy',
    title: 'Privacy Policy',
    description: 'How CurvG handles account, project, and service data.',
  },
  {
    path: '/terms-of-service',
    title: 'Terms of Service',
    description: 'Rules and conditions for using CurvG.',
  },
];

const PRODUCT_DESCRIPTION = `CurvG is an AI math solver that graphs every step: type a problem from algebra, functions or calculus at /solve and get clear steps, an interactive graph and a final answer checked by a program. It also has free interactive math and physics labs, animated math wonders (Fourier series, the Mandelbrot set, the Lorenz attractor, phyllotaxis), an encyclopedia of ${CURVES.length} math curves, and lesson videos rendered with Manim Community from verified templates.`;

const PRODUCT_FACTS = [
  'The AI math solver (/solve) covers algebra, functions and calculus: step-by-step solutions, an interactive graph and a final answer checked by a program. Guests get 3 problems a day and free accounts 5 a day.',
  'Pricing: one paid plan, CurvG Unlimited, at $7.99 a week, $14.99 a month or $89.99 a year. It includes unlimited AI math solving (fair use: 100 problems a day) and video credits; one clean 1080p video costs 20 credits, so about 5 videos a week, 22 a month or 260 a year. Subscriptions renew automatically until cancelled in Settings → Billing.',
  'The labs, math wonders and curve encyclopedia are free and run in the browser; numbers shown on them are computed live and pinned by tests.',
  'Subjects: mathematics first; physics only where the mathematics is the subject (motion, oscillations, waves, chaos).',
  'CurvG does not claim that AI output is automatically mathematically correct.',
  'The video creator shows the Manim source of every video; users can copy and download it.',
  'Direct code editing and compilation in the browser are not currently available.',
  'Hosted cloud rendering is available; CurvG Unlimited includes render credits, and failed or canceled renders are refunded.',
  'Videos are made from verified templates (an AI picks the template and fills in the parameters; free-form AI generation is a beta). Every verified account gets 3 free preview videos (720p, watermarked); clean 1080p videos without the watermark use credits from CurvG Unlimited.',
];

export const Route = createFileRoute('/llms.txt')({
  server: {
    handlers: {
      GET: async () => {
        const { app_url, app_name } = envConfigs;

        let posts = getLocalPosts(baseLocale);
        try {
          const { listPublishedArticles } =
            await import('@/modules/posts/service');
          const rows = await listPublishedArticles().catch(() => []);
          const dbPosts = rows.map((row) => ({
            slug: row.slug,
            title: row.title || row.slug,
            description: row.description || '',
            createdAt: new Date(row.createdAt).toISOString(),
            availableLocales: [baseLocale],
            source: 'db' as const,
          }));
          posts = mergePosts(dbPosts, posts);
        } catch {
          // Database unreachable — local posts still listed.
        }

        const lines: string[] = [
          `# ${app_name}`,
          '',
          `> ${PRODUCT_DESCRIPTION}`,
          '',
          '## Product Facts',
          '',
          ...PRODUCT_FACTS.map((fact) => `- ${fact}`),
          '',
          '## Pages',
          '',
          ...STATIC_PAGES.map(
            (p) => `- [${p.title}](${app_url}${p.path}): ${p.description}`
          ),
          '',
          '## Interactive Labs',
          '',
          ...publicSubjects().flatMap((subject) => [
            `### [${localeText(subject.name, 'en')}](${app_url}${subjectPath(subject.id)})`,
            '',
            localeText(subject.description, 'en'),
            '',
            ...suitesForSubject(subject.id).flatMap((suite) => [
              `#### ${localeText(suite.name, 'en')}`,
              '',
              ...suite.chapters
                .filter((lab) => lab.publication === 'public')
                .map(
                  (lab) =>
                    `- [${localeText(lab.title, 'en')}](${app_url}${labPath(lab)}): ${localeText(lab.summary, 'en')}`
                ),
              '',
            ]),
          ]),
          '## Math Wonders',
          '',
          'Animated stories about striking math phenomena, each followed by a playable stage. Separate from the syllabus-ordered labs.',
          '',
          ...publicWonders().map(
            (wonder) =>
              `- [${localeText(wonder.question, 'en')}](${app_url}${wonderPath(wonder)}): ${localeText(wonder.summary, 'en')}`
          ),
          '',
        ];

        if (posts.length > 0) {
          lines.push(
            `- [Manim Math Animation Guides](${app_url}/blog): Practical guides to Manim animation and choosing a math video tool.`,
            '',
            '## Blog Posts',
            ''
          );
          for (const post of posts) {
            lines.push(
              `- [${post.title}](${app_url}/blog/${post.slug}): ${post.description}`
            );
          }
        }

        lines.push('');

        return new Response(lines.join('\n'), {
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      },
    },
  },
});
