import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Brain,
  Check,
  Clapperboard,
  ClipboardList,
  Copy,
  Lightbulb,
  LineChart,
  RefreshCw,
  TriangleAlert,
  X,
} from 'lucide-react';

import { Link, useRouter } from '@/core/i18n/navigation';
import { ApiError, apiGet, apiPostEventStream } from '@/lib/api-client';
import { savePending, takePending } from '@/lib/pending-action';
import { findExam } from '@/lib/practice/exams';
import {
  PRACTICE_COUNTS,
  type PracticeEvent,
  type PracticeRequest,
  type PracticeTestView,
} from '@/lib/practice/types';
import { warmUpQuestions } from '@/lib/practice/warm-up';
import type {
  SolveBlockReason,
  SolveEvent,
  SolveIntent,
  SolveMessageView,
  SolveThreadsData,
  SolveThreadView,
  SolveVideo,
} from '@/lib/solver/types';
import { asksForVideo } from '@/lib/solver/video-request';
import { cn } from '@/lib/utils';
import { templateCreatorHref } from '@/lib/video-templates/href';
import {
  useAppShell,
  useSidebarRail,
  type WallContext,
} from '@/components/app-shell/app-shell-context';
import {
  PracticePlayer,
  type PracticePlayerCopy,
} from '@/components/practice/practice-player';

import { PhotoTray, type PhotoTrayCopy } from './photo-tray';
import { Composer } from './solve-composer';
import { SolveGraph } from './solve-graph';
import type { SolveVideoCopy } from './solve-video-card';
import { SolverMarkdown } from './solver-markdown';
import { trackSolveEvent as track } from './track';
import {
  usePhotoReader,
  type PhotoReaderCopy,
  type PhotoState,
} from './use-photo-reader';

// Its templates weigh more than the rest of the page: only with a card.
const SolveVideoCard = lazy(() => import('./solve-video-card'));

export type SolvePracticeCopy = {
  chip: string;
  labelThread: string;
  labelTopic: (topic: string) => string;
  labelMistakes: string;
  labelAnother: (title: string) => string;
  writing: string;
  progress: (ready: number, total: number) => string;
  cardMeta: (count: number) => string;
  open: string;
  panelTitle: string;
  error: string;
  player: PracticePlayerCopy;
  /** The warm-up question shown while a test is being written. */
  warmUp: {
    title: string;
    next: string;
    right: string;
    wrong: (letter: string) => string;
  };
};

/** A practice test asked for from a /practice-tests page (`?practice=`). */
export type PracticeStart = Omit<PracticeRequest, 'threadId' | 'fromThread'>;

export type SolvePhotoCopy = PhotoTrayCopy &
  PhotoReaderCopy & {
    /** The camera button. */
    button: string;
  };

/**
 * The /solve workspace (docs/SOLVER_PLAN.md §3), laid out like math-gpt:
 * the conversation with one composer pinned to the bottom, and a graph
 * panel on the right. It lives in the app frame, which owns the sidebar
 * (new problem, recent problems), the sign-in wall and the paywall; the
 * open problem is the URL (`?t=`), so sidebar links switch it. What keeps
 * people here: every answer ends in next steps (similar problem, practice
 * test), a film of the problem when a video template pictures it, and every
 * function problem comes with a graph and a program-checked final answer.
 */

export type SolveAppCopy = {
  emptyTitle: string;
  emptySubtitle: string;
  examples: string[];
  placeholder: string;
  placeholderFollowUp: string;
  send: string;
  disclaimer: string;
  thinking: string[];
  checkVerified: string;
  checkFailed: string;
  chipSimilar: string;
  chipExplain: string;
  chipVideo: string;
  /** Asked for a video no template makes: the way to the ones we have. */
  chipVideoGallery: string;
  video: SolveVideoCopy;
  copyAnswer: string;
  copied: string;
  retry: string;
  graphTitle: string;
  graphAria: string;
  graphReset: string;
  graphHint: string;
  closePanel: string;
  showGraph: string;
  errorGeneric: string;
  /** Sent again within a few seconds (HTTP 429 without a quota reason). */
  tooFast: string;
  /** Under a failed answer: failures never use a free problem. */
  errorNotCounted: string;
  /** While an answer is on its way. */
  wait: {
    elapsed: (seconds: number) => string;
    thinking: string;
    thoughtFor: (seconds: number) => string;
    slow: string;
  };
  photo: SolvePhotoCopy;
  practice: SolvePracticeCopy;
};

type Streaming = {
  intent: SolveIntent;
  question: string;
  text: string;
  error?: string;
  /** A practice test being written: questions checked so far. */
  practice?: { ready: number; total: number };
  /** The practice request, for Retry. */
  request?: PracticeRequest;
  /** The model's reasoning, streamed before the answer. */
  thinking?: string;
  /** When the request went out (elapsed counter). */
  startedAt: number;
  /** When the first answer text arrived ("thought for 4 s"). */
  answeredAt?: number;
};

/** Reasoning kept for the ticker; older text has scrolled away anyway. */
const THINKING_KEEP = 4000;

/** The problem an answer is about: a new practice problem names its own. */
function problemText(
  messages: SolveMessageView[],
  answer: SolveMessageView
): string {
  if (answer.intent === 'similar') {
    const bold = /\*\*(.+?)\*\*/s.exec(answer.content)?.[1];
    if (bold) return bold.replace(/\s+/g, ' ').trim();
  }
  const before = messages.slice(0, messages.indexOf(answer)).reverse();
  return (
    before.find((m) => m.role === 'user' && m.intent === 'solve')?.content ?? ''
  );
}

