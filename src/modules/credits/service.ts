import { and, asc, desc, eq, gt, isNull, or, sql, sum } from 'drizzle-orm';

import { db } from '@/core/db';
import {
  atomic,
  AtomicGuardError,
  guard,
  type AtomicStep,
} from '@/core/db/atomic';
import { credit } from '@/config/db/schema';
import { getSnowId, getUuid } from '@/lib/hash';

// --- Enums ---

export enum CreditStatus {
  ACTIVE = 'active',
  EXPIRED = 'expired',
  DELETED = 'deleted',
}

export enum CreditTransactionType {
  GRANT = 'grant',
  CONSUME = 'consume',
}

export enum CreditTransactionScene {
  PAYMENT = 'payment',
  SUBSCRIPTION = 'subscription',
  RENEWAL = 'renewal',
  GIFT = 'gift',
  REWARD = 'reward',
}

type NewCredit = typeof credit.$inferInsert;

// --- Expiration ---

export function calculateCreditExpirationTime(params: {
  creditsValidDays: number;
  currentPeriodEnd?: Date;
}): Date | null {
  const { creditsValidDays, currentPeriodEnd } = params;

  if (!creditsValidDays || creditsValidDays <= 0) {
    return null; // never expires
  }

  if (currentPeriodEnd) {
    return new Date(currentPeriodEnd.getTime());
  }

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + creditsValidDays);
  return expiresAt;
}

function validCreditConditions(userId: string) {
  const now = new Date();
  return and(
    eq(credit.userId, userId),
    eq(credit.transactionType, CreditTransactionType.GRANT),
    eq(credit.status, CreditStatus.ACTIVE),
    gt(credit.remainingCredits, 0),
    or(isNull(credit.expiresAt), gt(credit.expiresAt, now))
  );
}

// --- Balance ---

export async function getBalance(userId: string): Promise<number> {
  const [result] = await db()
    .select({ total: sum(credit.remainingCredits) })
    .from(credit)
    .where(validCreditConditions(userId));

  return parseInt(result?.total || '0');
}

// --- Grant ---

export async function grant(params: {
  userId: string;
  userEmail?: string;
  credits: number;
  description?: string;
  orderNo?: string;
  subscriptionNo?: string;
  scene?: string;
  expiresAt?: Date | null;
}) {
  const newCredit: NewCredit = {
    id: getUuid(),
    userId: params.userId,
    userEmail: params.userEmail || '',
    transactionNo: getSnowId(),
    transactionType: CreditTransactionType.GRANT,
    transactionScene: params.scene || CreditTransactionScene.GIFT,
    credits: params.credits,
    remainingCredits: params.credits,
    status: CreditStatus.ACTIVE,
    description: params.description || 'Grant credit',
    orderNo: params.orderNo || '',
    subscriptionNo: params.subscriptionNo || '',
    expiresAt: params.expiresAt !== undefined ? params.expiresAt : null,
  };

  await db().insert(credit).values(newCredit);
  return newCredit;
}

// --- Consume ---

interface ConsumeParams {
  userId: string;
  userEmail?: string;
  credits: number;
  scene?: string;
  description?: string;
  metadata?: string;
}

/** One entry of a consumption record's `consumedDetail`. */
interface ConsumedItem {
  creditId: string;
  transactionNo: string;
  creditsConsumed: number;
  creditsBefore: number;
  creditsAfter: number;
}

// Losing a race means another write to the same grants got through, so this
// covers ten at once for one user.
const MAX_CONSUME_ATTEMPTS = 10;

/** Which grants pay for the charge, or null when the balance is too low. */
async function planConsume(
  { userId, userEmail, credits: amount, ...params }: ConsumeParams,
  q: any
): Promise<{ consumedCredit: NewCredit; items: ConsumedItem[] } | null> {
  const grants: (typeof credit.$inferSelect)[] = await q
    .select()
    .from(credit)
    .where(validCreditConditions(userId))
    // Soonest to expire first. SQLite sorts NULL first, but NULL means the
    // grant never expires, so those go last.
    .orderBy(
      sql`${credit.expiresAt} is null`,
      asc(credit.expiresAt),
      asc(credit.createdAt)
    );

  const balance = grants.reduce(
    (total, item) => total + item.remainingCredits,
    0
  );
  if (!balance || balance < amount) return null;

  let remainingToConsume = amount;
  const items: ConsumedItem[] = [];
  for (const item of grants) {
    if (remainingToConsume <= 0) break;
    const toConsume = Math.min(remainingToConsume, item.remainingCredits);
    items.push({
      creditId: item.id,
      transactionNo: item.transactionNo,
      creditsConsumed: toConsume,
      creditsBefore: item.remainingCredits,
      creditsAfter: item.remainingCredits - toConsume,
    });
    remainingToConsume -= toConsume;
  }

  return {
    items,
    consumedCredit: {
      id: getUuid(),
      userId,
      userEmail: userEmail || '',
      transactionNo: getSnowId(),
      transactionType: CreditTransactionType.CONSUME,
      transactionScene: params.scene || '',
      status: CreditStatus.ACTIVE,
      description: params.description || '',
      credits: -amount,
      remainingCredits: 0,
      consumedDetail: JSON.stringify(items),
      metadata: params.metadata || '',
    },
  };
}

