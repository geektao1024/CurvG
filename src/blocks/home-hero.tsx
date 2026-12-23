import { useCallback, useMemo } from 'react';

import { useRouter } from '@/core/i18n/navigation';
import { apiPost } from '@/lib/api-client';
import { homeHeroDemos, homeWorkedExample } from '@/lib/solver/home-demos';
import { asksForVideo } from '@/lib/solver/video-request';
import { m } from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import {
  HomeSolveHero,
  type HomeHeroMode,
  type HomeSolveHeroDemo,
} from '@/components/solver/home-solve-hero';
import { HomeTopics, type HomeTopic } from '@/components/solver/home-topics';
import { HomeWorkedExample } from '@/components/solver/home-worked-example';
import { promptText } from '@/components/solver/prompt-typewriter';
import type { VideoPreviewItem } from '@/components/solver/video-preview';

import { solvePhotoCopy } from './solve-workspace';

/** The worked example's section id. */
const EXAMPLE_ID = 'worked-example';

/** Math marks on the example buttons, in the order of demo_1..5. */
const DEMO_MARKS = ['∫', '=', 'f′', '<', 'lim'];

/**
 * Films rendered from exactly these requests: each prompt is its template's
 * default, so the card shows what the box asks for. In the order of
 * video_1..5.
 */
const FILMS = [
  ['unit-circle-trig', 'sin'],
  ['riemann-sum', '∑'],
  ['derivative-tangent', 'f′'],
  ['taylor-series', 'Tₙ'],
  ['linear-transformation', 'Ax'],
] as const;

/**
 * Log the home hand-off, then continue in the solver, or in the studio when
 * the visitor chose a video or their text asks for one ("make an animation
 * of…" gets nothing useful from a solver).
 */
function useHomeSubmit() {
  const router = useRouter();
  return useCallback(
    (
      question: string,
      source: 'input' | 'demo' | 'example' | 'topic' | 'photo',
      mode: HomeHeroMode = 'solve'
    ) => {
      if (!question) return;
      const toStudio =
        mode === 'video' || (source === 'input' && asksForVideo(question));
      void apiPost('/api/solve/event', {
        name: 'home_submit',
        path: '/',
        meta: { source, to: toStudio ? 'creator' : 'solve' },
      }).catch(() => undefined);
      router.push(
        toStudio
          ? // The studio's `prompt` stops at 600 characters.
            `/creator?prompt=${encodeURIComponent(question.slice(0, 600))}`
          : `/solve?q=${encodeURIComponent(question)}`
      );
    },
    [router]
  );
}

/**
 * Homepage first screen, solver first in every language
 * (docs/SOLVER_PLAN.md §2): the title and the question box that continues
 * in /solve on the left, the solved example being typed on the right (its
 * graph from lib/solver/home-demos).
 */
export function HomeHero() {
  const submit = useHomeSubmit();
  const demos = useMemo<HomeSolveHeroDemo[]>(() => {
    const copy = [
      [
        m['home.solve.demo_1'](),
        m['home.solve.demo_1_tag'](),
        m['home.solve.demo_1_steps'](),
        m['home.solve.demo_1_answer'](),
        m['home.solve.demo_1_check'](),
      ],
      [
        m['home.solve.demo_2'](),
        m['home.solve.demo_2_tag'](),
        m['home.solve.demo_2_steps'](),
        m['home.solve.demo_2_answer'](),
        m['home.solve.demo_2_check'](),
      ],
      [
        m['home.solve.demo_3'](),
        m['home.solve.demo_3_tag'](),
        m['home.solve.demo_3_steps'](),
        m['home.solve.demo_3_answer'](),
        m['home.solve.demo_3_check'](),
      ],
      [
        m['home.solve.demo_4'](),
        m['home.solve.demo_4_tag'](),
        m['home.solve.demo_4_steps'](),
        m['home.solve.demo_4_answer'](),
        m['home.solve.demo_4_check'](),
      ],
      [
        m['home.solve.demo_5'](),
        m['home.solve.demo_5_tag'](),
        m['home.solve.demo_5_steps'](),
        m['home.solve.demo_5_answer'](),
        m['home.solve.demo_5_check'](),
      ],
    ];
    const graphs = homeHeroDemos();
    return copy.map(([question, tag, steps, answer, check], i) => ({
      question,
      tag,
      mark: DEMO_MARKS[i],
      steps: steps.split('\n'),
      answer,
      check,
      board: graphs[i].board,
      timeline: graphs[i].timeline,
    }));
  }, []);
  const films = useMemo<VideoPreviewItem[]>(() => {
    const lang = getLocale() === 'zh' ? 'zh' : 'en';
    const copy = [
      [m['home.solve.video_1'](), m['home.solve.video_1_tag']()],
      [m['home.solve.video_2'](), m['home.solve.video_2_tag']()],
      [m['home.solve.video_3'](), m['home.solve.video_3_tag']()],
      [m['home.solve.video_4'](), m['home.solve.video_4_tag']()],
      [m['home.solve.video_5'](), m['home.solve.video_5_tag']()],
    ];
    return copy.map(([prompt, tag], i) => ({
      prompt,
      tag,
      mark: FILMS[i][1],
      src: `/media/video-templates/${FILMS[i][0]}-${lang}.mp4`,
      poster: `/video-templates/${FILMS[i][0]}-${lang}.webp`,
    }));
  }, []);
  const words = useMemo(() => m['home.solve.title_words']().split('|'), []);
  return (
    <HomeSolveHero
      copy={{
        eyebrow: m['home.solve.eyebrow'](),
        titlePrefix: m['home.solve.title_prefix'](),
        titleWords: words,
        lead: m['home.solve.lead'](),
        placeholder: m['home.solve.placeholder'](),
        submit: m['home.solve.submit'](),
        sendLabel: m['solve.send'](),
        freeNote: m['home.solve.free_note'](),
        tryLabel: m['home.solve.try_label'](),
        stats: m['home.solve.stats']().split('|'),
        photo: solvePhotoCopy(),
        modesLabel: m['home.solve.modes_label'](),
        modes: {
          solve: m['home.solve.mode_solve'](),
          video: m['home.solve.mode_video'](),
        },
        video: {
          placeholder: m['home.solve.video_placeholder'](),
          submit: m['home.solve.video_submit'](),
          freeNote: m['home.solve.video_free_note'](),
          stats: m['home.solve.video_stats']().split('|'),
          preview: {
            label: m['home.solve.video_label'](),
            tabs: m['home.solve.video_tabs'](),
            badge: m['home.solve.video_badge'](),
            facts: m['home.solve.video_facts']().split('|'),
          },
        },
        preview: {
          label: m['home.solve.example_question_label'](),
          tabs: m['home.solve.preview_tabs'](),
          checked: m['home.solve.preview_checked'](),
          graphAria: m['home.solve.preview_graph_aria'](),
          graphReset: m['solve.graph_reset'](),
        },
      }}
      demos={demos}
      films={films}
      onSubmit={submit}
    />
  );
}

