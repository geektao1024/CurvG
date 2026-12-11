import { apiPost } from '@/lib/api-client';

/** Funnel events for the solver (docs/SOLVER_PLAN.md §7); never blocks. */
export function trackSolveEvent(name: string, meta?: Record<string, unknown>) {
  void apiPost('/api/solve/event', {
    name,
    path: typeof window === 'undefined' ? '' : window.location.pathname,
    meta,
  }).catch(() => undefined);
}
