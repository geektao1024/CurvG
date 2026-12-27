import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { before, test } from 'node:test';
import { and, asc, eq, sql } from 'drizzle-orm';

import { aiTask, credit, user } from '@/config/db/schema';

import { db } from '../src/core/db';
import { createTask } from '../src/modules/ai-tasks/service';
import { consume, getBalance, revoke } from '../src/modules/credits/service';

/**
 * Credit ledger scenarios, run on two backends: credits-d1.test.ts (local
 * workerd D1, the production path) and credits-sqlite.test.ts (local dev).
 * The entry file sets DATABASE_PROVIDER before importing this one.
 */

let seq = 0;
const id = (prefix: string) => `${prefix}-${++seq}`;

before(async () => {
  // The real migrations, so constraints match production.
  const files = readdirSync('drizzle').filter((f) => f.endsWith('.sql'));
  for (const file of files.sort()) {
    const statements = readFileSync(`drizzle/${file}`, 'utf8').split(
      '--> statement-breakpoint'
    );
    for (const statement of statements) {
      if (statement.trim()) await db().run(sql.raw(statement));
    }
  }
});

const DAY = 86_400_000;
const inDays = (days: number) => new Date(Date.now() + days * DAY);

async function addGrant(
  userId: string,
  credits: number,
  dates: { expiresAt: Date | null; createdAt?: Date }
): Promise<string> {
  const grantId = id('grant');
  await db()
    .insert(credit)
    .values({
      id: grantId,
      userId,
      transactionNo: id('tx'),
      transactionType: 'grant',
      transactionScene: 'gift',
      credits,
      remainingCredits: credits,
      status: 'active',
      ...dates,
    });
  return grantId;
}

/** A new user holding one grant per amount, spent in the order given. */
async function userWithGrants(...amounts: number[]) {
  const userId = id('user');
  await db()
    .insert(user)
    .values({ id: userId, name: userId, email: `${userId}@example.test` });
  const grants: string[] = [];
  for (const [index, credits] of amounts.entries()) {
    grants.push(
      await addGrant(userId, credits, { expiresAt: inDays(index + 1) })
    );
  }
  return { userId, grants };
}

/** What the ledger says, without the timestamps. */
async function ledger(userId: string) {
  const rows: (typeof credit.$inferSelect)[] = await db()
    .select()
    .from(credit)
    .where(eq(credit.userId, userId))
    .orderBy(asc(credit.createdAt), asc(credit.id));
  return rows.map((row) => ({
    id: row.id,
    type: row.transactionType,
    credits: row.credits,
    remaining: row.remainingCredits,
    status: row.status,
    detail: row.consumedDetail
      ? (JSON.parse(row.consumedDetail) as {
          creditId: string;
          creditsConsumed: number;
          creditsBefore: number;
          creditsAfter: number;
        }[])
      : [],
  }));
}

/** Every grant is down by exactly what active consumption records took. */
async function assertReconciled(userId: string) {
  const rows = await ledger(userId);
  const spends = rows.filter((r) => r.type === 'consume');
  for (const grant of rows.filter((r) => r.type === 'grant')) {
    const taken = spends
      .filter((r) => r.status === 'active')
      .flatMap((r) => r.detail)
      .filter((item) => item.creditId === grant.id)
      .reduce((total, item) => total + item.creditsConsumed, 0);
    assert.ok(grant.remaining >= 0, 'a grant never goes negative');
    assert.equal(grant.credits - grant.remaining, taken);
  }
  for (const spend of spends) {
    assert.equal(
      -spend.credits,
      spend.detail.reduce((total, item) => total + item.creditsConsumed, 0)
    );
  }
}

/** Make one write fail inside the database while `run` executes. */
async function withFailingWrite(
  event: string,
  when: string,
  run: () => Promise<void>,
  message = 'injected failure'
) {
  const name = id('fail').replace('-', '_');
  await db().run(
    sql.raw(
      `CREATE TRIGGER ${name} BEFORE ${event} WHEN ${when} BEGIN SELECT RAISE(ABORT, '${message}'); END`
    )
  );
  try {
    await run();
  } finally {
    await db().run(sql.raw(`DROP TRIGGER ${name}`));
  }
}

