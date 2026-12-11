import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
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

import { useRouter } from '@/core/i18n/navigation';
import { ApiError, apiGet, apiPostEventStream } from '@/lib/api-client';
import { findExam } from '@/lib/practice/exams';
import type {
  PracticeEvent,
  PracticeRequest,
  PracticeTestView,
} from '@/lib/practice/types';
import type {
  SolveBlockReason,
  SolveEvent,
  SolveIntent,
  SolveMessageView,
  SolveThreadsData,
  SolveThreadView,
} from '@/lib/solver/types';
import { cn } from '@/lib/utils';
import {
  useAppShell,
  useSidebarRail,
} from '@/components/app-shell/app-shell-context';
import {
  PracticePlayer,
  type PracticePlayerCopy,
} from '@/components/practice/practice-player';

import { PhotoTray, type PhotoTrayCopy } from './photo-tray';
import { Composer } from './solve-composer';
import { SolveGraph } from './solve-graph';
import { SolverMarkdown } from './solver-markdown';
import { trackSolveEvent as track } from './track';
import {
  usePhotoReader,
  type PhotoReaderCopy,
  type PhotoState,
} from './use-photo-reader';

export type SolvePracticeCopy = {
  chip: string;
  labelThread: string;
  labelTopic: (topic: string) => string;
  labelMistakes: string;
  writing: string;
  progress: (ready: number, total: number) => string;
  cardMeta: (count: number) => string;
  open: string;
  panelTitle: string;
  error: string;
  player: PracticePlayerCopy;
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
 * people here: every answer ends in next steps (similar problem, explain
 * more, make a video), and every function problem comes with a graph and a
 * program-checked final answer.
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
};

const PENDING_KEY = 'curvg.solve.pending';

function readPending(): string | undefined {
  try {
    const value = window.sessionStorage.getItem(PENDING_KEY) ?? undefined;
    window.sessionStorage.removeItem(PENDING_KEY);
    return value;
  } catch {
    return undefined;
  }
}

function writePending(question: string) {
  try {
    window.sessionStorage.setItem(PENDING_KEY, question);
  } catch {}
}

