import assert from 'node:assert/strict';
import { test } from 'node:test';

import { subscriptionConfirmationEmail } from '../src/modules/payment/confirmation';

test('subscription confirmation states price, auto-renewal and how to cancel', () => {
  const email = subscriptionConfirmationEmail({
    appName: 'CurvG',
    appUrl: 'https://curvg.com/',
    productId: 'unlimited_weekly',
    amountCents: 799,
    currency: 'usd',
    credits: 100,
  });
  assert.match(email.subject, /CurvG Unlimited/);
  assert.match(email.text, /\$7\.99 per week/);
  assert.match(email.text, /renews automatically every week/);
  assert.match(email.text, /https:\/\/curvg\.com\/settings\/billing/);
  assert.match(email.text, /100 video credits each week/);
  assert.match(email.html, /renews automatically every week/);

  const yearly = subscriptionConfirmationEmail({
    appName: 'CurvG',
    appUrl: 'https://curvg.com',
    productId: 'unlimited_yearly',
    amountCents: 8999,
    currency: 'usd',
    credits: 5200,
  });
  assert.match(yearly.text, /\$89\.99 per year/);
});
