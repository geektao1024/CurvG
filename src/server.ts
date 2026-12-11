import handler from '@tanstack/react-start/server-entry';

import { installLocaleStorage } from './core/i18n/locale-storage';
import { paraglideMiddleware } from './paraglide/server.js';

// Before the first request: a lazily created store races under concurrent
// requests and sends /zh pages to their English URL (see locale-storage.ts).
installLocaleStorage();

// On Cloudflare Workers, stash the binding env (D1, ASSETS, …) on globalThis
// so synchronous code paths (e.g. the db() singleton with DATABASE_PROVIDER=d1)
// can reach bindings without threading the request context through every call.
// The specifier is kept non-literal so bundlers leave the import to runtime;
// outside workerd the import rejects and we just move on.
const CF_WORKERS_MODULE = 'cloudflare:workers';
let cfEnvPromise: Promise<void> | null = null;

function ensureCloudflareEnv(): Promise<void> {
  if (!cfEnvPromise) {
    cfEnvPromise = import(/* @vite-ignore */ CF_WORKERS_MODULE)
      .then((mod) => {
        (globalThis as any).__CF_ENV__ = mod.env;
      })
      .catch(() => {
        // Not running on Cloudflare Workers — nothing to stash.
      });
  }
  return cfEnvPromise;
}

// Custom server entry — wraps every request in Paraglide's middleware so
// getLocale() resolves per-request (AsyncLocalStorage) during SSR.
export default {
  async fetch(req: Request): Promise<Response> {
    await ensureCloudflareEnv();
    const response = await paraglideMiddleware(req, () => handler.fetch(req));
    const headers = new Headers(response.headers);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    headers.set(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=()'
    );
    // Hashed assets can be cached forever, but an SSR document points at one
    // exact asset generation. Force browsers to revalidate HTML so a tab
    // cannot keep a pre-deploy manifest after Cloudflare prunes old assets.
    if (headers.get('Content-Type')?.includes('text/html')) {
      headers.set('Cache-Control', 'no-cache, must-revalidate');
    }
    if (new URL(req.url).protocol === 'https:') {
      headers.set(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains'
      );
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
