import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Clapperboard, Sigma } from 'lucide-react';

import { cn } from '@/lib/utils';

import { PhotoTray } from './photo-tray';
import { HOLD_MS, promptText, PromptTypewriter } from './prompt-typewriter';
import {
  SolutionPreview,
  type SolutionPreviewCopy,
  type SolutionPreviewItem,
} from './solution-preview';
import type { SolvePhotoCopy } from './solve-app';
import { Composer } from './solve-composer';
import { usePhotoReader } from './use-photo-reader';
import {
  VideoPreview,
  type VideoPreviewCopy,
  type VideoPreviewItem,
} from './video-preview';

/** What the box is for: an answer with steps, or a film. */
export type HomeHeroMode = 'solve' | 'video';

export type HomeSolveHeroDemo = SolutionPreviewItem & {
  /** Short type name on its button ("Derivative"). */
  tag: string;
  /** A math mark before the tag ("d/dx"). */
  mark: string;
};

export type HomeSolveHeroCopy = {
  /** Small pill above the title. */
  eyebrow: string;
  /** Big title: the prefix on one line, then words that take turns. */
  titlePrefix: string;
  titleWords: string[];
  /** The H1: one sentence saying what this is. */
  lead: string;
  placeholder: string;
  submit: string;
  sendLabel: string;
  freeNote: string;
  /** Label before the example buttons ("Try"). */
  tryLabel: string;
  /** Short facts in the mono row under the buttons. */
  stats: string[];
  /** The switch above the box, and the box in video mode. */
  modes: Record<HomeHeroMode, string>;
  modesLabel: string;
  video: {
    placeholder: string;
    submit: string;
    freeNote: string;
    stats: string[];
    preview: VideoPreviewCopy;
  };
  preview: SolutionPreviewCopy;
  photo: SolvePhotoCopy;
};

const useIsoLayoutEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Home first screen, solver first (docs/SOLVER_PLAN.md §2). Left: a big
 * title whose last word takes turns, the H1, the question box (it types
 * example requests while empty) and one button per example type. Right: the
 * solved example the box is typing — graph, two key steps, checked answer —
 * redrawn on every switch. The hero is as tall as its content, so the
 * worked example's heading shows below it on a laptop screen. Box, buttons and card follow one index, so what
 * is typed, what is lit and what is solved always match. Picking a button
 * puts that request in the box; Solve sends it. The switch above the box
 * turns the same screen to films: the box asks for a video, the examples
 * are film requests, and the card plays the film each one made. Text the
 * visitor typed survives the switch. Interaction borrowed from
 * mathos.ai (docs/research/mathos-home-zh-2026-12-10.md); the look is
 * CurvG's paper and amber.
 */