export function SolveApp({
  copy,
  question,
  practiceStart,
  threadParam,
}: {
  copy: SolveAppCopy;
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
    (reason: SolveBlockReason) => shell?.openWall(reason),
    [shell]
  );

  // Photo input: the problem read lands in the box to confirm or edit.
  const onPhotoBlocked = useCallback(
    (reason: SolveBlockReason) => {
      track(
        reason === 'SIGN_IN_REQUIRED' ? 'wall_signin_view' : 'paywall_view',
        { from: 'photo' }
      );
      openWall(reason);
    },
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
      setStreaming({ intent, question: text, text: '' });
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
            } else if (event.type === 'delta') {
              setStreaming((s) =>
                s ? { ...s, text: s.text + event.text } : s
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
                s ? { ...s, error: event.message || copy.errorGeneric } : s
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
          if (reason === 'SIGN_IN_REQUIRED') {
            writePending(text);
            track('wall_signin_view');
          } else if (reason === 'UPGRADE_REQUIRED') {
            track('paywall_view', { reason: 'limit' });
          }
          openWall(reason);
          void queryClient.invalidateQueries({ queryKey: ['solve-threads'] });
        } else {
          setDraft(text);
          setStreaming({
            intent,
            question: text,
            text: '',
            error:
              error instanceof ApiError && error.status === 429
                ? error.message
                : copy.errorGeneric,
          });
        }
      }
    },
    [copy.errorGeneric, openWall, queryClient, setUrl, streaming, threadId]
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
                s ? { ...s, error: event.message || copy.practice.error } : s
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
          track(
            reason === 'SIGN_IN_REQUIRED' ? 'wall_signin_view' : 'paywall_view',
            { from: 'practice' }
          );
          openWall(reason);
        } else {
          setStreaming({
            intent: 'practice',
            question: request.label ?? '',
            text: '',
            request,
            error:
              error instanceof ApiError && error.status === 429
                ? error.message
                : copy.practice.error,
          });
        }
      }
    },
    [copy.practice.error, openWall, queryClient, setUrl, streaming, threadId]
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

  // A question from the home page (?q=) or one saved at the sign-in wall.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || threadsQuery.isLoading) return;
    started.current = true;
    const pending = signedIn ? readPending() : undefined;
    const first = question?.trim() || pending;
    if (practiceStart && !threadParam) {
      void askPractice(practiceStart);
    } else if (first && !threadParam) {
      void ask(first);
    } else if (pending) {
      setDraft(pending);
    }
  }, [threadsQuery.isLoading]);

  // ------------------------------------------------------------- scrolling
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !stickToBottom.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, streaming?.text]);

  const lastAssistant = [...messages]
    .reverse()
    .find((m) => m.role === 'assistant');
  const lastQuestion = [...messages].reverse().find((m) => m.role === 'user');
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
                    videoHref={`/creator?mode=beta&prompt=${encodeURIComponent(
                      (lastQuestion?.content ?? '').slice(0, 500)
                    )}`}
                    onVideo={(event) => {
                      track('chip_video');
                      if (!signedIn) {
                        event.preventDefault();
                        track('wall_signin_view', { from: 'video' });
                        openWall('SIGN_IN_REQUIRED');
                      }
                    }}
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
                  onRetry={() =>
                    streaming.request
                      ? void askPractice(streaming.request)
                      : void ask(streaming.question, streaming.intent)
                  }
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
  videoHref,
  onVideo,
  onRetry,
}: {
  message: SolveMessageView;
  copy: SolveAppCopy;
  isLast: boolean;
  panelOpen: boolean;
  onShowGraph: () => void;
  onChip: (intent: 'similar' | 'practice') => void;
  onRetryMistakes: (test: PracticeTestView, units: string[]) => void;
  videoHref: string;
  onVideo: (event: React.MouseEvent) => void;
  onRetry: () => void;
}) {
  const [copied, setCopied] = useState(false);
  if (message.practice) {
    return (
      <PracticeCard
        practice={message.practice}
        copy={copy.practice}
        panelOpen={panelOpen}
        onOpen={onShowGraph}
        onRetryMistakes={onRetryMistakes}
      />
    );
  }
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
          <a
            href={videoHref}
            onClick={onVideo}
            className="bg-card hover:border-primary/50 hover:bg-accent inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors"
          >
            <Clapperboard className="text-primary size-3.5" />
            {copy.chipVideo}
          </a>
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

function StreamingAnswer({
  streaming,
  copy,
  onRetry,
}: {
  streaming: Streaming;
  copy: SolveAppCopy;
  onRetry: () => void;
}) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (streaming.text || streaming.error) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 2200);
    return () => window.clearInterval(id);
  }, [streaming.text, streaming.error]);
  const status = useMemo(
    () => copy.thinking[Math.min(tick, copy.thinking.length - 1)],
    [copy.thinking, tick]
  );

  if (streaming.practice && !streaming.error) {
    const { ready, total } = streaming.practice;
    return (
      <div className="bg-card mt-5 rounded-xl border p-4" aria-live="polite">
        <p className="flex items-center gap-2 text-sm font-medium">
          <ClipboardList className="text-primary size-4" />
          {copy.practice.writing}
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
    );
  }
  if (streaming.error) {
    return (
      <div className="mt-5 flex items-center gap-3 rounded-xl border border-dashed px-4 py-3 text-sm">
        <TriangleAlert className="text-primary size-4 shrink-0" />
        <span className="flex-1">{streaming.error}</span>
        <button
          type="button"
          onClick={onRetry}
          className="text-primary text-sm font-medium"
        >
          {copy.retry}
        </button>
      </div>
    );
  }
  if (!streaming.text) {
    return (
      <div className="mt-5" aria-live="polite">
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <span className="bg-primary size-2 animate-pulse rounded-full" />
          {status}
        </p>
        <div className="mt-4 space-y-2.5">
          <div className="bg-muted h-3.5 w-3/4 animate-pulse rounded" />
          <div className="bg-muted h-3.5 w-1/2 animate-pulse rounded" />
          <div className="bg-muted h-3.5 w-2/3 animate-pulse rounded" />
        </div>
      </div>
    );
  }
  return (
    <article className="mt-5" aria-live="polite" aria-busy>
      <SolverMarkdown source={streaming.text} />
      <span className="bg-primary mt-1 inline-block h-4 w-1.5 animate-pulse rounded-sm" />
    </article>
  );
}

function PracticePanel({
  id,
  copy,
  onRetryMistakes,
  className,
}: {
  id: string;
  copy: SolvePracticeCopy;
  onRetryMistakes: (test: PracticeTestView, units: string[]) => void;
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
}: {
  practice: NonNullable<SolveMessageView['practice']>;
  copy: SolvePracticeCopy;
  panelOpen: boolean;
  onOpen: () => void;
  onRetryMistakes: (test: PracticeTestView, units: string[]) => void;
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
          className="min-h-0 flex-1"
        />
      </div>
    </article>
  );
}
