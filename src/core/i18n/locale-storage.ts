import { AsyncLocalStorage } from 'node:async_hooks';

import {
  overwriteServerAsyncLocalStorage,
  serverAsyncLocalStorage,
} from '@/paraglide/runtime.js';

/**
 * Install Paraglide's per-request locale store once, when the server module
 * loads, so `paraglideMiddleware` never creates it lazily.
 *
 * The lazy path is racy: each request that arrives while the first one is
 * still awaiting `import('async_hooks')` creates its own store and overwrites
 * the shared one. An earlier request then reads an empty store, `getLocale()`
 * falls back to `en`, the router's `localizeUrl` rewrite disagrees with the
 * `/zh/...` URL, and the page answers 307 to the English URL. On production
 * about one `/zh` request in ten hit this under a burst (2026-12-11).
 */
export function installLocaleStorage(): void {
  if (!serverAsyncLocalStorage) {
    overwriteServerAsyncLocalStorage(new AsyncLocalStorage());
  }
}
