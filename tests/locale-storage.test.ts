import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { installLocaleStorage } from '../src/core/i18n/locale-storage';
import {
  getLocale,
  overwriteServerAsyncLocalStorage,
} from '../src/paraglide/runtime.js';
import { paraglideMiddleware } from '../src/paraglide/server.js';

// Request B arrives a few microtasks after request A, while A would still be
// awaiting the lazy store import. Without the pre-installed store, gaps of
// 4–8 microtasks made A (a /zh page) read "en". Each round starts from a
// cold module, as a fresh Worker isolate does.
test('a /zh request keeps its locale while another request arrives', async () => {
  for (let gap = 0; gap <= 12; gap += 1) {
    overwriteServerAsyncLocalStorage(undefined);
    installLocaleStorage();
    const seen: Record<string, string> = {};
    const call = (url: string) =>
      paraglideMiddleware(new Request(url), async () => {
        await new Promise((resolve) => setTimeout(resolve, 2));
        seen[url] = getLocale();
        return new Response('ok');
      });
    const zh = call('https://curvg.com/zh/labs');
    for (let i = 0; i < gap; i += 1) await Promise.resolve();
    const en = call('https://curvg.com/labs');
    await Promise.all([zh, en]);
    assert.equal(seen['https://curvg.com/zh/labs'], 'zh', `gap ${gap}`);
    assert.equal(seen['https://curvg.com/labs'], 'en', `gap ${gap}`);
  }
});

test('the server entry installs the locale store before serving', () => {
  const source = readFileSync('src/server.ts', 'utf8');
  assert.match(source, /^installLocaleStorage\(\);$/m);
});
