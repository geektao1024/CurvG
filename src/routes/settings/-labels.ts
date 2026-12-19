import { m } from '@/paraglide/messages.js';

/**
 * Plain labels for the values the settings tables store in the database
 * ("pending_cancel", "grant", "wonder_export"…). Unknown values fall back to
 * a neutral word instead of the raw id.
 */

export function subscriptionStatusLabel(status?: string | null): string {
  switch (status) {
    case 'active':
      return m['settings.billing.tab_active']();
    case 'trialing':
      return m['settings.billing.tab_trialing']();
    case 'paused':
      return m['settings.billing.tab_paused']();
    case 'expired':
      return m['settings.billing.tab_expired']();
    case 'pending_cancel':
      return m['settings.billing.tab_pending_cancel']();
    case 'canceled':
      return m['settings.billing.tab_canceled']();
    default:
      return status ? m['settings.label.other']() : '—';
  }
}

export function intervalLabel(
  interval?: string | null,
  count?: number | null
): string {
  const unit =
    interval === 'week'
      ? m['settings.label.weekly']()
      : interval === 'month'
        ? m['settings.label.monthly']()
        : interval === 'year'
          ? m['settings.label.yearly']()
          : undefined;
  if (!unit) return '—';
  return count && count > 1 ? `${count} × ${unit}` : unit;
}

export function orderStatusLabel(status?: string | null): string {
  switch (status) {
    case 'paid':
      return m['settings.label.order_paid']();
    case 'pending':
    case 'created':
      return m['settings.label.order_pending']();
    case 'failed':
      return m['settings.label.order_failed']();
    case 'refunded':
      return m['settings.label.order_refunded']();
    default:
      return status ? m['settings.label.other']() : '—';
  }
}

export function paymentTypeLabel(type?: string | null): string {
  switch (type) {
    case 'one-time':
      return m['settings.payments.tab_one_time']();
    case 'subscription':
      return m['settings.payments.tab_subscription']();
    case 'renew':
      return m['settings.payments.tab_renew']();
    default:
      return '—';
  }
}

export function creditTypeLabel(type?: string | null): string {
  if (type === 'grant') return m['settings.credits.tab_grant']();
  if (type === 'consume') return m['settings.credits.tab_consume']();
  return '—';
}

export function creditSceneLabel(scene?: string | null): string {
  switch (scene) {
    case 'payment':
      return m['settings.label.scene_purchase']();
    case 'subscription':
      return m['settings.payments.tab_subscription']();
    case 'renewal':
      return m['settings.payments.tab_renew']();
    case 'gift':
      return m['settings.label.scene_gift']();
    case 'reward':
      return m['settings.label.scene_reward']();
    case 'ai_task':
      return m['settings.label.scene_render']();
    case 'wonder_export':
      return m['settings.label.scene_wonder_export']();
    case 'admin_deduct':
      return m['settings.label.scene_adjustment']();
    default:
      return scene ? m['settings.label.other']() : '—';
  }
}