export function SolveApp({
  copy,
  locale,
  question,
  practiceStart,
  threadParam,
}: {
  copy: SolveAppCopy;
  locale: 'en' | 'zh';
  /** A question sent from the home page or a tool page (`?q=`). */
  question?: string;
  /** A practice test asked for from a /practice-tests page. */
  practiceStart?: PracticeStart;
  /** The open problem (`?t=`); the sidebar changes it. */
  threadParam?: string;
}) {
  const router = useRouter();
  const shell = useAppShell();
  const queryClient = useQueryClient();
  const [threadId, setThreadId] = useState<string | undefined>(threadParam);
  const [messages, setMessages] = useState<SolveMessageView[]>([]);
  const [streaming, setStreaming] = useState<Streaming | null>(null);
  const [draft, setDraft] = useState('');
  const [panelId, setPanelId] = useState<string | null>(null);
  const [panelClosed, setPanelClosed] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  // Bumped whenever the open problem changes, so a stream still running for
  // the previous one stops writing into this view.
  const generation = useRef(0);

  const threadsQuery = useQuery({
    queryKey: ['solve-threads'],
    queryFn: () => apiGet<SolveThreadsData>('/api/solve/threads'),
    staleTime: 30_000,
  });
  const signedIn = threadsQuery.data?.signedIn ?? false;

  const threadQuery = useQuery({
    queryKey: ['solve-thread', threadId],
    queryFn: () => apiGet<SolveThreadView>(`/api/solve/threads/${threadId}`),
    enabled: !!threadId && !streaming,
    staleTime: Infinity,
  });
  useEffect(() => {
    if (threadQuery.data && !streaming) setMessages(threadQuery.data.messages);
    // Messages are owned locally once a stream starts.
  }, [threadQuery.data]);

  // The sidebar links to /solve?t=… and /solve: follow the URL.
  useEffect(() => {
    if (threadParam === threadId) return;
    generation.current += 1;
    setStreaming(null);
    setMessages([]);
    setPanelId(null);
    setPanelClosed(false);
    setThreadId(threadParam);
    photo.clear();
    if (!threadParam) setDraft('');
  }, [threadParam]);

  // The panel shows the chosen graph or test, else the newest one.
  const artifacts = messages.filter((m) => m.board || m.practice);
  const panelMessage =
    artifacts.find((m) => m.id === panelId) ?? artifacts[artifacts.length - 1];
  const panelOpen = !!panelMessage && !panelClosed;
  // The panel needs the width: the sidebar shrinks to its rail.
  useSidebarRail(panelOpen);

  const openWall = useCallback(
    (reason: SolveBlockReason, context: WallContext) =>
      shell?.openWall(reason, context),
    [shell]
  );

  // Photo input: the problem read lands in the box to confirm or edit.
  const onPhotoBlocked = useCallback(
    (reason: SolveBlockReason) => openWall(reason, { from: 'photo' }),
    [openWall]
  );
  const photo = usePhotoReader({
    copy: copy.photo,
    onText: setDraft,
    onBlocked: onPhotoBlocked,
  });

  // ---------------------------------------------------------------- asking
  const setUrl = useCallback(
    (id?: string) => router.replace(id ? `/solve?t=${id}` : '/solve'),
    [router]
  );

  const ask = useCallback(
    async (question: string, intent: SolveIntent = 'solve') => {
      const text = question.trim();
      if ((intent === 'solve' && !text) || (streaming && !streaming.error))
        return;
      const mine = generation.current;
      const stale = () => mine !== generation.current;
      stickToBottom.current = true;
      setStreaming({ intent, question: text, text: '', startedAt: Date.now() });
      setDraft('');
      let current = threadId;
      try {
        await apiPostEventStream<SolveEvent>(
          '/api/solve',
          { threadId: current, question: text, intent },
          (event) => {
            if (stale()) {
              if (event.type === 'done') {
                void queryClient.invalidateQueries({
                  queryKey: ['solve-threads'],
                });
              }
              return;
            }
            if (event.type === 'start') {
              if (event.threadId !== current) {
                current = event.threadId;
                setThreadId(event.threadId);
                setUrl(event.threadId);
              }
              setMessages((prev) => [...prev, event.userMessage]);
              queryClient.setQueryData<SolveThreadsData>(
                ['solve-threads'],
                (old) => (old ? { ...old, quota: event.quota } : old)
              );
            } else if (event.type === 'thinking') {
              setStreaming((s) =>
                s
                  ? {
                      ...s,
                      thinking: ((s.thinking ?? '') + event.text).slice(
                        -THINKING_KEEP
                      ),
                    }
                  : s
              );
            } else if (event.type === 'delta') {
              setStreaming((s) =>
                s
                  ? {
                      ...s,
                      text: s.text + event.text,
                      answeredAt: s.answeredAt ?? Date.now(),
                    }
                  : s
              );
            } else if (event.type === 'done') {
              setMessages((prev) => [...prev, event.message]);
              if (event.message.board) {
                setPanelId(event.message.id);
                setPanelClosed(false);
              }
              setStreaming(null);
              // The cached thread is now behind the local messages.
              void queryClient.invalidateQueries({
                queryKey: ['solve-thread', event.threadId],
              });
              void queryClient.invalidateQueries({
                queryKey: ['solve-threads'],
              });
            } else if (event.type === 'error') {
              setStreaming((s) =>
                // The server's text is English only.
                s ? { ...s, error: copy.errorGeneric } : s
              );
            }
          }
        );
        // A stream that ended without `done` left an error in place.
      } catch (error) {
        if (stale()) return;
        const reason =
          error instanceof ApiError
            ? ((error.data as { reason?: SolveBlockReason } | undefined)
                ?.reason ?? undefined)
            : undefined;
        setStreaming(null);
        if (reason) {
          setDraft(text);
          openWall(reason, {
            from: 'solve',
            // Asked again by itself after sign-in (or after upgrading).
            ...(intent === 'solve'
              ? { item: text, pending: { kind: 'question', question: text } }
              : {}),
            returnTo: current ? `/solve?t=${current}` : '/solve',
          });
          void queryClient.invalidateQueries({ queryKey: ['solve-threads'] });
        } else {
          setDraft(text);
          setStreaming({
            intent,
            question: text,
            text: '',
            startedAt: Date.now(),
            error:
              error instanceof ApiError && error.status === 429
                ? copy.tooFast
                : copy.errorGeneric,
          });
        }
      }
    },
    [
      copy.errorGeneric,
      copy.tooFast,
      openWall,
      queryClient,
      setUrl,
      streaming,
      threadId,
    ]
  );

  // ---------------------------------------------------------- practice
  const askPractice = useCallback(
    async (request: PracticeRequest) => {
      if (streaming && !streaming.error) return;
      const mine = generation.current;
      const stale = () => mine !== generation.current;
      stickToBottom.current = true;
      setStreaming({
        intent: 'practice',
        question: request.label ?? '',
        text: '',
        practice: { ready: 0, total: request.count ?? 10 },
        request,
        startedAt: Date.now(),
      });
      let current = request.threadId ?? threadId;
      try {
        await apiPostEventStream<PracticeEvent>(
          '/api/practice',
          { ...request, threadId: current },
          (event) => {
            if (stale()) {
              if (event.type === 'done') {
                void queryClient.invalidateQueries({
                  queryKey: ['solve-threads'],
                });
              }
              return;
            }
            if (event.type === 'start') {
              if (event.threadId !== current) {
                current = event.threadId;
                setThreadId(event.threadId);
                setUrl(event.threadId);
              }
              setMessages((prev) => [...prev, event.userMessage]);
              setStreaming((s) =>
                s ? { ...s, practice: { ready: 0, total: event.total } } : s
              );
            } else if (event.type === 'progress') {
              setStreaming((s) =>
                s
                  ? {
                      ...s,
                      practice: { ready: event.ready, total: event.total },
                    }
                  : s
              );
            } else if (event.type === 'done') {
              setMessages((prev) => [...prev, event.message]);
              setPanelId(event.message.id);
              setPanelClosed(false);
              setStreaming(null);
              void queryClient.invalidateQueries({
                queryKey: ['solve-thread', event.threadId],
              });
              void queryClient.invalidateQueries({
                queryKey: ['solve-threads'],
              });
            } else if (event.type === 'error') {
              setStreaming((s) =>
                s ? { ...s, error: copy.practice.error } : s
              );
            }
          }
        );
      } catch (error) {
        if (stale()) return;
        const reason =
          error instanceof ApiError
            ? ((error.data as { reason?: SolveBlockReason } | undefined)
                ?.reason ?? undefined)
            : undefined;
        setStreaming(null);
        if (reason) {
          openWall(reason, {
            from: 'practice',
            item: request.label,
            pending: {
              kind: 'practice',
              request: { ...request, threadId: current },
            },
            returnTo: current ? `/solve?t=${current}` : '/solve',
          });
        } else {
          setStreaming({
            intent: 'practice',
            question: request.label ?? '',
            text: '',
            request,
            startedAt: Date.now(),
            error:
              error instanceof ApiError && error.status === 429
                ? copy.tooFast
                : copy.practice.error,
          });
        }
      }
    },
    [
      copy.practice.error,
      copy.tooFast,
      openWall,
      queryClient,
      setUrl,
      streaming,
      threadId,
    ]
  );

  const retryMistakes = useCallback(
    (test: PracticeTestView, units: string[]) => {
      track('practice_mistakes');
      const exam = findExam(test.exam);
      const slugs = exam
        ? exam.units.filter((u) => units.includes(u.name)).map((u) => u.slug)
        : [];
      void askPractice({
        label: copy.practice.labelMistakes,
        count: 5,
        ...(exam && slugs.length
          ? { exam: exam.slug, units: slugs }
          : { topic: `More practice on: ${units.join('; ')}` }),
      });
    },
    [askPractice, copy.practice.labelMistakes]
  );

  /** A fresh set like the one just finished: same exam or topic. */
  const anotherSet = useCallback(
    (test: PracticeTestView) => {
      track('practice_another');
      const exam = findExam(test.exam);
      void askPractice({
        label: copy.practice.labelAnother(test.title),
        count: PRACTICE_COUNTS.find((n) => n >= test.questions.length) ?? 10,
        ...(exam
          ? { exam: exam.slug }
          : test.topic === 'thread'
            ? { fromThread: true, threadId }
            : { topic: test.topic || test.title }),
      });
    },
    [askPractice, copy.practice, threadId]
  );

  // -------------------------------------------------------------- videos
  const makeVideo = useCallback(
    (video: SolveVideo, title: string, problem: string) => {
      track('video_card_make', { template: video.templateId });
      const href = templateCreatorHref(video.templateId, video.params);
      const pending = {
        kind: 'render' as const,
        render: {
          templateId: video.templateId,
          params: video.params,
          prompt: problem.slice(0, 500),
        },
      };
      if (!signedIn) {
        openWall('SIGN_IN_REQUIRED', {
          from: 'video',
          item: title,
          pending,
          returnTo: href,
        });
        return;
      }
      // The studio starts it on arrival when it is a free preview.
      savePending(pending, href);
      router.push(href);
    },
    [openWall, router, signedIn]
  );

  // Arriving with something to do: a question from the home page (?q=), a
  // test from /practice-tests, or whatever waited behind the sign-in wall.
  const started = useRef(false);
  const threadReady = !threadParam || threadQuery.isFetched;
  useEffect(() => {
    if (started.current || !threadsQuery.isFetched || !threadReady) return;
    started.current = true;
    const savedTest = signedIn ? takePending('practice') : undefined;
    if (savedTest) {
      track('resume_practice');
      void askPractice(savedTest.request);
      return;
    }
    if (practiceStart && !threadParam) {
      void askPractice(practiceStart);
      return;
    }
    const saved = signedIn ? takePending('question') : undefined;
    if (saved) {
      // Back without an upgrade: leave it in the box, no second paywall.
      if ((threadsQuery.data?.quota.remaining ?? 0) > 0) {
        track('resume_question');
        void ask(saved.question);
      } else {
        setDraft(saved.question);
      }
      return;
    }
    const first = question?.trim();
    if (first && !threadParam) void ask(first);
  }, [threadsQuery.isFetched, threadReady]);

  // ------------------------------------------------------------- scrolling
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !stickToBottom.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, streaming?.text]);

  const lastAssistant = [...messages]
    .reverse()
    .find((m) => m.role === 'assistant');
  const empty = messages.length === 0 && !streaming;

  // --------------------------------------------------------------- render
  return (
    <main className="bg-background text-foreground flex h-[calc(100dvh-var(--app-bar-h))] min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <div
          ref={scrollRef}
          onScroll={(event) => {
            const el = event.currentTarget;
            stickToBottom.current =
              el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          }}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          {empty ? (
            <EmptyState
              copy={copy}
              draft={draft}
              setDraft={setDraft}
              onSend={(q) => {
                photo.clear();
                void ask(q);
              }}
              busy={!!streaming}
              photo={photo}
            />
          ) : (
            <div className="mx-auto w-full max-w-[760px] px-4 pt-6 pb-10 sm:px-6 md:pt-14">
              {messages.map((message) =>
                message.role === 'user' ? (
                  <UserBubble key={message.id} message={message} copy={copy} />
                ) : (
                  <AnswerCard
                    key={message.id}
                    message={message}
                    copy={copy}
                    isLast={message.id === lastAssistant?.id && !streaming}
                    panelOpen={panelOpen && panelMessage?.id === message.id}
                    onShowGraph={() => {
                      setPanelId(message.id);
                      setPanelClosed(false);
                    }}
                    onChip={(intent) => {
                      if (intent === 'practice') {
                        track('chip_practice');
                        void askPractice({
                          fromThread: true,
                          threadId,
                          count: 5,
                          label: copy.practice.labelThread,
                        });
                        return;
                      }
                      track('chip_similar');
                      void ask(copy.chipSimilar, 'similar');
                    }}
                    onRetryMistakes={retryMistakes}
                    onAnother={anotherSet}
                    locale={locale}
                    problem={problemText(messages, message)}
                    onMakeVideo={makeVideo}
                    onRetry={() => {
                      const asked = [...messages]
                        .slice(0, messages.indexOf(message))
                        .reverse()
                        .find((m) => m.role === 'user');
                      if (asked) void ask(asked.content, asked.intent);
                    }}
                  />
                )
              )}
              {streaming ? (
                <StreamingAnswer
                  streaming={streaming}
                  copy={copy}
                  onRetry={() => {
                    track('solve_retry', {
                      intent: streaming.intent,
                    });
                    if (streaming.request) void askPractice(streaming.request);
                    else void ask(streaming.question, streaming.intent);
                  }}
                />
              ) : null}
            </div>
          )}
        </div>

        {!empty ? (
          <div className="bg-background/95 border-t px-3 pt-3 pb-2 backdrop-blur sm:px-6">
            <div className="mx-auto w-full max-w-[760px]">
              <PhotoTray
                state={photo.state}
                copy={copy.photo}
                onChoose={photo.choose}
                onClear={photo.clear}
                className="mb-2"
              />
              <Composer
                value={draft}
                onChange={setDraft}
                onSend={(q) => {
                  photo.clear();
                  void ask(q);
                }}
                placeholder={copy.placeholderFollowUp}
                sendLabel={copy.send}
                busy={!!streaming || photo.state.status === 'reading'}
                onPhoto={(file) => void photo.read(file)}
                photoLabel={copy.photo.button}
              />
              <p className="text-muted-foreground mt-1.5 text-center text-[11px]">
                {copy.disclaimer}
              </p>
            </div>
          </div>
        ) : null}
      </div>

      {/* Right panel (desktop): the graph or the practice test */}
      {panelOpen && panelMessage ? (
        <section
          aria-label={
            panelMessage.practice ? copy.practice.panelTitle : copy.graphTitle
          }
          className="bg-card hidden w-[min(44vw,560px)] shrink-0 flex-col border-l lg:flex"
        >
          <div className="flex h-12 items-center justify-between border-b px-4">
            <p className="flex min-w-0 items-center gap-2 text-sm font-medium">
              {panelMessage.practice ? (
                <>
                  <ClipboardList className="text-primary size-4 shrink-0" />
                  <span className="truncate">
                    {panelMessage.practice.title}
                  </span>
                </>
              ) : (
                <>
                  <LineChart className="text-primary size-4" />
                  {copy.graphTitle}
                </>
              )}
            </p>
            <button
              type="button"
              onClick={() => setPanelClosed(true)}
              className="hover:bg-muted inline-flex size-8 items-center justify-center rounded-lg"
              aria-label={copy.closePanel}
            >
              <X className="size-4" />
            </button>
          </div>
          {panelMessage.practice ? (
            <PracticePanel
              key={panelMessage.practice.id}
              id={panelMessage.practice.id}
              copy={copy.practice}
              onRetryMistakes={retryMistakes}
              onAnother={anotherSet}
              className="min-h-0 flex-1"
            />
          ) : panelMessage.board ? (
            <SolveGraph
              spec={panelMessage.board}
              ariaLabel={copy.graphAria}
              resetLabel={copy.graphReset}
              hint={copy.graphHint}
              className="min-h-0 flex-1"
            />
          ) : null}
        </section>
      ) : null}
    </main>
  );
}

