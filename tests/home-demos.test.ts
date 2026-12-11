import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { compileBoard, evaluateBoard } from '../src/lib/board/evaluate';
import {
  homeHeroDemos,
  homeWorkedExample,
  timelineValues,
  type HomeDemo,
} from '../src/lib/solver/home-demos';

/** Every board compiles and evaluates along its whole timeline. */
function playThrough(demo: HomeDemo) {
  const board = compileBoard(demo.board);
  for (let at = 0; at <= demo.timeline.end; at += 50) {
    const values = timelineValues(demo.timeline, at) ?? {};
    const frame = evaluateBoard(board, values);
    assert.ok(frame.shapes.length > 0);
  }
  assert.equal(timelineValues(demo.timeline, demo.timeline.end), undefined);
  assert.ok(evaluateBoard(board, {}).shapes.length > 0);
}

describe('home demos', () => {
  it('hero boards play through', () => {
    const demos = homeHeroDemos();
    assert.equal(demos.length, 5);
    demos.forEach(playThrough);
  });

  it('worked example plays through', () => {
    playThrough(homeWorkedExample());
    assert.equal(homeWorkedExample().timeline.stepsAt.length, 3);
  });

  it('params ease from 0 to 1 and flip at a point in time', () => {
    const values = timelineValues(
      {
        params: { a: [0, 100], b: [50, 50] },
        stepsAt: [],
        answerAt: 0,
        end: 200,
      },
      49
    );
    assert.ok(values && values.a > 0 && values.a < 1 && values.b === 0);
    assert.equal(
      timelineValues(
        { params: { b: [50, 50] }, stepsAt: [], answerAt: 0, end: 200 },
        50
      )?.b,
      1
    );
  });

  // The "checked" lines in messages/*.json (home.solve.demo_N_check,
  // home.solve.example_check) quote these numbers.
  it('checked numbers in the copy hold', () => {
    let area = 0;
    const n = 100000;
    for (let i = 0; i < n; i += 1) {
      const x = ((i + 0.5) * 2) / n;
      area += ((2 * x - x * x) * 2) / n;
    }
    assert.equal(area.toFixed(5), '1.33333');

    const f = (x: number) => x ** 3 * Math.sin(x);
    const h = 1e-5;
    assert.equal(((f(1 + h) - f(1 - h)) / (2 * h)).toFixed(5), '3.06472');

    assert.equal((Math.sin(0.003) / 0.001).toFixed(7), '2.9999955');

    const g = (x: number) => x ** 3 - 3 * x;
    let max = -Infinity;
    let min = Infinity;
    for (let i = 0; i <= 20000; i += 1) {
      max = Math.max(max, g(-2 + (2 * i) / 20000));
      min = Math.min(min, g((2 * i) / 20000));
    }
    assert.equal(max.toFixed(5), '2.00000');
    assert.equal(min.toFixed(5), '-2.00000');
  });
});
