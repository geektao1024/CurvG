import type { PracticeRequest } from '@/lib/practice/types';

/**
 * What a visitor was doing when the sign-in wall opened. It is kept in this
 * browser and picked up again once they are signed in, so signing in never
 * means starting over: the question is asked, the video starts, the test is
 * written, checkout continues.
 *
 * `localStorage`, not `sessionStorage`: the email link of a new account often
 * opens in another tab. An action is used once, belongs to one page (`kind`),
 * and is dropped after half an hour or when the wall is closed.
 */

export type PlanId = 'weekly' | 'monthly' | 'yearly';

/** The studio's draft, enough to render it (parameters are re-validated). */
export type PendingRender = {
  templateId: string;
  params: Record<string, string | number>;
  frame?: '16:9' | '9:16';
  theme?: 'paper' | 'studio';
  prompt?: string;
};

export type PendingAction =
  | { kind: 'question'; question: string }
  | { kind: 'practice'; request: PracticeRequest }
  | { kind: 'render'; render: PendingRender }
  | { kind: 'checkout'; plan: PlanId };

const KEY = 'curvg.pending';
export const PENDING_MAX_AGE_MS = 30 * 60_000;

type Stored = { at: number; action: PendingAction; returnTo?: string };

function store(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    // Storage can be blocked; signing in then simply starts fresh.
    return undefined;
  }
}

/** `returnTo`: the (locale-free) page that picks the action up again. */
export function savePending(
  action: PendingAction,
  returnTo?: string,
  now = Date.now()
) {
  try {
    store()?.setItem(KEY, JSON.stringify({ at: now, action, returnTo }));
  } catch {}
}

/** Where a fresh saved action continues, for sign-ins without a redirect. */
export function pendingReturnTo(now = Date.now()): string | undefined {
  try {
    const raw = store()?.getItem(KEY);
    const stored = raw ? (JSON.parse(raw) as Stored) : undefined;
    const to = stored?.returnTo;
    // Same-site paths only, like every other return address.
    return stored &&
      now - stored.at <= PENDING_MAX_AGE_MS &&
      to?.startsWith('/') &&
      !to.startsWith('//')
      ? to
      : undefined;
  } catch {
    return undefined;
  }
}

export function clearPending() {
  try {
    store()?.removeItem(KEY);
  } catch {}
}

/** The saved action, if it is of this kind and still fresh; removes it. */
export function takePending<K extends PendingAction['kind']>(
  kind: K,
  now = Date.now()
): Extract<PendingAction, { kind: K }> | undefined {
  let stored: Stored | undefined;
  try {
    const raw = store()?.getItem(KEY);
    stored = raw ? (JSON.parse(raw) as Stored) : undefined;
  } catch {
    clearPending();
    return undefined;
  }
  if (!stored?.action || typeof stored.at !== 'number') return undefined;
  if (now - stored.at > PENDING_MAX_AGE_MS) {
    clearPending();
    return undefined;
  }
  if (stored.action.kind !== kind) return undefined;
  clearPending();
  return stored.action as Extract<PendingAction, { kind: K }>;
}