// ------------------------------------------------------------------ pieces

function EmptyState({
  copy,
  draft,
  setDraft,
  onSend,
  busy,
  photo,
}: {
  copy: SolveAppCopy;
  draft: string;
  setDraft: (value: string) => void;
  onSend: (question: string) => void;
  busy: boolean;
  photo: {
    state: PhotoState;
    read: (file: File) => Promise<void>;
    choose: (text: string) => void;
    clear: () => void;
  };
}) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-[760px] flex-col justify-center px-4 py-10 sm:px-6">
      <h1 className="text-center text-[clamp(1.6rem,3.2vw,2.2rem)] font-semibold tracking-tight text-balance">
        {copy.emptyTitle}
      </h1>
      <p className="text-muted-foreground mt-2 text-center text-sm sm:text-base">
        {copy.emptySubtitle}
      </p>
      <div className="mt-6">
        <PhotoTray
          state={photo.state}
          copy={copy.photo}
          onChoose={photo.choose}
          onClear={photo.clear}
          className="mb-2"
        />
        <Composer
          value={draft}
          onChange={setDraft}
          onSend={onSend}
          placeholder={copy.placeholder}
          sendLabel={copy.send}
          busy={busy || photo.state.status === 'reading'}
          autoFocus
          large
          onPhoto={(file) => void photo.read(file)}
          photoLabel={copy.photo.button}
        />
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {copy.examples.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => onSend(example)}
            className="bg-card hover:border-primary/50 hover:bg-accent rounded-full border px-3 py-1.5 font-mono text-xs transition-colors"
          >
            {example}
          </button>
        ))}
      </div>
      <p className="text-muted-foreground mt-6 text-center text-[11px]">
        {copy.disclaimer}
      </p>
    </div>
  );
}

