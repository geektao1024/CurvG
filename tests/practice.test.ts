import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  practiceExamCopy,
  practiceHubCopy,
} from '../src/content/practice-tests';
import { allocateQuestions, PRACTICE_EXAMS } from '../src/lib/practice/exams';
import {
  verifyPracticeQuestion,
  type RawQuestion,
} from '../src/lib/practice/generate';
import {
  mixedSamplePracticeTest,
  samplePracticeTest,
} from '../src/lib/practice/samples';
import { titleWidth } from '../src/lib/seo';
import { repairLatexEscapes } from '../src/lib/solver/answer';
import { parsePhotoRead } from '../src/lib/solver/photo';

/** lim_{x→4} (√x − 2)/(x − 4) = 1/4, with the key on choice 0. */
function limitQuestion(overrides: Partial<RawQuestion> = {}): RawQuestion {
  return {
    q: 'Evaluate $\\lim_{x \\to 4} \\frac{\\sqrt{x}-2}{x-4}$.',
    kind: 'number',
    var: 'x',
    choices: [
      { tex: '$\\frac{1}{4}$', value: '1/4' },
      { tex: '$0$', value: 0 },
      { tex: '$\\frac{1}{8}$', value: '1/8' },
      { tex: '$\\frac{1}{2}$', value: '1/2' },
    ],
    correct: 0,
    check: { type: 'limit', of: '(sqrt(x)-2)/(x-4)', var: 'x', at: 4 },
    steps: 'Rationalize: the limit is 1/(√4 + 2) = 1/4.',
    ...overrides,
  };
}

describe('repairLatexEscapes', () => {
  const read = (json: string) =>
    (JSON.parse(repairLatexEscapes(json)) as { s: string }).s;

  it('keeps a newline before an ordinary word', () => {
    assert.equal(read('{"s":"a.\\nSubstitute x"}'), 'a.\nSubstitute x');
    assert.equal(read('{"s":"x\\nthen"}'), 'x\nthen');
  });

  it('keeps LaTeX commands, including the ones that start with n', () => {
    assert.equal(read('{"s":"\\neq 0"}'), '\\neq 0');
    assert.equal(read('{"s":"\\nu_1"}'), '\\nu_1');
    assert.equal(read('{"s":"\\frac{1}{2}"}'), '\\frac{1}{2}');
    assert.equal(read('{"s":"\\theta"}'), '\\theta');
  });
});

describe('parsePhotoRead', () => {
  it('reads fenced JSON with LaTeX and escaped money', () => {
    const reply =
      '```json\n{"problems":["Solve $x^2-4=0$","A loan of \\\\$5,000 at $\\frac{1}{2}$%"]}\n```';
    assert.deepEqual(parsePhotoRead(reply), [
      'Solve $x^2-4=0$',
      'A loan of \\$5,000 at $\\frac{1}{2}$%',
    ]);
  });

  it('drops empty entries and caps the list', () => {
    const problems = Array.from({ length: 12 }, (_, i) => `Problem ${i + 1}`);
    const reply = JSON.stringify({ problems: ['', ...problems] });
    const read = parsePhotoRead(reply);
    assert.equal(read[0], 'Problem 1');
    assert.ok(read.length <= 8);
  });

  it('returns nothing for a reply that is not JSON', () => {
    assert.deepEqual(parsePhotoRead('I cannot read this image.'), []);
  });
});

describe('verifyPracticeQuestion', () => {
  it('passes a question whose key checks and shuffles the choices', () => {
    const result = verifyPracticeQuestion(limitQuestion(), 'q1', () => 0);
    assert.ok(result.ok);
    if (!result.ok) return;
    assert.equal(result.question.choices.length, 4);
    assert.equal(
      result.question.choices[result.question.correct],
      '$\\frac{1}{4}$'
    );
    assert.equal(result.question.check.status, 'verified');
  });

  it('rejects a wrong answer key', () => {
    const result = verifyPracticeQuestion(limitQuestion({ correct: 3 }), 'q1');
    assert.deepEqual(result, { ok: false, reason: 'correct-fails' });
  });

  it('rejects a distractor that is also right', () => {
    const q = limitQuestion();
    q.choices[2] = { tex: '$0.25$', value: 0.25 };
    assert.deepEqual(verifyPracticeQuestion(q, 'q1'), {
      ok: false,
      reason: 'distractor-passes',
    });
  });

  it('rejects a value check that only restates a number', () => {
    const q = limitQuestion({ check: { type: 'value', expr: '1/4' } });
    assert.deepEqual(verifyPracticeQuestion(q, 'q1'), {
      ok: false,
      reason: 'weak-check',
    });
  });

  it('rejects a choice printed differently from its value', () => {
    const q = limitQuestion();
    q.choices[0] = { tex: '$\\frac{1}{3}$', value: '1/4' };
    assert.deepEqual(verifyPracticeQuestion(q, 'q1'), {
      ok: false,
      reason: 'printed-mismatch',
    });
  });
});

describe('practice exams', () => {
  it('allocates exactly the requested number of questions', () => {
    for (const exam of PRACTICE_EXAMS) {
      for (const count of [5, 10, 20]) {
        const total = allocateQuestions(exam.units, count).reduce(
          (sum, u) => sum + u.count,
          0
        );
        assert.equal(total, count, `${exam.slug} ${count}`);
      }
    }
  });

  it('ships a checked 10-question sample for every exam', () => {
    for (const exam of PRACTICE_EXAMS) {
      const test = samplePracticeTest(exam.slug);
      assert.ok(test, exam.slug);
      assert.equal(test.questions.length, 10, exam.slug);
      for (const q of test.questions) {
        assert.equal(q.choices.length, 4);
        assert.equal(new Set(q.choices).size, 4, `${exam.slug} ${q.id}`);
        assert.ok(q.correct >= 0 && q.correct < 4);
        assert.equal(q.check.status, 'verified', `${exam.slug} ${q.id}`);
        assert.ok(!/\\n(?![a-z])/.test(q.steps), `${exam.slug} ${q.id} steps`);
      }
    }
    const mixed = mixedSamplePracticeTest();
    assert.equal(mixed.questions.length, 10);
    assert.equal(new Set(mixed.questions.map((q) => q.id)).size, 10);
  });

  it('has page copy, a short title and an FAQ for every exam', () => {
    const hub = practiceHubCopy('CurvG');
    assert.ok(titleWidth(hub.metaTitle) <= 62, hub.metaTitle);
    assert.ok(titleWidth(hub.metaDescription) <= 160, hub.metaDescription);
    assert.ok(hub.faq.length >= 6);
    for (const exam of PRACTICE_EXAMS) {
      const copy = practiceExamCopy(exam.slug, 'CurvG');
      assert.ok(copy, exam.slug);
      assert.equal(copy.h1, `${exam.name} Practice Test`);
      assert.ok(titleWidth(copy.metaTitle) <= 62, copy.metaTitle);
      assert.ok(titleWidth(copy.metaDescription) <= 160, exam.slug);
      assert.ok(copy.faq.length >= 6, exam.slug);
      assert.equal(new Set(copy.faq.map((f) => f.key)).size, copy.faq.length);
    }
    assert.equal(practiceExamCopy('sat-math', 'CurvG'), undefined);
  });
});
