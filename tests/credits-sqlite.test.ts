import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after } from 'node:test';

const directory = mkdtempSync(join(tmpdir(), 'curvg-credits-sqlite-'));
after(() => rmSync(directory, { recursive: true, force: true }));

process.env.DATABASE_PROVIDER = 'sqlite';
process.env.DATABASE_URL = `file:${join(directory, 'test.db')}`;
await import('./credits-scenarios');
