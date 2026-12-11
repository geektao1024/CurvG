import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CALCULATORS, calculatorsHubCopy } from '../src/content/calculators';
import { parseBoardSpec } from '../src/lib/board/spec';
import { texToExpr } from '../src/lib/practice/generate';
import { solverGraphSchema } from '../src/lib/solver/answer';
import { evalConstant } from '../src/lib/solver/expr';
import { buildSolveBoard } from '../src/lib/solver/graph';
import { parseEquation } from '../src/lib/tools/equation-parse';
import { calculatorExample } from '../src/lib/tools/examples';
import { graphableExpr, stripFunctionPrefix } from '../src/lib/tools/graphing';
import { solveLinearSystem } from '../src/lib/tools/linear-system';
import { solveQuadratic } from '../src/lib/tools/quadratic';
import { parseQ, tex } from '../src/lib/tools/rational';
import {
  findSpecialAngle,
  quadrant,
  referenceAngle,
  SPECIAL_ANGLES,
} from '../src/lib/tools/unit-circle';

const num = (t: string) => evalConstant(texToExpr(t) ?? 'NaN');
const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;

describe('unit circle', () => {
  it('has the 16 special angles with exact values that match cos, sin, tan', () => {
    assert.equal(SPECIAL_ANGLES.length, 16);
    for (const a of SPECIAL_ANGLES) {
      const t = (a.deg * Math.PI) / 180;
      assert.ok(close(num(a.rad), t), `${a.deg} rad`);
      assert.ok(close(num(a.cos), Math.cos(t)), `${a.deg} cos ${a.cos}`);
      assert.ok(close(num(a.sin), Math.sin(t)), `${a.deg} sin ${a.sin}`);
      if (a.tan === undefined)
        assert.ok(Math.abs(Math.cos(t)) < 1e-12, `${a.deg} tan`);
      else assert.ok(close(num(a.tan), Math.tan(t)), `${a.deg} tan ${a.tan}`);
    }
  });

  it('finds quadrants and reference angles', () => {
    assert.equal(findSpecialAngle(390)?.deg, 30);
    assert.equal(findSpecialAngle(-30)?.deg, 330);
    assert.equal(quadrant(135), 2);
    assert.equal(quadrant(270), 0);
    assert.equal(referenceAngle(225), 45);
    assert.equal(referenceAngle(300), 60);
  });
});

describe('rational and parsing', () => {
  it('reads integers, decimals and fractions exactly', () => {
    assert.equal(tex(parseQ('0.25')!), '\\frac{1}{4}');
    assert.equal(tex(parseQ('-6/8')!), '-\\frac{3}{4}');
    assert.equal(parseQ('abc'), undefined);
  });

  it('moves every term to one side', () => {
    const t = parseEquation('2x^2 - 3x = 5');
    assert.equal(tex(t.get('x^2')!), '2');
    assert.equal(tex(t.get('x')!), '-3');
    assert.equal(tex(t.get('')!), '-5');
    assert.throws(() => parseEquation('2x + = 3'));
    assert.throws(() => parseEquation('x y = 3'));
  });
});

describe('quadratic solver', () => {
  const solve = (s: string) => {
    const r = solveQuadratic(s);
    assert.ok(r.ok, s);
    return r.ok ? r.solution : undefined!;
  };

  it('finds rational roots and the factored form', () => {
    const s = solve('2x^2 - 3x - 5 = 0');
    assert.equal(s.kind, 'two-rational');
    assert.deepEqual(s.roots.sort(), ['-1', '\\frac{5}{2}']);
    assert.ok(s.steps.some((step) => step.body.includes('(2x - 5)(x + 1)')));
  });

  it('simplifies radicals', () => {
    const s = solve('x^2 - 4x + 1 = 0');
    assert.equal(s.kind, 'two-irrational');
    assert.deepEqual(s.roots, ['2 + \\sqrt{3}', '2 - \\sqrt{3}']);
    for (const r of s.realRoots) assert.ok(close(r * r - 4 * r + 1, 0));
  });

  it('handles repeated, complex, fractional and linear cases', () => {
    assert.deepEqual(solve('x^2 + 6x + 9 = 0').roots, ['-3']);
    const c = solve('x^2 + 2x + 5 = 0');
    assert.equal(c.kind, 'complex');
    assert.deepEqual(c.roots, ['-1 + 2\\,i', '-1 - 2\\,i']);
    assert.deepEqual(solve('0.5x^2 = 2').realRoots.sort(), [-2, 2]);
    assert.equal(solve('3x + 6 = 0').kind, 'linear');
  });

  it('builds a valid graph', () => {
    const s = solve('x^2 - 5x + 6 = 0');
    assert.ok(s.graph);
    assert.doesNotThrow(() => parseBoardSpec(s.graph));
  });

  it('rejects what it cannot read', () => {
    assert.equal(solveQuadratic('x^3 = 1').ok, false);
    assert.equal(solveQuadratic('x + y = 1').ok, false);
  });
});