const taskFor = (userId: string, costCredits: number) => ({
  userId,
  mediaType: 'animation_render',
  provider: 'test',
  model: 'test',
  prompt: 'animation:1',
  costCredits,
  options: { animationId: '1' },
});
const tasksOf = (userId: string) =>
  db().select().from(aiTask).where(eq(aiTask.userId, userId));

test('two spends at once, credits for one: one succeeds, one is declined', async () => {
  const { userId } = await userWithGrants(10);
  const results = await Promise.all([
    consume({ userId, credits: 10 }),
    consume({ userId, credits: 10 }),
  ]);
  assert.deepEqual(results.map((r) => r.success).sort(), [false, true]);
  assert.deepEqual(
    results.find((r) => !r.success),
    { success: false }
  );
  assert.equal(await getBalance(userId), 0);
  await assertReconciled(userId);
});

test('spends at once that all fit are all charged, with exact snapshots', async () => {
  const { userId } = await userWithGrants(25, 100);
  const results = await Promise.all(
    Array.from({ length: 5 }, () => consume({ userId, credits: 10 }))
  );
  assert.ok(results.every((r) => r.success));
  assert.equal(await getBalance(userId), 75);
  await assertReconciled(userId);
  const snapshots = (await ledger(userId))
    .flatMap((r) => r.detail)
    .map((item) => `${item.creditId}:${item.creditsBefore}`);
  assert.equal(new Set(snapshots).size, snapshots.length);
});

test('a spend that fails at any statement leaves nothing behind', async () => {
  const { userId, grants } = await userWithGrants(5, 5);
  const untouched = await ledger(userId);
  const failures = [
    ['UPDATE ON credit', `NEW.id = '${grants[0]}'`],
    ['UPDATE ON credit', `NEW.id = '${grants[1]}'`],
    [
      'INSERT ON credit',
      `NEW.user_id = '${userId}' AND NEW.transaction_type = 'consume'`,
    ],
  ];
  for (const [event, when] of failures) {
    await withFailingWrite(event, when, async () => {
      await assert.rejects(consume({ userId, credits: 8 }));
    });
    assert.deepEqual(await ledger(userId), untouched, `${event} ${when}`);
  }
  assert.equal((await consume({ userId, credits: 8 })).success, true);
  assert.equal(await getBalance(userId), 2);
  await assertReconciled(userId);
});

test('a spend that keeps losing the race throws instead of reporting no credits', async () => {
  const { userId, grants } = await userWithGrants(10);
  const untouched = await ledger(userId);
  // What the database answers when a guard finds the grant already changed.
  await withFailingWrite(
    'UPDATE ON credit',
    `NEW.id = '${grants[0]}'`,
    async () => {
      await assert.rejects(consume({ userId, credits: 5 }), /try again/i);
    },
    'NOT NULL constraint failed: credit.user_id'
  );
  assert.deepEqual(await ledger(userId), untouched);
});

test('not enough credits is declined without writing', async () => {
  const { userId } = await userWithGrants(3, 4);
  const untouched = await ledger(userId);
  assert.deepEqual(await consume({ userId, credits: 8 }), { success: false });
  assert.deepEqual(await ledger(userId), untouched);
});

test('credits that expire soonest go first, permanent ones last', async () => {
  const { userId } = await userWithGrants();
  const soon = inDays(3);
  // Inserted in an order that matches neither expiry nor grant date.
  const permanent = await addGrant(userId, 5, {
    expiresAt: null,
    createdAt: inDays(-30),
  });
  const later = await addGrant(userId, 5, {
    expiresAt: inDays(20),
    createdAt: inDays(-20),
  });
  const soonNewer = await addGrant(userId, 5, {
    expiresAt: soon,
    createdAt: inDays(-1),
  });
  const soonOlder = await addGrant(userId, 5, {
    expiresAt: soon,
    createdAt: inDays(-10),
  });
  await addGrant(userId, 5, { expiresAt: inDays(-1) }); // expired, never used

  assert.equal((await consume({ userId, credits: 17 })).success, true);
  const [spend] = (await ledger(userId)).filter((r) => r.type === 'consume');
  assert.deepEqual(
    spend.detail.map((item) => [item.creditId, item.creditsConsumed]),
    [
      [soonOlder, 5],
      [soonNewer, 5],
      [later, 5],
      [permanent, 2],
    ]
  );
});

