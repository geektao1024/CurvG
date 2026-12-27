import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after } from 'node:test';
import { getPlatformProxy } from 'wrangler';

// Cloudflare's local D1 (workerd): the same driver, batch() and error texts as
// production, with a throwaway database. No remote database is involved.
const directory = mkdtempSync(join(tmpdir(), 'curvg-credits-d1-'));
const configPath = join(directory, 'wrangler.json');
writeFileSync(
  configPath,
  JSON.stringify({
    name: 'credits-test',
    compatibility_date: '2026-01-01',
    d1_databases: [
      { binding: 'DB', database_name: 'credits-test', database_id: 'local' },
    ],
  })
);
const proxy = await getPlatformProxy({
  configPath,
  persist: { path: join(directory, 'state') },
  remoteBindings: false,
});
after(async () => {
  await proxy.dispose();
  rmSync(directory, { recursive: true, force: true });
});

// src/server.ts does the same on Workers.
(globalThis as any).__CF_ENV__ = proxy.env;
process.env.DATABASE_PROVIDER = 'd1';
await import('./credits-scenarios');
