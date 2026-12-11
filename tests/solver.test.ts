import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  parseSolverBlock,
  splitSolverText,
  type SolverAnswer,
  type SolverCheck,
} from '../src/lib/solver/answer';
import { scanRoots, verifySolverAnswer } from '../src/lib/solver/check';
import {
  compileSolverExpr,
  evalConstant,
  normalizeSolverExpr,
} from '../src/lib/solver/expr';
import { buildSolveBoard } from '../src/lib/solver/graph';

const verify = (answer: SolverAnswer, check: SolverCheck) =>
  verifySolverAnswer(answer, check).status;

describe('solver expressions', () => {
  it('normalizes common slips without breaking identifiers', () => {
    assert.equal(normalizeSolverExpr('2x^2 - 3x'), '2*x^2 - 3*x');
    assert.equal(normalizeSolverExpr('(x+1)(x-1)'), '(x+1)*(x-1)');
    assert.equal(normalizeSolverExpr('x**3'), 'x^3');
    assert.equal(normalizeSolverExpr('log10(x)'), 'log10(x)');
    assert.equal(normalizeSolverExpr('atan2(y, x)'), 'atan2(y, x)');
    assert.equal(normalizeSolverExpr('1.5e-3 + 2'), '1.5e-3 + 2');
    assert.equal(normalizeSolverExpr('x(x+1)'), 'x*(x+1)');
    assert.equal(normalizeSolverExpr('√(x+3)'), 'sqrt(x+3)');
    assert.equal(normalizeSolverExpr('2π'), '2*pi');
  });

  it('evaluates extras and constants', () => {
    assert.ok(Math.abs(compileSolverExpr('sec(0)').at({}) - 1) < 1e-12);
    assert.ok(Math.abs(evalConstant('pi/3') - Math.PI / 3) < 1e-12);
    assert.equal(evalConstant('inf'), Infinity);
    assert.ok(Number.isNaN(evalConstant('x+1')));
    assert.ok(Number.isNaN(compileSolverExpr('ln(x)').at({ x: -1 })));
    assert.throws(() => compileSolverExpr('log(x)'));
  });
});

describe('solver stream splitting', () => {
  const text =
    '### Step 1\nFactor.\n### Final Answer\n$$x=2$$\n\n<<<CURVG\n{"title":"T","answer":{"kind":"set","values":[2]}}\nCURVG>>>';

  it('separates display text from the block', () => {
    const { display, block } = splitSolverText(text);
    assert.ok(display.endsWith('$$x=2$$'));
    assert.ok(block?.startsWith('{'));
    assert.deepEqual(parseSolverBlock(block)?.answer, {
      kind: 'set',
      values: [2],
    });
  });

  it('holds back a partial marker while streaming', () => {
    assert.equal(splitSolverText('Final $$x$$\n<<<CU').display, 'Final $$x$$');
    assert.equal(splitSolverText('Final\n<<<CURVG\n{"ti').display, 'Final');
  });

  it('keeps the answer when the graph is malformed', () => {
    const parsed = parseSolverBlock(
      '```json\n{"title":"T","answer":{"kind":"number","value":"4/3"},"graph":{"functions":[]}}\n```'
    );
    assert.equal(parsed?.answer.kind, 'number');
    assert.equal(parsed?.graph, undefined);
  });

  it('rejects a block without an answer', () => {
    assert.equal(parseSolverBlock('{"title":"T"}'), undefined);
    assert.equal(parseSolverBlock('not json'), undefined);
  });
  it('repairs single-backslash LaTeX inside the block', () => {
    const parsed = parseSolverBlock(
      String.raw`{"title":"T","readAs":"\int \frac{2x}{x^2+1} \, dx \theta","answer":{"kind":"number","value":1}}`
    );
    assert.equal(
      parsed?.readAs,
      String.raw`\int \frac{2x}{x^2+1} \, dx \theta`
    );
    const kept = parseSolverBlock(
      String.raw`{"title":"a\"b","readAs":"\\pi","answer":{"kind":"number","value":1}}`
    );
    assert.equal(kept?.title, 'a"b');
    assert.equal(kept?.readAs, String.raw`\pi`);
  });
});