function UserBubble({
  message,
  copy,
}: {
  message: SolveMessageView;
  copy: SolveAppCopy;
}) {
  const label =
    message.intent === 'similar'
      ? copy.chipSimilar
      : message.intent === 'explain'
        ? copy.chipExplain
        : message.content;
  // A problem read from a photo carries TeX ($...$): typeset it.
  const tex =
    message.intent === 'solve' &&
    /\\\(|\$\$|\$[^$\n]*[\\^_{}][^$\n]*\$/.test(label);
  return (
    <div className="mt-6 flex justify-end first:mt-0">
      {tex ? (
        <SolverMarkdown
          source={label}
          className="bg-muted max-w-[85%] rounded-2xl rounded-br-md px-4 py-1 text-[15px] break-words [&_p]:my-1.5"
        />
      ) : (
        <p className="bg-muted max-w-[85%] rounded-2xl rounded-br-md px-4 py-2.5 text-[15px] break-words whitespace-pre-wrap">
          {label}
        </p>
      )}
    </div>
  );
}

function CheckBadge({
  check,
  copy,
}: {
  check?: SolveMessageView['check'];
  copy: SolveAppCopy;
}) {
  if (!check || check.status === 'unchecked') return null;
  const ok = check.status === 'verified';
  return (
    <p
      className={cn(
        'mt-3 inline-flex items-start gap-2 rounded-lg px-3 py-2 text-xs leading-relaxed',
        ok
          ? 'bg-[rgba(47,143,78,0.08)] text-[#2f8f4e] dark:text-[#5fe08f]'
          : 'bg-[rgba(201,128,15,0.1)] text-[#7a4a05] dark:text-[#ffcf85]'
      )}
    >
      {ok ? (
        <Check className="mt-0.5 size-3.5 shrink-0" />
      ) : (
        <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
      )}
      <span>
        <strong className="font-semibold">
          {ok ? copy.checkVerified : copy.checkFailed}
        </strong>{' '}
        {check.note}
      </span>
    </p>
  );
}

function AnswerCard({
  message,
  copy,
  isLast,
  panelOpen,
  onShowGraph,
  onChip,
  onRetryMistakes,
  onAnother,
  locale,
  problem,
  onMakeVideo,
  onRetry,
}: {
  message: SolveMessageView;
  copy: SolveAppCopy;
  isLast: boolean;
  panelOpen: boolean;
  onShowGraph: () => void;
  onChip: (intent: 'similar' | 'practice') => void;
  onRetryMistakes: (test: PracticeTestView, units: string[]) => void;
  onAnother: (test: PracticeTestView) => void;
  locale: 'en' | 'zh';
  /** The problem this answer solves, for the video maker. */
  problem: string;
  onMakeVideo: (video: SolveVideo, title: string, problem: string) => void;
  onRetry: () => void;
}) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  if (message.practice) {
    return (
      <PracticeCard
        practice={message.practice}
        copy={copy.practice}
        panelOpen={panelOpen}
        onOpen={onShowGraph}
        onRetryMistakes={onRetryMistakes}
        onAnother={onAnother}
      />
    );
  }
  const video = message.video;
  // `null` means no template pictures the problem: then no video button
  // either, unless a video is what was asked for. Without a match (older
  // answers, similar problems) the button opens the video maker with it.
  const videoLink =
    message.intent === 'explain' || !problem
      ? undefined
      : video === undefined
        ? {
            href: `/creator?prompt=${encodeURIComponent(problem.slice(0, 500))}`,
            label: copy.chipVideo,
          }
        : video === null && asksForVideo(problem)
          ? { href: '/creator', label: copy.chipVideoGallery }
          : undefined;
  return (
    <article className="mt-5">
      <SolverMarkdown source={message.content} />
      <CheckBadge check={message.check} copy={copy} />
      {message.board ? (
        <>
          {/* Inline graph below the desktop breakpoint for the panel. */}
          <div className="bg-card mt-4 overflow-hidden rounded-xl border lg:hidden">
            <SolveGraph
              spec={message.board}
              ariaLabel={copy.graphAria}
              resetLabel={copy.graphReset}
              hint={copy.graphHint}
              className="aspect-[4/3] w-full"
            />
          </div>
          {!panelOpen ? (
            <button
              type="button"
              onClick={onShowGraph}
              className="hover:bg-muted mt-3 hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium lg:inline-flex"
            >
              <LineChart className="text-primary size-3.5" />
              {copy.showGraph}
            </button>
          ) : null}
        </>
      ) : null}
      {video ? (
        <Suspense
          fallback={
            <div className="bg-muted/40 mt-5 h-44 animate-pulse rounded-2xl border" />
          }
        >
          <SolveVideoCard
            video={video}
            copy={copy.video}
            locale={locale}
            adjustHref={templateCreatorHref(video.templateId, video.params)}
            onView={
              isLast
                ? () => track('video_card_view', { template: video.templateId })
                : undefined
            }
            onMake={(title) => onMakeVideo(video, title, problem)}
            onAdjust={() => {
              track('video_card_adjust', { template: video.templateId });
              router.push(templateCreatorHref(video.templateId, video.params));
            }}
          />
        </Suspense>
      ) : null}
      {isLast ? (
        <div className="mt-5 flex flex-wrap gap-2">
          <ChipButton
            onClick={() => onChip('similar')}
            icon={<Lightbulb className="size-3.5" />}
          >
            {copy.chipSimilar}
          </ChipButton>
          <ChipButton
            onClick={() => onChip('practice')}
            icon={<ClipboardList className="size-3.5" />}
          >
            {copy.practice.chip}
          </ChipButton>
          {videoLink ? (
            <Link
              href={videoLink.href}
              onClick={() => track('chip_video')}
              className="bg-card hover:border-primary/50 hover:bg-accent inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors"
            >
              <Clapperboard className="text-primary size-3.5" />
              {videoLink.label}
            </Link>
          ) : null}
        </div>
      ) : null}
      <div className="text-muted-foreground mt-3 flex items-center gap-1">
        <IconButton
          label={copied ? copy.copied : copy.copyAnswer}
          onClick={() => {
            void navigator.clipboard?.writeText(message.content).then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            });
          }}
        >
          {copied ? (
            <Check className="size-3.5" />
          ) : (
            <Copy className="size-3.5" />
          )}
        </IconButton>
        <IconButton label={copy.retry} onClick={onRetry}>
          <RefreshCw className="size-3.5" />
        </IconButton>
      </div>
    </article>
  );
}

