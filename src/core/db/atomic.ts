import { sql, type SQL } from 'drizzle-orm';

import { db } from './index';

/**
 * All-or-nothing writes on D1 and SQLite.
 *
 * D1 has no BEGIN … read … COMMIT across round trips, only `batch()`, which
 * commits a fixed list of statements or none of them. So read first, then hand
 * over every statement at once, and state each condition the reads relied on
 * as a `guard` instead of an `if` between statements. A guard that no longer
 * holds aborts the batch with `AtomicGuardError`: read again and retry.
 */

export class AtomicGuardError extends Error {}

interface Guard {
  table: any;
  /** Property name of a NOT NULL column on `table`, used to abort the batch. */
  column: string;
  /** Rows to check. No matching row passes. */
  where: SQL | undefined;
  /** Must be true for every row `where` selects. */
  require: SQL | undefined;
  message: string;
}

class GuardStep {
  constructor(readonly guard: Guard) {}
}

export function guard(options: Guard) {
  return new GuardStep(options);
}

/** A drizzle write that has not been awaited, or a `guard()`. */
export type AtomicStep = GuardStep | Record<string, any>;

/**
 * Run the steps atomically, building every statement from `q`.
 *
 * `tx` joins the caller's own transaction. That only exists on SQLite: on D1
 * `db().transaction()` hands back the plain database, so the steps are atomic
 * among themselves but not with the caller's other writes.
 */
export async function atomic(
  build: (q: any) => AtomicStep[],
  tx?: any
): Promise<void> {
  const q = tx ?? db();
  const steps = build(q);
  // SQLite cannot raise an error outside a trigger, so a guard nulls a NOT NULL
  // column on any row that fails its condition and leaves the others alone.
  const statements = steps.map((step) => {
    if (!(step instanceof GuardStep)) return step;
    const { table, column, where, require } = step.guard;
    return q
      .update(table)
      .set({
        [column]: sql`case when ${require} then ${table[column]} else null end`,
      })
      .where(where);
  });

  try {
    if (tx && typeof tx.batch !== 'function') {
      for (const statement of statements) await statement;
    } else {
      await q.batch(statements);
    }
  } catch (error) {
    const text = errorText(error);
    const failed = steps.find(
      (step): step is GuardStep =>
        step instanceof GuardStep && text.includes(violation(step.guard))
    );
    if (failed) {
      throw new AtomicGuardError(failed.guard.message, { cause: error });
    }
    throw error;
  }
}

function violation({ table, column }: Guard) {
  const tableName = table[Symbol.for('drizzle:Name')];
  return `NOT NULL constraint failed: ${tableName}.${table[column].name}`;
}

function errorText(error: any): string {
  const messages: string[] = [];
  for (let e = error, depth = 0; e && depth < 5; e = e.cause, depth++) {
    messages.push(String(e.message ?? e));
  }
  return messages.join(' | ');
}