describe('solver verification', () => {
  it('checks roots, including completeness', () => {
    const check: SolverCheck = { type: 'roots', expr: 'x^2-5*x+6', var: 'x' };
    assert.equal(verify({ kind: 'set', values: [2, 3] }, check), 'verified');
    assert.equal(verify({ kind: 'set', values: [2] }, check), 'failed');
    assert.equal(verify({ kind: 'set', values: [2, 4] }, check), 'failed');
    assert.equal(
      verify(
        { kind: 'set', values: [] },
        { type: 'roots', expr: 'x^2+1', var: 'x' }
      ),
      'verified'
    );
    // Double root.
    assert.equal(
      verify(
        { kind: 'set', values: [2] },
        { type: 'roots', expr: 'x^2-4*x+4', var: 'x' }
      ),
      'verified'
    );
  });

  it('checks trig equations on an interval and ignores poles', () => {
    const check: SolverCheck = {
      type: 'roots',
      expr: '2*sin(x)-1',
      var: 'x',
      interval: [0, '2*pi'],
    };
    assert.equal(
      verify({ kind: 'set', values: ['pi/6', '5*pi/6'] }, check),
      'verified'
    );
    assert.equal(verify({ kind: 'set', values: ['pi/6'] }, check), 'failed');
    assert.deepEqual(
      scanRoots((x) => 1 / (x - 1), -5, 5),
      []
    );
  });

  it('checks derivatives, integrals and antiderivatives', () => {
    assert.equal(
      verify(
        { kind: 'expr', var: 'x', expr: '3*x^2*sin(x)+x^3*cos(x)' },
        { type: 'derivative', of: 'x^3*sin(x)', var: 'x' }
      ),
      'verified'
    );
    assert.equal(
      verify(
        { kind: 'expr', var: 'x', expr: '3*x^2*sin(x)' },
        { type: 'derivative', of: 'x^3*sin(x)', var: 'x' }
      ),
      'failed'
    );
    assert.equal(
      verify(
        { kind: 'number', value: '4/3' },
        { type: 'integral', of: '2*x-x^2', var: 'x', from: 0, to: 2 }
      ),
      'verified'
    );
    assert.equal(
      verify(
        { kind: 'antiderivative', var: 'x', expr: 'x*ln(x)-x' },
        { type: 'integral', of: 'ln(x)', var: 'x' }
      ),
      'verified'
    );
    assert.equal(
      verify(
        { kind: 'number', value: 2 },
        { type: 'integral', of: '1/x', var: 'x', from: -1, to: 1 }
      ),
      'unchecked'
    );
  });

  it('checks limits, tangents, critical points, systems and values', () => {
    assert.equal(
      verify(
        { kind: 'number', value: 1 },
        { type: 'limit', of: 'sin(x)/x', var: 'x', at: 0, side: 'both' }
      ),
      'verified'
    );
    assert.equal(
      verify(
        { kind: 'number', value: 'e' },
        { type: 'limit', of: '(1+1/x)^x', var: 'x', at: 'inf', side: 'both' }
      ),
      'verified'
    );
    assert.equal(
      verify(
        { kind: 'expr', var: 'x', expr: '2*x-1' },
        { type: 'tangent', of: 'x^2', var: 'x', at: 1 }
      ),
      'verified'
    );
    assert.equal(
      verify(
        { kind: 'set', values: [-1, 1] },
        { type: 'critical', of: 'x^3-3*x', var: 'x' }
      ),
      'verified'
    );
    assert.equal(
      verify(
        { kind: 'vars', values: { x: 2, y: -3 } },
        { type: 'critical', of: 'x^2-4*x+1', var: 'x' }
      ),
      'verified'
    );
    assert.equal(
      verify(
        { kind: 'vars', values: { x: 2, y: -2 } },
        { type: 'critical', of: 'x^2-4*x+1', var: 'x' }
      ),
      'failed'
    );
    assert.equal(
      verify(
        { kind: 'vars', values: { x: 3, y: 1 } },
        { type: 'system', exprs: ['2*x+y-7', 'x-y-2'] }
      ),
      'verified'
    );
    assert.equal(
      verify(
        { kind: 'number', value: 3 },
        { type: 'value', expr: 'ln(8)/ln(2)' }
      ),
      'verified'
    );
    assert.equal(
      verifySolverAnswer({ kind: 'none' }, undefined).status,
      'unchecked'
    );
  });
  it('checks maximum and minimum values', () => {
    const profit = '-2*x^2+12*x-5';
    assert.equal(
      verify(
        { kind: 'number', value: 13 },
        { type: 'extremum', of: profit, var: 'x', kind: 'max' }
      ),
      'verified'
    );
    assert.equal(
      verify(
        { kind: 'number', value: 3 },
        { type: 'extremum', of: profit, var: 'x', kind: 'max' }
      ),
      'failed'
    );
    // Closed interval: the endpoint wins.
    assert.equal(
      verify(
        { kind: 'number', value: 9 },
        {
          type: 'extremum',
          of: 'x^2',
          var: 'x',
          kind: 'max',
          interval: [-1, 3],
        }
      ),
      'verified'
    );
  });
  it('checks inverses, rates and accumulated amounts', () => {
    assert.equal(
      verify(
        { kind: 'expr', var: 'x', expr: '(x-1)^2+2' },
        { type: 'inverse', of: 'sqrt(x-2)+1', var: 'x' }
      ),
      'verified'
    );
    assert.equal(
      verify(
        { kind: 'expr', var: 'x', expr: '(x+1)^2+2' },
        { type: 'inverse', of: 'sqrt(x-2)+1', var: 'x' }
      ),
      'failed'
    );
    assert.equal(
      verify(
        { kind: 'number', value: '1/e' },
        { type: 'derivative', of: 't^2*exp(-t)', var: 't', at: 1 }
      ),
      'verified'
    );
    assert.equal(
      verify(
        { kind: 'number', value: '250-200*e^(-1)' },
        {
          type: 'integral',
          of: '20*exp(-0.1*t)',
          var: 't',
          from: 0,
          to: 10,
          plus: 50,
        }
      ),
      'verified'
    );
    // A speed against a signed rate: not a failure, not a pass.
    assert.equal(
      verify(
        { kind: 'number', value: '5/6' },
        { type: 'value', expr: '-5*2/12' }
      ),
      'unchecked'
    );
    // Real cube roots: x^(2/3) is defined for negative x.
    assert.equal(
      verify(
        { kind: 'number', value: -6 },
        {
          type: 'extremum',
          of: 'x^(2/3)*(x-5)',
          var: 'x',
          kind: 'min',
          interval: [-1, 4],
        }
      ),
      'verified'
    );
  });
  it('does not raise false alarms', () => {
    // Underflow far from the origin must not look like critical points.
    assert.equal(
      verify(
        { kind: 'set', values: ['-sqrt(2)/2', 'sqrt(2)/2'] },
        { type: 'critical', of: 'x*exp(-x^2)', var: 'x' }
      ),
      'verified'
    );
    // A check that restates the answer proves nothing.
    assert.equal(
      verify(
        { kind: 'expr', var: 't', expr: '3*t^2-4*t+3' },
        { type: 'derivative', of: '3*t^2 - 4*t + 3', var: 't' }
      ),
      'unchecked'
    );
    // Context limits the solutions (a positive integer).
    assert.equal(
      verify(
        { kind: 'number', value: 11 },
        { type: 'roots', expr: 'x*(x+2)-143', var: 'x', interval: [0, 1000] }
      ),
      'verified'
    );
  });
});

