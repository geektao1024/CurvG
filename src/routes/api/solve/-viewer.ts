import { failureCode } from '@/core/ai/solver-models';
import { getAuth } from '@/core/auth';
import {
  adoptGuestThreads,
  hashIp,
  logFunnelEvent,
  type SolveViewer,
} from '@/modules/solver/service';
import { getAnimationAccessTier } from '@/modules/subscriptions/service';
import { getCookieFromHeader } from '@/lib/cookie';
import { getUuid } from '@/lib/hash';

/**
 * Who is asking (docs/SOLVER_PLAN.md §1): a signed-in user, else a guest
 * cookie minted here. A signed-in request that still carries the guest
 * cookie adopts that guest's threads, so nothing is lost at the wall.
 */

const GUEST_COOKIE = 'cg_gid';
const GUEST_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function clientIp(request: Request): string {
  const cf = request.headers.get('cf-connecting-ip');
  if (cf) return cf.trim();
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '';
}

export type ResolvedViewer = {
  viewer: SolveViewer;
  /** Set-Cookie value when a guest cookie was minted or cleared. */
  setCookie?: string;
};

export async function resolveSolveViewer(
  request: Request
): Promise<ResolvedViewer> {
  const session = await getAuth().api.getSession({ headers: request.headers });
  const cookie = getCookieFromHeader(
    request.headers.get('cookie') || '',
    GUEST_COOKIE
  );
  const existing = cookie && GUEST_ID.test(cookie) ? cookie : undefined;
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  const ipHash = await hashIp(clientIp(request));

  if (session?.user) {
    const userId = session.user.id;
    if (existing) await adoptGuestThreads(userId, existing);
    const tier = await getAnimationAccessTier(userId);
    return {
      viewer: {
        userId,
        guestId: existing ?? '',
        ipHash,
        plan: tier === 'free' ? 'free' : 'paid',
      },
      // Adopted once; the cookie has done its job.
      setCookie: existing
        ? `${GUEST_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`
        : undefined,
    };
  }

  const guestId = existing ?? getUuid();
  return {
    viewer: { guestId, ipHash, plan: 'guest' },
    setCookie: existing
      ? undefined
      : `${GUEST_COOKIE}=${guestId}; Path=/; Max-Age=34560000; HttpOnly; SameSite=Lax${secure}`,
  };
}

export function withCookie(response: Response, setCookie?: string): Response {
  if (setCookie) response.headers.append('Set-Cookie', setCookie);
  return response;
}

/**
 * The main model failed and the backup took over. The visitor sees nothing,
 * so it is written down: a run of these means DeepSeek is down or out of
 * balance (`fallback` alerts count these rows).
 */
export function logFallback(
  task: string,
  viewer: SolveViewer,
  info: { from: string; to: string; error: unknown }
) {
  console.warn(`[${task}] ${info.from} failed, falling back to ${info.to}`);
  void logFunnelEvent({
    name: 'model_fallback',
    userId: viewer.userId,
    guestId: viewer.guestId,
    path: `/${task}`,
    meta: { code: failureCode(info.error), from: info.from, to: info.to },
  }).catch(() => undefined);
}