describe('linear system solver', () => {
  it('solves 2×2 and 3×3 systems exactly', () => {
    const two = solveLinearSystem(['2x + 3y = 7', 'x - y = 1']);
    assert.ok(two.ok);
    if (!two.ok) return;
    assert.equal(two.solution.kind, 'unique');
    assert.deepEqual(two.solution.values.map(tex), ['2', '1']);
    assert.doesNotThrow(() => parseBoardSpec(two.solution.graph));

    const three = solveLinearSystem([
      'x + y + z = 6',
      '2x - y + z = 3',
      'x + 2y - z = 2',
    ]);
    assert.ok(three.ok);
    if (!three.ok) return;
    assert.deepEqual(three.solution.values.map(tex), ['1', '2', '3']);
  });

  it('tells no solution from infinitely many', () => {
    const none = solveLinearSystem(['x + y = 1', '2x + 2y = 5']);
    assert.ok(none.ok && none.solution.kind === 'none');
    const many = solveLinearSystem(['x + y = 1', '2x + 2y = 2']);
    assert.ok(many.ok && many.solution.kind === 'infinite');
  });

  it('keeps fractions exact', () => {
    const r = solveLinearSystem(['x/2 + y = 1', '3x - y = 1/2']);
    assert.ok(r.ok);
    if (!r.ok) return;
    assert.deepEqual(r.solution.values.map(tex), [
      '\\frac{3}{7}',
      '\\frac{11}{14}',
    ]);
  });
});

describe('graphing calculator input', () => {
  it('strips y = and f(x) = and reads log as base 10', () => {
    assert.equal(stripFunctionPrefix('y = x^2'), 'x^2');
    assert.equal(stripFunctionPrefix('f(x)= sin(x)'), 'sin(x)');
    assert.equal(graphableExpr('y = log(x)'), 'log10(x)');
    assert.equal(graphableExpr('sin(pi*x/180)'), 'sin(pi*x/180)');
  });
  it('rejects other variables and empty rows', () => {
    assert.equal(graphableExpr('x + y'), undefined);
    assert.equal(graphableExpr(''), undefined);
    assert.equal(graphableExpr('sin(x'), undefined);
  });
  it('every function the FAQ lists can be graphed', () => {
    for (const fn of [
      'x^2',
      'sqrt(x)',
      'abs(x)',
      'exp(x)',
      'e^x',
      'ln(x)',
      'log(x)',
      'sin(x)',
      'cos(x)',
      'tan(x)',
      'sec(x)',
      'csc(x)',
      'cot(x)',
      'asin(x)',
      'arcsin(x)',
      'pi*x',
      'e*x',
    ]) {
      assert.ok(graphableExpr(fn), fn);
    }
  });
});

describe('calculator pages', () => {
  it('have unique slugs, full content and title room for the app name', () => {
    const slugs = new Set(CALCULATORS.map((c) => c.slug));
    assert.equal(slugs.size, CALCULATORS.length);
    for (const c of CALCULATORS) {
      assert.ok(c.metaTitle.length <= 60, c.slug);
      assert.ok(
        c.metaDescription.length >= 120 && c.metaDescription.length <= 160,
        `${c.slug} description ${c.metaDescription.length}`
      );
      assert.ok(c.faq.length >= 6, c.slug);
      assert.ok(c.how.length >= 3 && c.mistakes.length >= 3, c.slug);
      assert.equal(new Set(c.faq.map((f) => f.key)).size, c.faq.length, c.slug);
      if (c.kind === 'solver') assert.ok(c.solver?.more.length, c.slug);
    }
    assert.ok(calculatorsHubCopy().faq.length >= 4);
  });
  it('every solver calculator has a verified example whose graph draws', () => {
    for (const c of CALCULATORS.filter((c) => c.kind === 'solver')) {
      const example = calculatorExample(c.slug);
      assert.ok(example, c.slug);
      assert.equal(example.check.status, 'verified', c.slug);
      const graph = solverGraphSchema.parse(example.graph);
      assert.ok(buildSolveBoard(graph), c.slug);
    }
  });
  it('the quadratic and system examples on the pages solve', () => {
    for (const q of [
      '2x^2 - 3x - 5 = 0',
      'x^2 - 5x + 6 = 0',
      'x^2 + 2x + 5 = 0',
      '3x^2 = 2x + 4',
      '0.5x^2 + 1/3x - 2 = 0',
    ]) {
      assert.ok(solveQuadratic(q).ok, q);
    }
    const kinds = [
      ['2x + 3y = 7', 'x - y = 1'],
      ['3x - 2y = 4', 'x + 4y = 13'],
      ['x + y + z = 6', '2x - y + z = 3', 'x + 2y - z = 2'],
      ['x + 2y = 3', '2x + 4y = 5'],
    ].map((rows) => {
      const r = solveLinearSystem(rows);
      assert.ok(r.ok, rows.join('; '));
      return r.ok ? r.solution.kind : '';
    });
    assert.deepEqual(kinds, ['unique', 'unique', 'unique', 'none']);
  });
});