function ChipButton({
  onClick,
  icon,
  children,
}: {
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="bg-card hover:border-primary/50 hover:bg-accent [&_svg]:text-primary inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors"
    >
      {icon}
      {children}
    </button>
  );
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="hover:bg-muted hover:text-foreground inline-flex size-7 items-center justify-center rounded-md"
    >
      {children}
    </button>
  );
}

/** Whole seconds since `since`, ticking while `running`. */
function useElapsed(since: number, running: boolean) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    setNow(Date.now());
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [running, since]);
  return Math.max(0, Math.floor((now - since) / 1000));
}

/** Seconds after which the wait gets an honest "still working" line. */
const SLOW_AFTER_S = 20;

function StreamingAnswer({
  streaming,
  copy,
  onRetry,
}: {
  streaming: Streaming;
  copy: SolveAppCopy;
  onRetry: () => void;
}) {
  const waiting = !streaming.text && !streaming.error;
  const elapsed = useElapsed(streaming.startedAt, waiting);
  // Status lines follow the clock: reading, then solving, then checking.
  const status =
    copy.thinking[Math.min(Math.floor(elapsed / 3), copy.thinking.length - 1)];

  if (streaming.practice && !streaming.error) {
    const { ready, total } = streaming.practice;
    return (
      <div className="mt-5 space-y-3" aria-live="polite">
        <div className="bg-card rounded-xl border p-4">
          <p className="flex items-center gap-2 text-sm font-medium">
            <ClipboardList className="text-primary size-4" />
            <span className="flex-1">{copy.practice.writing}</span>
            <span className="text-muted-foreground text-xs font-normal tabular-nums">
              {copy.wait.elapsed(elapsed)}
            </span>
          </p>
          <div className="bg-muted mt-3 h-1.5 overflow-hidden rounded-full">
            <div
              className={cn(
                'bg-primary h-full rounded-full transition-[width] duration-500',
                ready === 0 && 'w-1/12 animate-pulse'
              )}
              style={ready ? { width: `${(100 * ready) / total}%` } : undefined}
            />
          </div>
          <p className="text-muted-foreground mt-2 text-xs tabular-nums">
            {copy.practice.progress(ready, total)}
          </p>
        </div>
        <WarmUp exam={streaming.request?.exam} copy={copy.practice.warmUp} />
      </div>
    );
  }

  const failure = streaming.error ? (
    <div
      role="alert"
      className="border-primary/40 bg-primary/[0.04] mt-5 flex items-start gap-3 rounded-xl border px-4 py-3"
    >
      <TriangleAlert className="text-primary mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{streaming.error}</p>
        {streaming.request ? null : (
          <p className="text-muted-foreground mt-0.5 text-xs">
            {copy.errorNotCounted}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors"
      >
        <RefreshCw className="size-3.5" />
        {copy.retry}
      </button>
    </div>
  ) : null;

  if (streaming.error) {
    // Whatever arrived before the failure stays readable above the error.
    return streaming.text ? (
      <>
        <article className="mt-5">
          <SolverMarkdown source={streaming.text} />
        </article>
        {failure}
      </>
    ) : (
      failure
    );
  }

  if (!streaming.text) {
    return (
      <div className="mt-5" aria-live="polite" aria-busy>
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <span className="relative flex size-2">
            <span className="bg-primary/60 absolute inline-flex size-full animate-ping rounded-full" />
            <span className="bg-primary relative inline-flex size-2 rounded-full" />
          </span>
          <span className="flex-1">{status}</span>
          <span className="text-xs tabular-nums">
            {copy.wait.elapsed(elapsed)}
          </span>
        </p>
        {streaming.thinking ? (
          <ThinkingTicker
            text={streaming.thinking}
            label={copy.wait.thinking}
          />
        ) : (
          <div className="mt-3 h-[76px] space-y-2.5 pt-1">
            <div className="bg-muted h-3.5 w-3/4 animate-pulse rounded" />
            <div className="bg-muted h-3.5 w-1/2 animate-pulse rounded" />
            <div className="bg-muted h-3.5 w-2/3 animate-pulse rounded" />
          </div>
        )}
        {elapsed >= SLOW_AFTER_S ? (
          <p className="text-muted-foreground mt-2 text-xs">{copy.wait.slow}</p>
        ) : null}
      </div>
    );
  }

  const thought =
    streaming.thinking && streaming.answeredAt
      ? Math.max(
          1,
          Math.round((streaming.answeredAt - streaming.startedAt) / 1000)
        )
      : undefined;
  return (
    <article className="mt-5" aria-live="polite" aria-busy>
      <SolverMarkdown source={streaming.text} />
      <p className="text-muted-foreground mt-1 flex items-center gap-2 text-xs">
        <span className="bg-primary inline-block h-4 w-1.5 animate-pulse rounded-sm" />
        {thought ? (
          <span className="inline-flex items-center gap-1">
            <Brain className="size-3.5" />
            {copy.wait.thoughtFor(thought)}
          </span>
        ) : null}
      </p>
    </article>
  );
}

/**
 * The model's reasoning as it streams: a fixed-height window on its latest
 * lines, so the wait shows work happening without pushing the page around.
 */
function ThinkingTicker({ text, label }: { text: string; label: string }) {
  const tail = text.replace(/\s+/g, ' ').trim().slice(-420);
  return (
    <div className="bg-muted/40 relative mt-3 h-[76px] overflow-hidden rounded-lg border px-3 py-2">
      <p className="text-muted-foreground/80 flex items-center gap-1.5 text-[11px] font-medium tracking-wide uppercase">
        <Brain className="size-3" />
        {label}
      </p>
      <div className="absolute inset-x-3 top-6 bottom-2 flex flex-col justify-end overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,black_45%)]">
        <p className="text-muted-foreground text-[13px] leading-5 break-words">
          {tail}
        </p>
      </div>
    </div>
  );
}

const WARM_UP_LETTERS = ['A', 'B', 'C', 'D'];

/**
 * One checked sample question to try while the test is written: the wait
 * becomes practice instead of a progress bar to stare at.
 */
function WarmUp({
  exam,
  copy,
}: {
  exam?: string;
  copy: SolvePracticeCopy['warmUp'];
}) {
  const pool = useMemo(() => warmUpQuestions(exam), [exam]);
  const [index, setIndex] = useState(() =>
    Math.floor(Math.random() * pool.length)
  );
  const [pick, setPick] = useState<number>();
  if (pool.length === 0) return null;
  const question = pool[index % pool.length];
  const answered = pick !== undefined;
  const right = pick === question.correct;

  return (
    <div className="bg-card rounded-xl border p-4">
      <div className="mb-2 flex items-center gap-2">
        <Lightbulb className="text-primary size-4" />
        <p className="flex-1 text-sm font-medium">{copy.title}</p>
        {question.unit ? (
          <span className="bg-muted text-muted-foreground hidden rounded-full px-2.5 py-0.5 text-[11px] font-medium sm:inline">
            {question.unit}
          </span>
        ) : null}
      </div>
      <SolverMarkdown source={question.q} className="text-sm [&_p]:my-1" />
      <ul className="mt-3 grid gap-2 sm:grid-cols-2" role="radiogroup">
        {question.choices.map((choice, i) => {
          const chosen = pick === i;
          const isRight = i === question.correct;
          return (
            <li key={`${question.id}-${i}`}>
              <button
                type="button"
                role="radio"
                aria-checked={chosen}
                disabled={answered}
                onClick={() => {
                  setPick(i);
                  track('warmup_answer', { right: i === question.correct });
                }}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors',
                  !answered && 'hover:border-primary/50 hover:bg-accent/60',
                  answered &&
                    isRight &&
                    'border-[#2f8f4e]/50 bg-[rgba(47,143,78,0.08)]',
                  answered &&
                    chosen &&
                    !isRight &&
                    'border-[#c9800f]/60 bg-[rgba(201,128,15,0.1)]'
                )}
              >
                <span
                  className={cn(
                    'inline-flex size-5 shrink-0 items-center justify-center rounded-full border font-mono text-[11px]',
                    answered && isRight && 'border-[#2f8f4e] text-[#2f8f4e]'
                  )}
                >
                  {answered && isRight ? (
                    <Check className="size-3" />
                  ) : answered && chosen ? (
                    <X className="size-3" />
                  ) : (
                    WARM_UP_LETTERS[i]
                  )}
                </span>
                <SolverMarkdown
                  source={choice}
                  className="min-w-0 flex-1 [&_p]:my-0"
                />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex min-h-7 items-center gap-3">
        {answered ? (
          <p
            className={cn(
              'flex-1 text-sm font-medium',
              right
                ? 'text-[#2f8f4e] dark:text-[#5fe08f]'
                : 'text-[#7a4a05] dark:text-[#ffcf85]'
            )}
          >
            {right
              ? copy.right
              : copy.wrong(WARM_UP_LETTERS[question.correct] ?? '')}
          </p>
        ) : (
          <span className="flex-1" />
        )}
        <button
          type="button"
          onClick={() => {
            setPick(undefined);
            setIndex((n) => n + 1);
          }}
          className="text-primary inline-flex items-center gap-1 text-sm font-medium"
        >
          {copy.next}
          <ArrowRight className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

function PracticePanel({
  id,
  copy,
  onRetryMistakes,
  onAnother,
  className,
}: {
  id: string;
  copy: SolvePracticeCopy;
  onRetryMistakes: (test: PracticeTestView, units: string[]) => void;
  onAnother: (test: PracticeTestView) => void;
  className?: string;
}) {
  const query = useQuery({
    queryKey: ['practice', id],
    queryFn: () => apiGet<PracticeTestView>(`/api/practice/${id}`),
    staleTime: Infinity,
  });
  if (!query.data) {
    return (
      <div className={cn('space-y-3 p-5', className)}>
        <div className="bg-muted h-1.5 w-full animate-pulse rounded-full" />
        <div className="bg-muted h-4 w-3/4 animate-pulse rounded" />
        <div className="bg-muted h-10 w-full animate-pulse rounded-xl" />
        <div className="bg-muted h-10 w-full animate-pulse rounded-xl" />
        <div className="bg-muted h-10 w-full animate-pulse rounded-xl" />
      </div>
    );
  }
  const test = query.data;
  return (
    <PracticePlayer
      test={test}
      copy={copy.player}
      onRetryMistakes={(units) => onRetryMistakes(test, units)}
      onAnother={() => onAnother(test)}
      className={className}
    />
  );
}

function PracticeCard({
  practice,
  copy,
  panelOpen,
  onOpen,
  onRetryMistakes,
  onAnother,
}: {
  practice: NonNullable<SolveMessageView['practice']>;
  copy: SolvePracticeCopy;
  panelOpen: boolean;
  onOpen: () => void;
  onRetryMistakes: (test: PracticeTestView, units: string[]) => void;
  onAnother: (test: PracticeTestView) => void;
}) {
  return (
    <article className="mt-5">
      <div className="bg-card flex items-center gap-3 rounded-xl border p-4">
        <span className="bg-accent text-primary inline-flex size-10 shrink-0 items-center justify-center rounded-lg">
          <ClipboardList className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{practice.title}</p>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {copy.cardMeta(practice.count)}
          </p>
        </div>
        {!panelOpen ? (
          <button
            type="button"
            onClick={onOpen}
            className="hover:bg-muted hidden h-8 shrink-0 items-center rounded-full border px-3 text-[13px] font-medium lg:inline-flex"
          >
            {copy.open}
          </button>
        ) : null}
      </div>
      {/* Phones and tablets: the test right here, no side panel. */}
      <div className="bg-card mt-3 overflow-hidden rounded-xl border lg:hidden">
        <PracticePanel
          id={practice.id}
          copy={copy}
          onRetryMistakes={onRetryMistakes}
          onAnother={onAnother}
          className="min-h-0 flex-1"
        />
      </div>
    </article>
  );
}
