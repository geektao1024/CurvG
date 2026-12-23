import { and, count, eq, gte, inArray, like, ne } from 'drizzle-orm';

import { db } from '@/core/db';
import { emailProviderFromConfigs } from '@/core/email/from-configs';
import { envConfigs } from '@/config';
import {
  aiTask,
  funnelEvent,
  practiceTest,
  role,
  solveMessage,
  user,
  userRole,
} from '@/config/db/schema';
import {
  ALERT_COOLDOWN_MS,
  ALERT_WINDOW_MS,
  alertEmail,
  shouldAlert,
  type AlertArea,
} from '@/lib/failure-alert';
import { getUuid } from '@/lib/hash';

/**
 * Failure alerts (docs/SOLVER_PLAN.md §7). Routes call `alertOnFailures`
 * right after a failure was logged; it counts the last day, and emails the
 * site's admins when the feature is really down. No cron: an outage always
 * produces failures, and failures are what trigger the check.
 */

const ALERT_EVENT = 'alert_sent';

const ERROR_EVENTS: Partial<Record<AlertArea, string>> = {
  solve: 'solve_error',
  practice: 'practice_error',
  photo: 'photo_read_error',
  video_match: 'video_match_error',
  fallback: 'model_fallback',
};

async function countRows(query: Promise<{ n: number }[]>): Promise<number> {
  const [row] = await query;
  return Number(row?.n ?? 0);
}

async function failuresSince(area: AlertArea, since: Date) {
  if (area === 'render') {
    const failures = await countRows(
      db()
        .select({ n: count() })
        .from(aiTask)
        .where(
          and(
            eq(aiTask.mediaType, 'animation_render'),
            like(aiTask.model, 'template:%'),
            eq(aiTask.status, 'failed'),
            gte(aiTask.createdAt, since)
          )
        )
    );
    return { failures, codes: [] as [string, number][] };
  }
  const rows: { meta: string | null }[] = await db()
    .select({ meta: funnelEvent.meta })
    .from(funnelEvent)
    .where(
      and(
        eq(funnelEvent.name, ERROR_EVENTS[area]!),
        gte(funnelEvent.createdAt, since)
      )
    )
    .limit(500);
  const codes = new Map<string, number>();
  let failures = 0;
  for (const row of rows) {
    let code = 'unknown';
    try {
      const meta = JSON.parse(row.meta || '{}') as { code?: unknown };
      if (typeof meta.code === 'string') code = meta.code;
    } catch {}
    // The visitor closed the page: not our failure.
    if (code === 'aborted') continue;
    failures += 1;
    codes.set(code, (codes.get(code) ?? 0) + 1);
  }
  return {
    failures,
    codes: [...codes].sort((a, b) => b[1] - a[1]).slice(0, 5),
  };
}

async function successesSince(area: AlertArea, since: Date): Promise<number> {
  switch (area) {
    case 'render':
      return countRows(
        db()
          .select({ n: count() })
          .from(aiTask)
          .where(
            and(
              eq(aiTask.mediaType, 'animation_render'),
              like(aiTask.model, 'template:%'),
              eq(aiTask.status, 'success'),
              gte(aiTask.createdAt, since)
            )
          )
      );
    case 'practice':
      return countRows(
        db()
          .select({ n: count() })
          .from(practiceTest)
          .where(gte(practiceTest.createdAt, since))
      );
    case 'photo':
      return countRows(
        db()
          .select({ n: count() })
          .from(funnelEvent)
          .where(
            and(
              eq(funnelEvent.name, 'photo_read'),
              gte(funnelEvent.createdAt, since)
            )
          )
      );
    // Matching and falling back happen inside solves.
    default:
      return countRows(
        db()
          .select({ n: count() })
          .from(solveMessage)
          .where(
            and(
              eq(solveMessage.role, 'assistant'),
              ne(solveMessage.intent, 'practice'),
              gte(solveMessage.createdAt, since)
            )
          )
      );
  }
}

async function alertedRecently(area: AlertArea, since: Date) {
  const rows: { path: string }[] = await db()
    .select({ path: funnelEvent.path })
    .from(funnelEvent)
    .where(
      and(
        eq(funnelEvent.name, ALERT_EVENT),
        eq(funnelEvent.path, area),
        gte(funnelEvent.createdAt, since)
      )
    )
    .limit(1);
  return rows.length > 0;
}

/** `alert_email` from the settings (comma separated), else the admins. */
async function recipients(configs: Record<string, string>): Promise<string[]> {
  const configured = (configs.alert_email || '')
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.includes('@'));
  if (configured.length) return configured;
  const rows: { email: string }[] = await db()
    .select({ email: user.email })
    .from(user)
    .innerJoin(userRole, eq(userRole.userId, user.id))
    .innerJoin(role, eq(role.id, userRole.roleId))
    .where(inArray(role.name, ['super_admin']))
    .limit(5);
  return [...new Set(rows.map((row) => row.email))];
}

/** Never throws: an alert must not make a bad moment worse. */
export async function alertOnFailures(
  area: AlertArea,
  configs: Record<string, string>,
  now = new Date()
): Promise<boolean> {
  try {
    const since = new Date(now.getTime() - ALERT_WINDOW_MS);
    const { failures, codes } = await failuresSince(area, since);
    const successes = await successesSince(area, since);
    if (!shouldAlert(area, { failures, successes })) return false;
    const cooldown = new Date(now.getTime() - ALERT_COOLDOWN_MS);
    if (await alertedRecently(area, cooldown)) return false;
    // Recorded first, so parallel failures do not each send an email.
    await db()
      .insert(funnelEvent)
      .values({
        id: getUuid(),
        name: ALERT_EVENT,
        path: area,
        meta: JSON.stringify({ failures, successes, codes }).slice(0, 2000),
      });
    console.error(`[alert] ${area} is failing`, { failures, successes, codes });
    const email = emailProviderFromConfigs(configs);
    const to = await recipients(configs);
    if (!email || to.length === 0) return false;
    const { subject, text } = alertEmail({
      area,
      failures,
      successes,
      codes,
      appName: configs.app_name || envConfigs.app_name,
    });
    const sent = await email.provider.sendEmail({
      from: email.from,
      to,
      subject,
      text,
      html: `<pre style="font:14px/1.7 -apple-system,sans-serif;white-space:pre-wrap">${text}</pre>`,
    });
    if (!sent.success) console.error('[alert] email failed', sent.error);
    return sent.success;
  } catch (error) {
    console.error('[alert] check failed', error);
    return false;
  }
}
