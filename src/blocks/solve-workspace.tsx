import { m } from '@/paraglide/messages.js';
import { getLocale } from '@/paraglide/runtime.js';
import type { PracticePlayerCopy } from '@/components/practice/practice-player';
import {
  SolveApp,
  type PracticeStart,
  type SolveAppCopy,
  type SolvePhotoCopy,
  type SolvePracticeCopy,
} from '@/components/solver/solve-app';

/**
 * /solve (docs/SOLVER_PLAN.md §3): the conversation and its graph panel.
 * The sidebar, the sign-in wall and the paywall belong to the app frame
 * (`blocks/app-shell.tsx`), shared with the studio and the learning pages.
 */

/** Photo input copy, shared with the home hero. */
export function solvePhotoCopy(): SolvePhotoCopy {
  return {
    button: m['solve.photo_button'](),
    reading: m['solve.photo_reading'](),
    readAs: m['solve.photo_read_as'](),
    choose: m['solve.photo_choose'](),
    remove: m['solve.photo_remove'](),
    nothing: m['solve.photo_nothing'](),
    failed: m['solve.photo_failed'](),
    unsupported: m['solve.photo_unsupported'](),
    limit: m['solve.photo_limit'](),
    dailyLimit: m['solve.photo_daily_limit'](),
    tooFast: m['solve.too_fast'](),
  };
}

/** The practice-test player, shared with the /practice-tests pages. */
export function practicePlayerCopy(): PracticePlayerCopy {
  return {
    questionOf: (n, total) =>
      m['practice.player.question_of']({ n: String(n), total: String(total) }),
    score: (right, answered) =>
      m['practice.player.score']({
        right: String(right),
        answered: String(answered),
      }),
    check: m['practice.player.check'](),
    showSteps: m['practice.player.show_steps'](),
    hideSteps: m['practice.player.hide_steps'](),
    previous: m['practice.player.previous'](),
    next: m['practice.player.next'](),
    seeResults: m['practice.player.see_results'](),
    correct: m['practice.player.correct'](),
    incorrect: m['practice.player.incorrect'](),
    keyChecked: m['practice.player.key_checked'](),
    resultsTitle: m['practice.player.results_title'](),
    byUnit: m['practice.player.by_unit'](),
    retryMistakes: m['practice.player.retry_mistakes'](),
    another: m['practice.player.another'](),
    restart: m['practice.player.restart'](),
    reviewAnswers: m['practice.player.review'](),
    graphAria: m['solve.graph_aria'](),
    graphReset: m['solve.graph_reset'](),
    graphHint: m['solve.graph_hint'](),
  };
}

function practiceCopy(): SolvePracticeCopy {
  return {
    chip: m['solve.practice.chip'](),
    labelThread: m['solve.practice.label_thread'](),
    labelTopic: (topic) => m['solve.practice.label_topic']({ topic }),
    labelMistakes: m['solve.practice.label_mistakes'](),
    labelAnother: (title) => m['solve.practice.label_another']({ title }),
    writing: m['solve.practice.writing'](),
    progress: (ready, total) =>
      m['solve.practice.progress']({
        ready: String(ready),
        total: String(total),
      }),
    cardMeta: (count) =>
      m['solve.practice.card_meta']({ count: String(count) }),
    open: m['solve.practice.open'](),
    panelTitle: m['solve.practice.panel_title'](),
    error: m['solve.practice.error'](),
    player: practicePlayerCopy(),
    warmUp: {
      title: m['solve.practice.warmup_title'](),
      next: m['solve.practice.warmup_next'](),
      right: m['solve.practice.warmup_right'](),
      wrong: (letter) => m['solve.practice.warmup_wrong']({ letter }),
    },
  };
}

function copy(): SolveAppCopy {
  return {
    emptyTitle: m['solve.empty_title'](),
    emptySubtitle: m['solve.empty_subtitle'](),
    examples: [
      m['solve.example_1'](),
      m['solve.example_2'](),
      m['solve.example_3'](),
      m['solve.example_4'](),
      m['solve.example_5'](),
      m['solve.example_6'](),
    ],
    placeholder: m['solve.placeholder'](),
    placeholderFollowUp: m['solve.placeholder_follow_up'](),
    send: m['solve.send'](),
    disclaimer: m['solve.disclaimer'](),
    thinking: [
      m['solve.thinking_1'](),
      m['solve.thinking_2'](),
      m['solve.thinking_3'](),
    ],
    checkVerified: m['solve.check_verified'](),
    checkFailed: m['solve.check_failed'](),
    chipSimilar: m['solve.chip_similar'](),
    chipExplain: m['solve.chip_explain'](),
    chipVideo: m['solve.chip_video'](),
    chipVideoGallery: m['solve.chip_video_gallery'](),
    video: {
      eyebrow: m['solve.video.eyebrow'](),
      make: m['solve.video.make'](),
      adjust: m['solve.video.adjust'](),
      terms: m['solve.video.terms'](),
      seconds: (value) => m['studio.seconds']({ value }),
    },
    copyAnswer: m['solve.copy'](),
    copied: m['solve.copied'](),
    retry: m['solve.retry'](),
    graphTitle: m['solve.graph_title'](),
    graphAria: m['solve.graph_aria'](),
    graphReset: m['solve.graph_reset'](),
    graphHint: m['solve.graph_hint'](),
    closePanel: m['solve.close_panel'](),
    showGraph: m['solve.show_graph'](),
    errorGeneric: m['solve.error'](),
    tooFast: m['solve.too_fast'](),
    errorNotCounted: m['solve.error_not_counted'](),
    wait: {
      elapsed: (seconds) =>
        m['solve.wait.elapsed']({ seconds: String(seconds) }),
      thinking: m['solve.wait.thinking'](),
      thoughtFor: (seconds) =>
        m['solve.wait.thought_for']({ seconds: String(seconds) }),
      slow: m['solve.wait.slow'](),
    },
    photo: solvePhotoCopy(),
    practice: practiceCopy(),
  };
}

export function SolveWorkspace({
  question,
  practice,
  threadId,
}: {
  question?: string;
  practice?: PracticeStart;
  threadId?: string;
}) {
  return (
    <SolveApp
      copy={copy()}
      locale={getLocale() === 'zh' ? 'zh' : 'en'}
      question={question}
      practiceStart={practice}
      threadParam={threadId}
    />
  );
}
