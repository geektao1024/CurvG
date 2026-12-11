import { emailProviderFromConfigs } from '@/core/email/from-configs';
import { envConfigs } from '@/config';
import { getPricingProduct } from '@/config/pricing';

/**
 * Subscription confirmation email (docs/SOLVER_PLAN.md §8). US automatic
 * renewal laws (e.g. California's) want the buyer to receive, after
 * checkout, the renewal terms, the price and how to cancel. Stripe's receipt
 * has the amount but not the cancellation path, so we send our own once,
 * from the process that finalised the order.
 */
export function subscriptionConfirmationEmail(params: {
  appName: string;
  appUrl: string;
  productId: string;
  amountCents: number;
  currency: string;
  credits: number;
}) {
  const product = getPricingProduct(params.productId);
  const interval = product?.plan?.interval ?? 'month';
  const period =
    interval === 'week' ? 'week' : interval === 'year' ? 'year' : 'month';
  const price = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: params.currency.toUpperCase(),
  }).format(params.amountCents / 100);
  const plan = product?.productName ?? `${params.appName} subscription`;
  const base = params.appUrl.replace(/\/$/, '');
  const billingUrl = `${base}/settings/billing`;
  const solveUrl = `${base}/solve`;

  const lines = [
    `Thanks for subscribing to ${plan}.`,
    '',
    `Price: ${price} per ${period}.`,
    `Your subscription renews automatically every ${period} at ${price} until you cancel.`,
    `You can cancel anytime in Settings → Billing: ${billingUrl}`,
    `After you cancel, you keep access until the end of the period you already paid for.`,
    '',
    `Included: unlimited AI math solving (fair use, up to 100 problems a day)` +
      (params.credits > 0
        ? ` and ${params.credits} video credits each ${period}.`
        : '.'),
    '',
    `Start solving: ${solveUrl}`,
  ];
  const escape = (text: string) =>
    text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  return {
    subject: `Your ${plan} subscription is active`,
    text: lines.join('\n'),
    html: [
      `<p>Thanks for subscribing to <strong>${escape(plan)}</strong>.</p>`,
      `<p><strong>Price:</strong> ${escape(price)} per ${period}.<br/>`,
      `Your subscription <strong>renews automatically every ${period}</strong> at ${escape(price)} until you cancel.</p>`,
      `<p>You can cancel anytime in <a href="${billingUrl}">Settings → Billing</a>. After you cancel, you keep access until the end of the period you already paid for.</p>`,
      `<p>Included: unlimited AI math solving (fair use, up to 100 problems a day)${
        params.credits > 0
          ? ` and ${params.credits} video credits each ${period}.`
          : '.'
      }</p>`,
      `<p><a href="${solveUrl}">Start solving</a></p>`,
    ].join('\n'),
  };
}

/** Best effort: a failed email never fails the payment webhook. */
export async function sendSubscriptionConfirmation(params: {
  configs: Record<string, string>;
  to: string;
  productId: string | null;
  amountCents: number;
  currency: string;
  credits: number;
}): Promise<void> {
  if (!params.to || !params.productId) return;
  try {
    const email = emailProviderFromConfigs(params.configs);
    if (!email) {
      console.error('[payment] confirmation email skipped: no email provider');
      return;
    }
    const message = subscriptionConfirmationEmail({
      appName: params.configs.app_name || envConfigs.app_name,
      appUrl: params.configs.app_url || envConfigs.app_url,
      productId: params.productId,
      amountCents: params.amountCents,
      currency: params.currency,
      credits: params.credits,
    });
    const result = await email.provider.sendEmail({
      to: params.to,
      ...message,
    });
    if (!result.success) {
      console.error('[payment] confirmation email failed:', result.error);
    }
  } catch (error) {
    console.error('[payment] confirmation email error:', error);
  }
}
