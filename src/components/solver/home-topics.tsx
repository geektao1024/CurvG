import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';

import { SectionHeading } from '@/components/section-heading';

export type TopicGlyph =
  | 'roots'
  | 'exp'
  | 'tangent'
  | 'area'
  | 'limit'
  | 'sine'
  | 'sequence'
  | 'bell';

export type HomeTopic = {
  glyph: TopicGlyph;
  /** The area's notation, set in mono above its name ("f′(x)"). */
  symbol: string;
  name: string;
  /** Example problems; each one is a button that solves it. */
  problems: string[];
};

/**
 * "What it solves": one card per area of school math, each with a small
 * drawing of the kind of graph it is about and two example problems that go
 * straight to the solver. Buttons, not links: /solve?q= runs a solve, so
 * crawlers must not follow it.
 */
export function HomeTopics({
  eyebrow,
  title,
  description,
  topics,
  onPick,
}: {
  eyebrow: string;
  title: string;
  description: string;
  topics: HomeTopic[];
  onPick: (problem: string) => void;
}) {
  return (
    <section id="topics" aria-labelledby="topics-title">
      <div className="curvg-stage curvg-frame curvg-section-spacing relative border-b">
        <SectionHeading
          id="topics-title"
          eyebrow={eyebrow}
          title={title}
          description={description}
        />
        <ul className="curvg-rail mt-10 gap-3 sm:grid sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
          {topics.map((topic, i) => (
            <li
              key={topic.name}
              className="bg-card hover:border-primary/30 flex flex-col rounded-2xl border p-2 transition-[border-color,box-shadow] duration-200 hover:shadow-[0_1px_2px_rgba(29,35,33,0.04),0_14px_32px_-24px_rgba(29,35,33,0.35)]"
            >
              <div className="bg-background/70 relative h-[84px] overflow-hidden rounded-xl border">
                <div
                  aria-hidden
                  className="curvg-coordinate-grid absolute inset-0 [background-size:14px_14px] opacity-70"
                />
                <Glyph kind={topic.glyph} />
                <span className="text-muted-foreground/70 absolute top-2 right-2.5 font-mono text-[10px]">
                  {String(i + 1).padStart(2, '0')}
                </span>
              </div>
              <p
                aria-hidden
                className="text-primary px-3 pt-4 font-mono text-[11px] tracking-[0.04em]"
              >
                {topic.symbol}
              </p>
              <h3 className="px-3 pt-1 text-[15px] font-semibold">
                {topic.name}
              </h3>
              <ul className="mx-3 mt-3 mb-1 flex flex-1 flex-col border-t">
                {topic.problems.map((problem) => (
                  <li
                    key={problem}
                    className="border-b border-dashed last:border-b-0"
                  >
                    <button
                      type="button"
                      onClick={() => onPick(problem)}
                      className="group text-foreground/75 hover:text-primary focus-visible:text-primary flex w-full items-start gap-2 py-2.5 text-left text-[13.5px] leading-snug text-pretty transition-colors outline-none"
                    >
                      <span className="min-w-0 flex-1">
                        <ProblemText text={problem} />
                      </span>
                      <ArrowRight
                        className="mt-0.5 size-3.5 shrink-0 opacity-40 transition-[opacity,transform] duration-200 group-hover:translate-x-0.5 group-hover:opacity-100 group-focus-visible:opacity-100"
                        aria-hidden
                      />
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/**
 * A problem as typed ("2^(x+1)", "(1 + 1/x)^x", "∫₀^π") with each power
 * set as a superscript. The button still sends the typed text.
 */
function ProblemText({ text: source }: { text: string }) {
  // Keep "d = 4" and "x + 1" on one line: a break never lands beside an
  // operator, only between words.
  const text = source.replace(/ ([=<>≤≥+−]) /g, '\u00a0$1\u00a0');
  const parts: ReactNode[] = [];
  const pattern = /\^(\([^()]*\)|[^\s()]+)/g;
  let last = 0;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const power = match[1].startsWith('(') ? match[1].slice(1, -1) : match[1];
    parts.push(
      <sup key={match.index} className="text-[0.72em]">
        {power}
      </sup>
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

/* Small drawings, 200×84, in the lab boards' colours. */

const W = 200;
const H = 84;
const BLUE = '#2f6fd0';
const AMBER = 'var(--brand)';

type Frame = { x: [number, number]; y: [number, number] };

const sx = (f: Frame, x: number) => ((x - f.x[0]) / (f.x[1] - f.x[0])) * W;
const sy = (f: Frame, y: number) => H - ((y - f.y[0]) / (f.y[1] - f.y[0])) * H;

function curve(
  f: Frame,
  fn: (x: number) => number,
  from = f.x[0],
  to = f.x[1],
  steps = 60
) {
  let d = '';
  for (let i = 0; i <= steps; i += 1) {
    const x = from + ((to - from) * i) / steps;
    const y = fn(x);
    if (!Number.isFinite(y)) continue;
    d += `${d ? 'L' : 'M'}${sx(f, x).toFixed(1)} ${sy(f, y).toFixed(1)}`;
  }
  return d;
}

function Axes({ f }: { f: Frame }) {
  return (
    <g stroke="var(--foreground)" strokeOpacity={0.28} strokeWidth={1}>
      {f.y[0] < 0 && f.y[1] > 0 ? (
        <line x1={0} x2={W} y1={sy(f, 0)} y2={sy(f, 0)} />
      ) : null}
      {f.x[0] < 0 && f.x[1] > 0 ? (
        <line x1={sx(f, 0)} x2={sx(f, 0)} y1={0} y2={H} />
      ) : null}
    </g>
  );
}

const line = {
  fill: 'none',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

function Dot({
  f,
  x,
  y,
  hollow,
  color = 'var(--foreground)',
}: {
  f: Frame;
  x: number;
  y: number;
  hollow?: boolean;
  color?: string;
}) {
  return (
    <circle
      cx={sx(f, x)}
      cy={sy(f, y)}
      r={3.2}
      fill={hollow ? 'var(--card)' : color}
      stroke={color}
      strokeWidth={1.6}
    />
  );
}

function Glyph({ kind }: { kind: TopicGlyph }) {
  let body: React.ReactNode;
  switch (kind) {
    case 'roots': {
      const f: Frame = { x: [-0.6, 4.6], y: [-1.6, 2.6] };
      const fn = (x: number) => 0.55 * (x - 1) * (x - 3);
      body = (
        <>
          <Axes f={f} />
          <path d={curve(f, fn)} stroke={BLUE} {...line} />
          <Dot f={f} x={1} y={0} color={AMBER} />
          <Dot f={f} x={3} y={0} color={AMBER} />
        </>
      );
      break;
    }
    case 'exp': {
      const f: Frame = { x: [-2.2, 4.4], y: [-1.9, 3.6] };
      body = (
        <>
          <Axes f={f} />
          <path
            d={curve(f, (x) => x, -2, 3.6)}
            stroke="var(--foreground)"
            strokeOpacity={0.3}
            strokeDasharray="3 4"
            {...line}
            strokeWidth={1.2}
          />
          <path
            d={curve(f, (x) => 2 ** x, -2.2, 1.85)}
            stroke={BLUE}
            {...line}
          />
          <path
            d={curve(f, (x) => Math.log2(x), 0.28, 4.4)}
            stroke={AMBER}
            {...line}
          />
        </>
      );
      break;
    }
    case 'tangent': {
      const f: Frame = { x: [-2.4, 2.4], y: [-2.8, 2.8] };
      const fn = (x: number) => x ** 3 / 2 - 1.5 * x;
      const a = 1.5;
      const slope = 1.5 * a * a - 1.5;
      body = (
        <>
          <Axes f={f} />
          <path d={curve(f, fn)} stroke={BLUE} {...line} />
          <path
            d={curve(f, (x) => fn(a) + slope * (x - a), 0.2, 2.4)}
            stroke={AMBER}
            {...line}
          />
          <Dot f={f} x={a} y={fn(a)} />
        </>
      );
      break;
    }
    case 'area': {
      const f: Frame = { x: [-0.5, 3.4], y: [-0.6, 3.2] };
      const fn = (x: number) => (x * x) / 3;
      const fill = `${curve(f, fn, 0, 2.6)}L${sx(f, 2.6)} ${sy(f, 0)}L${sx(f, 0)} ${sy(f, 0)}Z`;
      body = (
        <>
          <path d={fill} fill={AMBER} fillOpacity={0.24} />
          <Axes f={f} />
          <path d={curve(f, fn, -0.5, 3.1)} stroke={BLUE} {...line} />
        </>
      );
      break;
    }
    case 'limit': {
      const f: Frame = { x: [-4.2, 4.2], y: [-0.6, 1.4] };
      const fn = (x: number) => (x === 0 ? Number.NaN : Math.sin(x) / x);
      body = (
        <>
          <Axes f={f} />
          <line
            x1={0}
            x2={sx(f, 0)}
            y1={sy(f, 1)}
            y2={sy(f, 1)}
            stroke="var(--foreground)"
            strokeOpacity={0.3}
            strokeDasharray="3 4"
          />
          <path d={curve(f, fn, -4.2, -0.04, 50)} stroke={BLUE} {...line} />
          <path d={curve(f, fn, 0.04, 4.2, 50)} stroke={BLUE} {...line} />
          <Dot f={f} x={0} y={1} hollow color={AMBER} />
        </>
      );
      break;
    }
    case 'sine': {
      const f: Frame = { x: [-0.3, 7], y: [-1.5, 1.5] };
      const fn = (x: number) => Math.sin(1.4 * x);
      body = (
        <>
          <Axes f={f} />
          <path d={curve(f, fn, -0.3, 7, 80)} stroke={BLUE} {...line} />
          <path
            d={curve(f, (x) => 0.6 * Math.cos(1.4 * x), -0.3, 7, 80)}
            stroke={AMBER}
            {...line}
            strokeDasharray="4 4"
          />
          <Dot f={f} x={Math.PI / 2.8} y={1} />
        </>
      );
      break;
    }
    case 'sequence': {
      const f: Frame = { x: [0, 8], y: [0, 8] };
      const terms = Array.from({ length: 7 }, (_, i) => ({
        x: i + 1,
        y: 0.9 + i * 1.05,
      }));
      body = (
        <>
          {terms.map((t) => (
            <rect
              key={t.x}
              x={sx(f, t.x) - 5}
              y={sy(f, t.y)}
              width={10}
              height={H - sy(f, t.y)}
              rx={2}
              fill={AMBER}
              fillOpacity={0.22}
            />
          ))}
          <path
            d={terms
              .map(
                (t, i) =>
                  `${i ? 'L' : 'M'}${sx(f, t.x).toFixed(1)} ${sy(f, t.y).toFixed(1)}`
              )
              .join('')}
            stroke={BLUE}
            {...line}
            strokeWidth={1.4}
            strokeDasharray="3 3"
          />
          {terms.map((t) => (
            <Dot key={t.x} f={f} x={t.x} y={t.y} color={BLUE} />
          ))}
        </>
      );
      break;
    }
    case 'bell': {
      const f: Frame = { x: [-3.4, 3.4], y: [-0.03, 0.47] };
      const fn = (x: number) => Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI);
      const bars = [-2, -1, 0, 1, 2];
      body = (
        <>
          {bars.map((b) => (
            <rect
              key={b}
              x={sx(f, b - 0.45)}
              y={sy(f, fn(b) * 0.96)}
              width={sx(f, 0.9) - sx(f, 0)}
              height={sy(f, 0) - sy(f, fn(b) * 0.96)}
              rx={2}
              fill={AMBER}
              fillOpacity={0.24}
            />
          ))}
          <Axes f={f} />
          <path d={curve(f, fn)} stroke={BLUE} {...line} />
        </>
      );
      break;
    }
  }
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid meet"
      className="absolute inset-0 h-full w-full overflow-visible p-2"
    >
      {body}
    </svg>
  );
}
