import { useCallback, useRef, useState, type PointerEvent } from 'react';

import {
  findSpecialAngle,
  quadrant,
  referenceAngle,
  SPECIAL_ANGLES,
} from '@/lib/tools/unit-circle';
import { cn } from '@/lib/utils';
import { SolverMarkdown } from '@/components/solver/solver-markdown';

export type UnitCircleCopy = {
  ariaLabel: string;
  angle: string;
  quadrant: string;
  axis: string;
  reference: string;
  undefinedValue: string;
  dragHint: string;
};

/** Drawing units: the circle has radius R around (C, C). */
const SIZE = 640;
const C = SIZE / 2;
const R = 200;
/** Snap to a special angle within this many degrees. */
const SNAP = 4;

const BLUE = 'stroke-[#2f6fd0] dark:stroke-[#6fb2ff]';
const RED = 'stroke-[#c0412c] dark:stroke-[#ff9a86]';

/** Rounded so the server and the browser print the same attribute. */
const round = (v: number) => Math.round(v * 100) / 100;

function toXY(deg: number, r: number): [number, number] {
  const t = (deg * Math.PI) / 180;
  return [round(C + r * Math.cos(t)), round(C - r * Math.sin(t))];
}

function fmt(n: number): string {
  if (!Number.isFinite(n) || Math.abs(n) > 1e6) return '';
  const v = Math.abs(n) < 5e-5 ? 0 : n;
  return v.toFixed(4).replace(/\.?0+$/, '') || '0';
}

function anchorFor(deg: number): 'start' | 'middle' | 'end' {
  const c = Math.cos((deg * Math.PI) / 180);
  if (c > 0.3) return 'start';
  if (c < -0.3) return 'end';
  return 'middle';
}

/**
 * The unit circle with its 16 special angles (degrees, radians and
 * coordinates) and one angle the reader drags or sets with the slider.
 * Readouts show exact values at special angles, decimals elsewhere. Pure
 * SVG, so the server renders the full chart.
 */