export function HomeSolveHero({
  copy,
  demos,
  films,
  onSubmit,
}: {
  copy: HomeSolveHeroCopy;
  demos: HomeSolveHeroDemo[];
  films: VideoPreviewItem[];
  onSubmit: (
    question: string,
    source: 'input' | 'demo' | 'photo',
    mode: HomeHeroMode
  ) => void;
}) {
  const [mode, setMode] = useState<HomeHeroMode>('solve');
  const video = mode === 'video';
  const examples = useMemo(
    () =>
      video
        ? films.map(({ prompt, tag, mark }) => ({ text: prompt, tag, mark }))
        : demos.map(({ question, tag, mark }) => ({
            text: question,
            tag,
            mark,
          })),
    [video, films, demos]
  );
  const prompts = useMemo(() => examples.map(({ text }) => text), [examples]);
  const [value, setValue] = useState('');
  const photo = usePhotoReader({ copy: copy.photo, onText: setValue });
  const [typing, setTyping] = useState(0);
  const [holding, setHolding] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [boxIdle, setBoxIdle] = useState(true);

  // A picked example stays until the box is cleared.
  useEffect(() => {
    if (picked !== null && value.trim() === '') setPicked(null);
  }, [picked, value]);

  const shown = picked ?? typing;
  const lit = picked ?? (boxIdle ? typing : null);
  const pick = (i: number) => {
    setPicked(i);
    setValue(promptText(prompts[i] ?? ''));
  };
  const switchMode = (next: HomeHeroMode) => {
    if (next === mode) return;
    // An example belongs to its mode; typed text is the visitor's own.
    if (picked !== null) setValue('');
    setPicked(null);
    setTyping(0);
    setHolding(false);
    if (next === 'video') photo.clear();
    setMode(next);
  };

  return (
    <section className="relative isolate overflow-hidden">
      <div className="curvg-stage curvg-frame relative border-b">
        <span className="curvg-corner top-3 left-3" aria-hidden />
        <span className="curvg-corner top-3 right-3" aria-hidden />
        <div
          className="curvg-coordinate-grid pointer-events-none absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_75%_70%_at_62%_45%,black_30%,transparent_78%)] opacity-80"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute top-[12%] right-[-8%] -z-10 hidden aspect-square w-[46rem] rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--brand)_16%,transparent)_0%,transparent_62%)] lg:block"
          aria-hidden
        />
        <div className="grid grid-cols-1 gap-12 px-5 pt-10 pb-16 sm:px-10 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.06fr)] lg:items-center lg:gap-14 lg:pt-20 lg:pb-24 xl:gap-20">
          <div className="min-w-0">
            <p className="curvg-pill text-muted-foreground inline-flex max-w-full items-center gap-2 px-3.5 py-1.5 font-mono text-xs">
              <span
                className="bg-primary size-1.5 shrink-0 rounded-full"
                aria-hidden
              />
              <span className="truncate">{copy.eyebrow}</span>
            </p>
            <p
              aria-hidden
              className="curvg-heading mt-6 text-[clamp(2.5rem,4.4vw,3.75rem)] leading-[1.06] tracking-[-0.012em]"
            >
              <span className="block">{copy.titlePrefix}</span>
              <RotatingWord words={copy.titleWords} />
            </p>
            <h1 className="text-muted-foreground mt-5 max-w-[34rem] font-sans text-base leading-relaxed font-normal text-pretty sm:text-lg">
              {copy.lead}
            </h1>
            <div
              role="group"
              aria-label={copy.modesLabel}
              className="bg-muted/60 mt-8 inline-flex rounded-full border p-1"
            >
              {(['solve', 'video'] as const).map((entry) => {
                const Icon = entry === 'video' ? Clapperboard : Sigma;
                const on = entry === mode;
                return (
                  <button
                    key={entry}
                    type="button"
                    aria-pressed={on}
                    onClick={() => switchMode(entry)}
                    className={cn(
                      'inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-[color,background-color,box-shadow] duration-200',
                      on
                        ? 'bg-card text-foreground shadow-[0_1px_2px_rgba(29,35,33,0.08),0_4px_12px_-6px_rgba(29,35,33,0.22)]'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <Icon
                      className={cn('size-4', on && 'text-primary')}
                      aria-hidden
                    />
                    {copy.modes[entry]}
                  </button>
                );
              })}
            </div>
            <div className="mt-3">
              <PhotoTray
                state={photo.state}
                copy={copy.photo}
                onChoose={photo.choose}
                onClear={photo.clear}
                className="mb-2"
              />
              <Composer
                value={value}
                onChange={setValue}
                onSend={(question) =>
                  onSubmit(
                    question.trim(),
                    photo.state.status === 'read' ? 'photo' : 'input',
                    mode
                  )
                }
                onPhoto={video ? undefined : (file) => void photo.read(file)}
                photoLabel={copy.photo.button}
                busy={photo.state.status === 'reading'}
                onSendEmpty={() =>
                  onSubmit(promptText(prompts[typing] ?? ''), 'demo', mode)
                }
                placeholder={video ? copy.video.placeholder : copy.placeholder}
                sendLabel={copy.sendLabel}
                submitText={video ? copy.video.submit : copy.submit}
                footer={
                  <FreeNote
                    text={video ? copy.video.freeNote : copy.freeNote}
                  />
                }
                overlay={(active) => (
                  <PromptTypewriter
                    key={mode}
                    prompts={prompts}
                    active={active}
                    onIndexChange={setTyping}
                    onHoldChange={setHolding}
                  />
                )}
                onOverlayChange={setBoxIdle}
                large
              />
            </div>
            <div className="-mx-5 mt-4 flex [scrollbar-width:none] items-center gap-x-1.5 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:gap-y-2 sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden">
              <span className="text-muted-foreground mr-1.5 shrink-0 text-xs">
                {copy.tryLabel}
              </span>
              {examples.map((demo, i) => {
                const active = lit === i;
                return (
                  <button
                    key={demo.tag}
                    type="button"
                    aria-pressed={picked === i}
                    onClick={() => pick(i)}
                    className={cn(
                      'relative inline-flex h-8 shrink-0 items-center gap-1.5 overflow-hidden rounded-full border px-3 text-[13px] transition-[color,background-color,border-color,box-shadow] duration-200',
                      active
                        ? 'border-primary/35 bg-card text-foreground shadow-[0_1px_2px_rgba(29,35,33,0.06),0_4px_12px_-6px_rgba(29,35,33,0.18)]'
                        : 'bg-card/60 text-muted-foreground hover:border-primary/30 hover:text-foreground border-border/80'
                    )}
                  >
                    <span
                      className={cn(
                        'font-mono text-[11px] transition-colors',
                        active ? 'text-primary' : 'text-muted-foreground/70'
                      )}
                      aria-hidden
                    >
                      {demo.mark}
                    </span>
                    {demo.tag}
                    {active && picked === null && holding ? (
                      <span
                        key={`bar-${typing}`}
                        className="curvg-tab-progress bg-primary/55 absolute inset-x-3 bottom-0 h-px"
                        style={
                          {
                            '--curvg-tab-ms': `${HOLD_MS}ms`,
                          } as React.CSSProperties
                        }
                        aria-hidden
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
            <ul className="text-muted-foreground mt-7 flex flex-wrap gap-x-5 gap-y-2 font-mono text-xs tracking-[0.04em]">
              {(video ? copy.video.stats : copy.stats).map((stat) => (
                <li key={stat} className="inline-flex items-center gap-2">
                  <span className="bg-brand size-1 rounded-full" aria-hidden />
                  {stat}
                </li>
              ))}
            </ul>
          </div>

          {video ? (
            <VideoPreview
              items={films}
              index={shown}
              copy={copy.video.preview}
              onPick={pick}
            />
          ) : (
            <SolutionPreview
              items={demos}
              index={shown}
              copy={copy.preview}
              onPick={pick}
            />
          )}
        </div>
      </div>
    </section>
  );
}

/** Turns per visit: three rounds, then the first word stays. */
const ROUNDS = 3;
const WORD_MS = 2600;

/**
 * The title's last word. Words take turns (old one lifts out, new one rises
 * in), the box eases to each word's width so the centred line re-centres
 * smoothly, and a curve is drawn under every new word.
 */
function RotatingWord({ words }: { words: string[] }) {
  const [turn, setTurn] = useState(0);
  const [widths, setWidths] = useState<number[] | null>(null);
  const measure = useRef<HTMLSpanElement>(null);
  const index = turn % words.length;
  const previous = turn > 0 ? (turn - 1) % words.length : null;

  useIsoLayoutEffect(() => {
    const box = measure.current;
    if (!box) return;
    const read = () =>
      setWidths(
        Array.from(box.children, (child) => (child as HTMLElement).offsetWidth)
      );
    read();
    const observer = new ResizeObserver(read);
    observer.observe(box);
    return () => observer.disconnect();
  }, [words]);

  useEffect(() => {
    if (words.length < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (turn >= words.length * ROUNDS) return;
    const timer = window.setTimeout(() => setTurn((t) => t + 1), WORD_MS);
    return () => window.clearTimeout(timer);
  }, [turn, words.length]);

  return (
    <span
      className="text-primary relative inline-block text-left whitespace-nowrap transition-[width] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
      style={widths ? { width: widths[index] } : undefined}
    >
      <span
        ref={measure}
        className="pointer-events-none invisible absolute top-0 left-0 flex"
      >
        {words.map((word) => (
          <span key={word} className="whitespace-nowrap">
            {word}
          </span>
        ))}
      </span>
      {previous !== null && previous !== index ? (
        <span
          key={`out-${turn}`}
          className="curvg-word-out absolute top-0 left-0"
        >
          {words[previous]}
        </span>
      ) : null}
      <span
        key={`in-${turn}`}
        className={turn > 0 ? 'curvg-word-in inline-block' : 'inline-block'}
      >
        {words[index]}
      </span>
      <svg
        key={`line-${turn}`}
        className="curvg-underline-draw text-brand pointer-events-none absolute -bottom-[0.1em] left-0 h-[0.2em] w-full overflow-visible"
        viewBox="0 0 100 10"
        preserveAspectRatio="none"
        aria-hidden
      >
        <path
          d="M2 7 C 20 1.5, 34 2, 50 5.5 S 80 9.5, 98 3"
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </span>
  );
}

/**
 * "3 free problems a day · no sign-up": one line from sm up; on a phone
 * the two halves stack instead of breaking mid-phrase beside the button.
 */
function FreeNote({ text }: { text: string }) {
  const [first, ...rest] = text.split(' · ');
  if (!rest.length) return <>{text}</>;
  return (
    <>
      <span className="block sm:inline">{first}</span>
      <span className="hidden sm:inline"> · </span>
      <span className="block sm:inline">{rest.join(' · ')}</span>
    </>
  );
}