/**
 * Charge credits and write `extra` rows in the same all-or-nothing batch. Use
 * it when something must exist exactly when its charge does (an AI task).
 */
export async function consumeWith(
  params: ConsumeParams,
  extra: (q: any, consumedCredit: NewCredit) => AtomicStep[],
  tx?: any
): Promise<{ success: boolean; consumedCredit?: any }> {
  for (let attempt = 1; ; attempt++) {
    const plan = await planConsume(params, tx ?? db());
    if (!plan) return { success: false };
    const { consumedCredit, items } = plan;

    try {
      await atomic(
        (q) => [
          // Each grant must still be as it was read: another charge, a revoke
          // or a payment refund may have changed it since.
          ...items.map((item) =>
            guard({
              table: credit,
              column: 'userId',
              where: eq(credit.id, item.creditId),
              require: and(
                eq(credit.status, CreditStatus.ACTIVE),
                eq(credit.remainingCredits, item.creditsBefore)
              ),
              message: 'Credits changed during the charge, please try again',
            })
          ),
          ...items.map((item) =>
            q
              .update(credit)
              .set({ remainingCredits: item.creditsAfter })
              .where(eq(credit.id, item.creditId))
          ),
          q.insert(credit).values(consumedCredit),
          ...extra(q, consumedCredit),
        ],
        tx
      );
      return { success: true, consumedCredit };
    } catch (error) {
      if (!(error instanceof AtomicGuardError)) throw error;
      // Never report a lost race as a missing balance.
      if (attempt >= MAX_CONSUME_ATTEMPTS) throw error;
    }
  }
}

/**
 * Charge credits. `success: false` means the balance is too low; a charge that
 * keeps colliding with others throws instead. See `atomic()` for what `tx` can
 * and cannot promise on D1.
 */
export async function consume({
  tx,
  ...params
}: ConsumeParams & { tx?: any }): Promise<{
  success: boolean;
  consumedCredit?: any;
}> {
  return consumeWith(params, () => [], tx);
}

// --- Revoke (restore credits from a consumed record) ---

/** Returns false when there is nothing to restore, e.g. already revoked. */
export async function revoke(consumeCreditId: string): Promise<boolean> {
  const [consumeRecord] = await db()
    .select()
    .from(credit)
    .where(
      and(
        eq(credit.id, consumeCreditId),
        eq(credit.transactionType, CreditTransactionType.CONSUME),
        eq(credit.status, CreditStatus.ACTIVE)
      )
    )
    .limit(1);
  if (!consumeRecord || !consumeRecord.consumedDetail) return false;

  const items = JSON.parse(consumeRecord.consumedDetail) as Array<
    Pick<ConsumedItem, 'creditId' | 'creditsConsumed'>
  >;
  if (
    !Array.isArray(items) ||
    items.some(
      (item) =>
        !item ||
        typeof item.creditId !== 'string' ||
        !Number.isFinite(item.creditsConsumed) ||
        item.creditsConsumed <= 0
    )
  ) {
    throw new Error('Consumed credit detail is invalid');
  }

  try {
    await atomic((q) => [
      // Concurrent failure and cancel callbacks can both read the record as
      // active, but only the first batch still finds it so.
      guard({
        table: credit,
        column: 'userId',
        where: eq(credit.id, consumeCreditId),
        require: eq(credit.status, CreditStatus.ACTIVE),
        message: 'Already revoked',
      }),
      q
        .update(credit)
        .set({ status: CreditStatus.DELETED })
        .where(eq(credit.id, consumeCreditId)),
      ...items.map((item) =>
        q
          .update(credit)
          .set({
            remainingCredits: sql`${credit.remainingCredits} + ${item.creditsConsumed}`,
          })
          .where(eq(credit.id, item.creditId))
      ),
    ]);
  } catch (error) {
    if (error instanceof AtomicGuardError) return false;
    throw error;
  }
  return true;
}

// --- Auto-grant for new user ---

export async function grantForNewUser(params: {
  userId: string;
  userEmail?: string;
  configs: Record<string, string>;
}) {
  const { userId, userEmail, configs } = params;

  if (configs.initial_credits_enabled !== 'true') return;

  const credits = parseInt(configs.initial_credits_amount) || 0;
  if (credits <= 0) return;

  const validDays = parseInt(configs.initial_credits_valid_days) || 0;
  const description = configs.initial_credits_description || 'Initial credits';

  const expiresAt = calculateCreditExpirationTime({
    creditsValidDays: validDays,
  });

  return grant({
    userId,
    userEmail,
    credits,
    description,
    scene: CreditTransactionScene.GIFT,
    expiresAt,
  });
}

// --- History ---

export async function getHistory(userId: string, limit = 50) {
  return db()
    .select()
    .from(credit)
    .where(and(eq(credit.userId, userId), isNull(credit.deletedAt)))
    .orderBy(desc(credit.createdAt))
    .limit(limit);
}