/** The worked example the hero points down to. */
export function HomeSolveExample() {
  const submit = useHomeSubmit();
  const example = homeWorkedExample();
  const question = m['home.solve.example_question']();
  return (
    <HomeWorkedExample
      id={EXAMPLE_ID}
      board={example.board}
      timeline={example.timeline}
      legend={[
        {
          kind: 'line',
          color: 'blue',
          label: m['home.solve.example_legend_f'](),
        },
        {
          kind: 'dash',
          color: 'amber',
          label: m['home.solve.example_legend_d'](),
        },
        {
          kind: 'line',
          color: 'primary',
          label: m['home.solve.example_legend_flat'](),
        },
        {
          kind: 'fill',
          color: 'red',
          label: m['home.solve.example_legend_fall'](),
        },
      ]}
      copy={{
        eyebrow: m['home.solve.example_eyebrow'](),
        title: m['home.solve.example_title'](),
        description: m['home.solve.example_description'](),
        questionLabel: m['home.solve.example_question_label'](),
        question,
        steps: m['home.solve.example_steps'](),
        check: m['home.solve.example_check'](),
        graphAria: m['home.solve.example_graph_aria'](),
        graphReset: m['solve.graph_reset'](),
        graphHint: m['home.solve.example_graph_hint'](),
        cta: m['home.solve.example_cta'](),
        replay: m['home.solve.example_replay'](),
      }}
      onTry={() => submit(promptText(question), 'example')}
    />
  );
}

/** "What it solves": eight areas, two example problems each. */
export function HomeSolveTopics() {
  const submit = useHomeSubmit();
  const topics: HomeTopic[] = [
    {
      glyph: 'roots',
      symbol: 'a = b, a < b',
      name: m['home.topics.t1.name'](),
      problems: [m['home.topics.t1.q1'](), m['home.topics.t1.q2']()],
    },
    {
      glyph: 'exp',
      symbol: 'y = f(x)',
      name: m['home.topics.t2.name'](),
      problems: [m['home.topics.t2.q1'](), m['home.topics.t2.q2']()],
    },
    {
      glyph: 'tangent',
      symbol: 'f′(x)',
      name: m['home.topics.t3.name'](),
      problems: [m['home.topics.t3.q1'](), m['home.topics.t3.q2']()],
    },
    {
      glyph: 'area',
      symbol: '∫ f(x) dx',
      name: m['home.topics.t4.name'](),
      problems: [m['home.topics.t4.q1'](), m['home.topics.t4.q2']()],
    },
    {
      glyph: 'limit',
      symbol: 'lim x→a',
      name: m['home.topics.t5.name'](),
      problems: [m['home.topics.t5.q1'](), m['home.topics.t5.q2']()],
    },
    {
      glyph: 'sine',
      symbol: 'sin θ',
      name: m['home.topics.t6.name'](),
      problems: [m['home.topics.t6.q1'](), m['home.topics.t6.q2']()],
    },
    {
      glyph: 'sequence',
      symbol: 'aₙ, Sₙ',
      name: m['home.topics.t7.name'](),
      problems: [m['home.topics.t7.q1'](), m['home.topics.t7.q2']()],
    },
    {
      glyph: 'bell',
      symbol: 'P(A), μ, σ',
      name: m['home.topics.t8.name'](),
      problems: [m['home.topics.t8.q1'](), m['home.topics.t8.q2']()],
    },
  ];
  return (
    <HomeTopics
      eyebrow={m['home.topics.eyebrow']()}
      title={m['home.topics.title']()}
      description={m['home.topics.description']()}
      topics={topics}
      onPick={(problem) => submit(problem, 'topic')}
    />
  );
}
