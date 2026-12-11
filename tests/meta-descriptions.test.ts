import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { CURVES } from '../src/content/curves';
import { publicLabs, publicSubjects } from '../src/content/labs';
import { publicWonders } from '../src/content/wonders';
import { plainMath } from '../src/lib/plain-math';
import { DESCRIPTION_MAX, fitDescription, titleWidth } from '../src/lib/seo';

test('fitDescription keeps whole leading sentences', () => {
  const short = 'One sentence that fits.';
  assert.equal(fitDescription(short), short);
  const long = `${'a'.repeat(90)}. ${'b'.repeat(60)}. ${'c'.repeat(40)}.`;
  assert.equal(fitDescription(long), `${'a'.repeat(90)}. ${'b'.repeat(60)}.`);
  // Decimals and formulas are not sentence ends.
  const first =
    'Slide the base 2.5 and watch the curve y = 2.5x move up and to the right while the point (0, 1) stays put.';
  assert.equal(fitDescription(`${first} ${'x'.repeat(150)}.`), first);
  const zh = `${'甲'.repeat(50)}。${'乙'.repeat(40)}。`;
  assert.equal(fitDescription(zh), `${'甲'.repeat(50)}。`);
});

test('fitDescription cuts an overlong first sentence at a word', () => {
  const words = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ');
  const fit = fitDescription(words);
  assert.ok(titleWidth(fit) <= DESCRIPTION_MAX);
  assert.match(fit, /word\d+…$/);
});

test('a short hook is followed by a clause of the next sentence', () => {
  const text =
    'Tilt the slope and change the mass and friction. Gravity splits into mg sin θ along the slope and mg cos θ into it; friction holds the block until tan θ passes μ, then a = g(sin θ − μ cos θ).';
  assert.equal(
    fitDescription(text),
    'Tilt the slope and change the mass and friction. Gravity splits into mg sin θ along the slope and mg cos θ into it…'
  );
  // Never stop inside a number list ("k = 1, 2…").
  const list =
    'Slide the mean and the spread and shade the band μ ± kσ. The board integrates the curve numerically over that band: about 0.683, 0.954 and 0.997 for k = 1, 2, 3, with any μ and σ.';
  assert.equal(
    fitDescription(list),
    'Slide the mean and the spread and shade the band μ ± kσ. The board integrates the curve numerically over that band…'
  );
});

// Generated pages: every description fits a search result and keeps at
// least 60% of the room (or the whole text when that is shorter).
test('lab, wonder and curve descriptions fit a search result', () => {
  const messages = {
    en: JSON.parse(readFileSync('messages/en.json', 'utf8')),
    zh: JSON.parse(readFileSync('messages/zh.json', 'utf8')),
  };
  for (const lang of ['en', 'zh'] as const) {
    const texts = [
      ...publicLabs().map((lab) => lab.summary[lang]),
      ...publicWonders().map((wonder) => wonder.summary[lang]),
      ...CURVES.map((curve) => plainMath(curve.short[lang])),
    ];
    for (const text of texts) {
      const fit = fitDescription(text);
      assert.ok(titleWidth(fit) <= DESCRIPTION_MAX, fit);
      assert.ok(
        titleWidth(fit) >= Math.min(titleWidth(text), DESCRIPTION_MAX * 0.6),
        `thin: ${fit}`
      );
      assert.doesNotMatch(fit, /\d[,，、] ?\d…$/, fit);
    }
    for (const subject of publicSubjects()) {
      const text = subject.metaDescription[lang];
      assert.ok(titleWidth(text) <= DESCRIPTION_MAX, text);
    }
    for (const key of [
      'common.metadata.description',
      'creator.metadata.description',
      'pages.tool.meta_description',
      'pages.free.meta_description',
      'pages.manimAlt.meta_description',
      'labs.index.meta_description',
      'wonders.index.meta_description',
      'landing.pricing.meta_description',
    ]) {
      const text: string = messages[lang][key];
      assert.ok(titleWidth(text) <= DESCRIPTION_MAX, `${lang} ${key}`);
    }
    const curves = messages[lang]['curves.meta.description'].replace(
      '{count}',
      String(CURVES.length)
    );
    assert.ok(titleWidth(curves) <= DESCRIPTION_MAX, curves);
  }
});
