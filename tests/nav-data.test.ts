import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { buildNavData } from '../src/content/nav-build';
import { NAV_DATA } from '../src/content/nav.generated';

test('the site chrome lists the current labs, wonders and curves', () => {
  assert.deepEqual(
    NAV_DATA,
    JSON.parse(JSON.stringify(buildNavData())),
    'run `pnpm nav:data` after changing labs, wonders or curves'
  );
});

test('pages everyone loads do not import the learning content', () => {
  const shared = [
    'src/blocks/site-nav.ts',
    'src/blocks/footer.tsx',
    'src/routes/__root.tsx',
    // Static pages are bundled together with the router.
    ...readdirSync('src/content/pages').map((f) => `src/content/pages/${f}`),
  ];
  for (const file of shared) {
    assert.doesNotMatch(
      readFileSync(file, 'utf8'),
      /^import (?!type).*from '@\/content\/(labs|wonders|curves)'/m,
      `${file}: use NAV_DATA (several hundred KB otherwise ship everywhere)`
    );
  }
});
