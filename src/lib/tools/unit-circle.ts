/**
 * The 16 special angles of the unit circle with exact values, for the
 * /unit-circle chart and table (docs/SOLVER_SITE_ARCHITECTURE.md §5.4).
 * `tests/unit-circle.test.ts` checks every exact value against Math.cos/sin.
 */

export type SpecialAngle = {
  deg: number;
  /** TeX, e.g. `\frac{\pi}{6}`. */
  rad: string;
  /** Plain text for the drawing, e.g. `π/6`. */
  radText: string;
  cos: string;
  sin: string;
  /** TeX; `undefined` where cos θ = 0. */
  tan?: string;
  cosText: string;
  sinText: string;
};

const H = '\\frac{1}{2}';
const R2 = '\\frac{\\sqrt{2}}{2}';
const R3 = '\\frac{\\sqrt{3}}{2}';
const neg = (tex: string) => (tex === '0' ? '0' : `-${tex}`);
const negText = (text: string) => (text === '0' ? '0' : `−${text}`);

/** cos/sin of the first-quadrant reference angles 0°, 30°, 45°, 60°, 90°. */
const BASE: Record<
  number,
  { c: string; s: string; ct: string; st: string; t?: string }
> = {
  0: { c: '1', s: '0', ct: '1', st: '0', t: '0' },
  30: { c: R3, s: H, ct: '√3/2', st: '1/2', t: '\\frac{\\sqrt{3}}{3}' },
  45: { c: R2, s: R2, ct: '√2/2', st: '√2/2', t: '1' },
  60: { c: H, s: R3, ct: '1/2', st: '√3/2', t: '\\sqrt{3}' },
  90: { c: '0', s: '1', ct: '0', st: '1' },
};

const RAD: Record<number, [string, string]> = {
  0: ['0', '0'],
  30: ['\\frac{\\pi}{6}', 'π/6'],
  45: ['\\frac{\\pi}{4}', 'π/4'],
  60: ['\\frac{\\pi}{3}', 'π/3'],
  90: ['\\frac{\\pi}{2}', 'π/2'],
  120: ['\\frac{2\\pi}{3}', '2π/3'],
  135: ['\\frac{3\\pi}{4}', '3π/4'],
  150: ['\\frac{5\\pi}{6}', '5π/6'],
  180: ['\\pi', 'π'],
  210: ['\\frac{7\\pi}{6}', '7π/6'],
  225: ['\\frac{5\\pi}{4}', '5π/4'],
  240: ['\\frac{4\\pi}{3}', '4π/3'],
  270: ['\\frac{3\\pi}{2}', '3π/2'],
  300: ['\\frac{5\\pi}{3}', '5π/3'],
  315: ['\\frac{7\\pi}{4}', '7π/4'],
  330: ['\\frac{11\\pi}{6}', '11π/6'],
};

export const SPECIAL_DEGREES = [
  0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330,
] as const;

function special(deg: number): SpecialAngle {
  const quadrant = Math.floor(deg / 90);
  const r =
    deg % 90 === 0
      ? deg % 180 === 0
        ? 0
        : 90
      : [deg, 180 - deg, deg - 180, 360 - deg][quadrant];
  const base = BASE[r];
  const cosNeg = deg > 90 && deg < 270;
  const sinNeg = deg > 180;
  const cos = cosNeg ? neg(base.c) : base.c;
  const sin = sinNeg ? neg(base.s) : base.s;
  const tanNeg = cosNeg !== sinNeg;
  const tan = base.t === undefined ? undefined : tanNeg ? neg(base.t) : base.t;
  return {
    deg,
    rad: RAD[deg][0],
    radText: RAD[deg][1],
    cos,
    sin,
    tan,
    cosText: cosNeg ? negText(base.ct) : base.ct,
    sinText: sinNeg ? negText(base.st) : base.st,
  };
}

export const SPECIAL_ANGLES: SpecialAngle[] = SPECIAL_DEGREES.map(special);

export function findSpecialAngle(deg: number): SpecialAngle | undefined {
  const d = ((Math.round(deg) % 360) + 360) % 360;
  return SPECIAL_ANGLES.find((a) => a.deg === d);
}

/** Quadrant 1–4, or 0 on an axis. */
export function quadrant(deg: number): 0 | 1 | 2 | 3 | 4 {
  const d = ((deg % 360) + 360) % 360;
  if (d % 90 === 0) return 0;
  return (Math.floor(d / 90) + 1) as 1 | 2 | 3 | 4;
}

/** The acute angle to the x-axis. */
export function referenceAngle(deg: number): number {
  const d = ((deg % 360) + 360) % 360;
  if (d <= 90) return d;
  if (d <= 180) return 180 - d;
  if (d <= 270) return d - 180;
  return 360 - d;
}