describe('solver graph', () => {
  it('plots limits with LaTeX labels and functions of t', () => {
    assert.ok(
      buildSolveBoard({
        functions: [{ expr: 'sin(5*x)/x', label: 'y = \\frac{\\sin 5x}{x}' }],
        points: [{ x: 0, y: 5, label: '(0, 5)' }],
        x: [-2, 2],
      })
    );
    assert.ok(
      buildSolveBoard({
        functions: [{ expr: 't^2*exp(-t)', label: 'C(t) = t^2 e^{-t}' }],
        points: [],
        x: [0, 4],
      })
    );
  });
  it('builds a board with points and a readable window', () => {
    const spec = buildSolveBoard({
      functions: [{ expr: 'x^2-5*x+6', label: 'y = x^2 - 5x + 6' }],
      points: [
        { x: 2, y: 0, label: '(2, 0)' },
        { x: 3, y: 0 },
      ],
      x: [-1, 6],
    });
    assert.ok(spec);
    assert.deepEqual(spec.view.x, [-1, 6]);
    assert.ok(spec.view.y[0] < 0 && spec.view.y[1] > 0);
    assert.equal(spec.objects.filter((o) => o.type === 'point').length, 2);
  });

  it('shades between two curves and defines helper functions', () => {
    const spec = buildSolveBoard({
      functions: [{ expr: '2*x' }, { expr: 'x^2' }, { expr: 'sec(x)' }],
      points: [],
      shade: { fn: 0, fn2: 1, from: 0, to: 2 },
      x: [-1, 3],
    });
    assert.ok(spec);
    assert.ok(spec.objects.some((o) => o.type === 'polygon'));
    assert.ok(spec.functions.some((f) => f.id === 'sec'));
  });

  it('returns nothing for unusable input', () => {
    assert.equal(
      buildSolveBoard({ functions: [{ expr: 'x*y' }], points: [] }),
      undefined
    );
  });
});