export function UnitCircleChart({
  copy,
  initialDeg = 30,
  className,
}: {
  copy: UnitCircleCopy;
  initialDeg?: number;
  className?: string;
}) {
  const [deg, setDeg] = useState(initialDeg);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);

  const setFromPointer = useCallback((event: PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * SIZE - C;
    const y = C - ((event.clientY - box.top) / box.height) * SIZE;
    if (Math.hypot(x, y) < 12) return;
    let d = (Math.atan2(y, x) * 180) / Math.PI;
    if (d < 0) d += 360;
    const near = SPECIAL_ANGLES.map((a) => a.deg)
      .concat(360)
      .find((s) => Math.abs(s - d) <= SNAP);
    setDeg(near === undefined ? Math.round(d) : near % 360);
  }, []);

  const exact = findSpecialAngle(deg);
  const t = (deg * Math.PI) / 180;
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  const q = quadrant(deg);
  const [px, py] = toXY(deg, R);
  const arcEnd = toXY(deg, 34);
  const largeArc = deg > 180 ? 1 : 0;

  const value = (tex: string | undefined, n: number, isTan = false) =>
    exact
      ? tex === undefined
        ? copy.undefinedValue
        : `$${tex}$`
      : isTan && Math.abs(cos) < 1e-9
        ? copy.undefinedValue
        : `$${fmt(n)}$`;

  const rows = [
    {
      key: 'theta',
      label: '$\\theta$',
      value: exact
        ? `$${exact.deg}^\\circ = ${exact.rad}$`
        : `$${deg}^\\circ \\approx ${fmt(t)}$`,
    },
    { key: 'cos', label: '$\\cos\\theta$', value: value(exact?.cos, cos) },
    { key: 'sin', label: '$\\sin\\theta$', value: value(exact?.sin, sin) },
    {
      key: 'tan',
      label: '$\\tan\\theta$',
      value: value(exact?.tan, Math.tan(t), true),
    },
  ];

  return (
    <div
      className={cn(
        'grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]',
        className
      )}
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label={copy.ariaLabel}
        className="mx-auto w-full max-w-[640px] touch-none select-none"
        onPointerDown={(event) => {
          dragging.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          setFromPointer(event);
        }}
        onPointerMove={(event) => {
          if (dragging.current) setFromPointer(event);
        }}
        onPointerUp={() => {
          dragging.current = false;
        }}
        onPointerCancel={() => {
          dragging.current = false;
        }}
      >
        <g className="stroke-border" strokeWidth={1}>
          <line x1={C - R - 50} y1={C} x2={C + R + 50} y2={C} />
          <line x1={C} y1={C - R - 50} x2={C} y2={C + R + 50} />
        </g>
        {SPECIAL_ANGLES.map((a) => {
          const [x, y] = toXY(a.deg, R);
          return (
            <line
              key={`spoke-${a.deg}`}
              x1={C}
              y1={C}
              x2={x}
              y2={y}
              className="stroke-border"
              strokeDasharray="2 4"
              strokeWidth={1}
            />
          );
        })}
        <circle
          cx={C}
          cy={C}
          r={R}
          fill="none"
          className="stroke-foreground"
          strokeWidth={2}
        />
        {/* The live angle: arc, radius, cosine and sine legs. */}
        <path
          d={`M ${C + 34} ${C} A 34 34 0 ${largeArc} 0 ${arcEnd[0]} ${arcEnd[1]}`}
          fill="none"
          className="stroke-primary"
          strokeWidth={2}
        />
        <line
          x1={C}
          y1={C}
          x2={px}
          y2={py}
          className="stroke-foreground"
          strokeWidth={2.5}
        />
        <line
          x1={C}
          y1={C}
          x2={px}
          y2={C}
          className={BLUE}
          strokeWidth={5}
          strokeLinecap="round"
        />
        <line
          x1={px}
          y1={C}
          x2={px}
          y2={py}
          className={RED}
          strokeWidth={5}
          strokeLinecap="round"
        />
        {SPECIAL_ANGLES.map((a) => {
          const [x, y] = toXY(a.deg, R);
          const [cx, cy] = toXY(a.deg, R + 22);
          const [rx, ry] = toXY(a.deg, R - 30);
          const anchor = anchorFor(a.deg);
          const active = exact?.deg === a.deg;
          return (
            <g key={a.deg}>
              <circle
                cx={x}
                cy={y}
                r={active ? 6 : 4}
                className={active ? 'fill-primary' : 'fill-foreground'}
              />
              <text
                x={cx}
                y={cy}
                textAnchor={anchor}
                dominantBaseline="middle"
                className={cn(
                  'fill-foreground text-[13px] font-medium',
                  active && 'fill-primary'
                )}
              >
                ({a.cosText}, {a.sinText})
              </text>
              <text
                x={rx}
                y={ry}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-muted-foreground text-[11px]"
              >
                {a.deg}° · {a.radText}
              </text>
            </g>
          );
        })}
        <circle
          cx={px}
          cy={py}
          r={11}
          className="fill-primary stroke-background cursor-grab"
          strokeWidth={3}
        />
      </svg>
      <div className="bg-card rounded-2xl border p-4 lg:sticky lg:top-6">
        <dl className="grid gap-2.5">
          {rows.map((row) => (
            <div
              key={row.key}
              className="flex items-baseline justify-between gap-3 border-b pb-2 last:border-b-0 last:pb-0"
            >
              <dt className="text-muted-foreground text-sm">
                <SolverMarkdown source={row.label} className="[&_p]:my-0" />
              </dt>
              <dd className="text-right text-base font-medium">
                <SolverMarkdown source={row.value} className="[&_p]:my-0" />
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-muted-foreground mt-3 text-xs leading-relaxed">
          {q === 0
            ? copy.axis
            : `${copy.quadrant} ${['', 'I', 'II', 'III', 'IV'][q]}`}
          {q === 0 ? '' : ` · ${copy.reference} ${referenceAngle(deg)}°`}
        </p>
        <label className="mt-4 grid gap-1.5">
          <span className="text-muted-foreground text-xs font-medium">
            {copy.angle}: {deg}°
          </span>
          <input
            type="range"
            min={0}
            max={359}
            step={1}
            value={deg}
            onChange={(event) => setDeg(Number(event.target.value))}
            className="accent-primary w-full"
          />
        </label>
        <p className="text-muted-foreground mt-2 text-xs">{copy.dragHint}</p>
      </div>
    </div>
  );
}