test('a spend given a transaction is charged on either backend', async () => {
  const { userId } = await userWithGrants(10);
  const result = await db().transaction((tx: any) =>
    consume({ userId, credits: 4, tx })
  );
  assert.equal(result.success, true);
  assert.equal(await getBalance(userId), 6);
  await assertReconciled(userId);
});

test(
  'on SQLite a spend given a transaction rolls back with it',
  { skip: process.env.DATABASE_PROVIDER === 'd1' && 'D1 has no transactions' },
  async () => {
    const { userId } = await userWithGrants(10);
    const untouched = await ledger(userId);
    await assert.rejects(
      db().transaction(async (tx: any) => {
        await consume({ userId, credits: 4, tx });
        throw new Error('caller failed');
      }),
      /caller failed/
    );
    assert.deepEqual(await ledger(userId), untouched);
  }
);

test('revoking twice, in turn or at once, restores once', async () => {
  const { userId } = await userWithGrants(5, 20);
  const first = await consume({ userId, credits: 10 });
  assert.equal(await revoke(first.consumedCredit.id), true);
  assert.equal(await revoke(first.consumedCredit.id), false);
  assert.equal(await getBalance(userId), 25);

  const second = await consume({ userId, credits: 10 });
  const results = await Promise.all(
    Array.from({ length: 4 }, () => revoke(second.consumedCredit.id))
  );
  assert.deepEqual(results.sort(), [false, false, false, true]);
  assert.equal(await getBalance(userId), 25);
  await assertReconciled(userId);
});

test('a revoke that fails halfway restores nothing and can be retried', async () => {
  const { userId, grants } = await userWithGrants(5, 5);
  const { consumedCredit } = await consume({ userId, credits: 8 });
  const charged = await ledger(userId);
  for (const rowId of [consumedCredit.id, ...grants]) {
    await withFailingWrite(
      'UPDATE ON credit',
      `NEW.id = '${rowId}'`,
      async () => {
        await assert.rejects(revoke(consumedCredit.id));
      }
    );
    assert.deepEqual(await ledger(userId), charged);
  }
  assert.equal(await revoke(consumedCredit.id), true);
  assert.equal(await getBalance(userId), 10);
});

test('an AI task and its charge are written together or not at all', async () => {
  const { userId } = await userWithGrants(10);
  const untouched = await ledger(userId);

  await assert.rejects(createTask(taskFor(userId, 11)), /Insufficient credits/);
  assert.equal((await tasksOf(userId)).length, 0);

  await withFailingWrite(
    'INSERT ON ai_task',
    `NEW.user_id = '${userId}'`,
    async () => {
      await assert.rejects(createTask(taskFor(userId, 10)));
    }
  );
  assert.deepEqual(await ledger(userId), untouched);

  const task = await createTask(taskFor(userId, 10));
  const [spend] = (await ledger(userId)).filter((r) => r.type === 'consume');
  assert.equal(task.status, 'pending');
  assert.equal(task.costCredits, 10);
  assert.equal(task.creditId, spend.id);
  assert.deepEqual(JSON.parse(task.taskInfo), { creditId: spend.id });
  assert.deepEqual(JSON.parse(task.options), { animationId: '1' });
  assert.equal(await getBalance(userId), 0);
});

test('two AI tasks at once, credits for one: one task, one charge', async () => {
  const { userId } = await userWithGrants(10);
  const results = await Promise.allSettled([
    createTask(taskFor(userId, 10)),
    createTask(taskFor(userId, 10)),
  ]);
  const declined = results.filter((r) => r.status === 'rejected');
  assert.equal(declined.length, 1);
  assert.match(String(declined[0].reason), /Insufficient credits/);
  assert.equal((await tasksOf(userId)).length, 1);
  await assertReconciled(userId);
});

test('a free AI task needs no credits', async () => {
  const { userId } = await userWithGrants();
  const task = await createTask(taskFor(userId, 0));
  assert.equal(task.costCredits, 0);
  assert.equal(task.creditId, null);
  const records = await db()
    .select()
    .from(credit)
    .where(
      and(eq(credit.userId, userId), eq(credit.transactionType, 'consume'))
    );
  assert.equal(records.length, 0);
});
