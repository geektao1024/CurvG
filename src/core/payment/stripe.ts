import Stripe from 'stripe';

import {
  CheckoutSession,
  PaymentBilling,
  PaymentEventType,
  PaymentInterval,
  PaymentInvoice,
  PaymentStatus,
  PaymentType,
  SubscriptionCycleType,
  SubscriptionInfo,
  SubscriptionStatus,
  type PaymentConfigs,
  type PaymentEvent,
  type PaymentOrder,
  type PaymentProvider,
  type PaymentSession,
} from './types';

/**
 * Stripe payment provider configs
 * @docs https://stripe.com/docs
 */
export interface StripeConfigs extends PaymentConfigs {
  secretKey: string;
  publishableKey: string;
  signingSecret?: string;
  apiVersion?: string;
  allowedPaymentMethods?: string[];
  allowPromotionCodes?: boolean;
  /**
   * Product tax code sent with every inline product. Managed Payments (Stripe
   * as merchant of record, on by default for new accounts) rejects a session
   * whose product has none.
   */
  taxCode?: string;
  /** Prices include tax, so the checkout total matches the pricing page. */
  taxInclusive?: boolean;
  /**
   * Stripe acts as merchant of record and handles indirect tax. It rejects
   * `payment_method_types` and `invoice_creation`, so they are left out.
   */
  managedPayments?: boolean;
}

/** Default tax code: AI as a service, cloud based, personal use. */
export const STRIPE_DEFAULT_TAX_CODE = 'txcd_10105001';

/**
 * Stripe payment provider implementation
 * @website https://stripe.com/
 */
export class StripeProvider implements PaymentProvider {
  readonly name = 'stripe';
  configs: StripeConfigs;

  private client: Stripe;

  constructor(configs: StripeConfigs) {
    this.configs = configs;
    this.client = new Stripe(configs.secretKey, {
      httpClient: Stripe.createFetchHttpClient(),
      timeout: 30_000,
      maxNetworkRetries: 1,
    });
  }

  async createPayment({
    order,
  }: {
    order: PaymentOrder;
  }): Promise<CheckoutSession> {
    try {
      // check payment price
      if (!order.price) {
        throw new Error('price is required');
      }

      // create payment with dynamic product

      // build price data
      const priceData: Stripe.Checkout.SessionCreateParams.LineItem.PriceData =
        {
          currency: order.price.currency,
          unit_amount: order.price.amount, // unit: cents
          product_data: {
            name: order.description || '',
            tax_code: this.configs.taxCode || STRIPE_DEFAULT_TAX_CODE,
          },
          ...(this.configs.taxInclusive === false
            ? {}
            : { tax_behavior: 'inclusive' as const }),
        };

      if (order.type === PaymentType.SUBSCRIPTION) {
        // create subscription payment

        // check payment plan
        if (!order.plan) {
          throw new Error('plan is required');
        }

        // build recurring data
        priceData.recurring = {
          interval: order.plan
            .interval as Stripe.Checkout.SessionCreateParams.LineItem.PriceData.Recurring.Interval,
        };
      } else {
        // create one-time payment
      }

      // set or create customer
      let customerId = '';
      if (order.customer?.email) {
        const customers = await this.client.customers.list({
          email: order.customer.email,
          limit: 1,
        });

        if (customers.data.length > 0) {
          customerId = customers.data[0].id;
        } else {
          const customer = await this.client.customers.create({
            email: order.customer.email,
            name: order.customer.name,
            metadata: order.customer.metadata,
          });
          customerId = customer.id;
        }
      }

      // create payment session params
      const sessionParams: Stripe.Checkout.SessionCreateParams = {
        mode:
          order.type === PaymentType.SUBSCRIPTION ? 'subscription' : 'payment',
        line_items: [
          {
            price_data: priceData,
            quantity: 1,
          },
        ],
      };

      // pre-set promotion code
      if (order.discount && order.discount.code) {
        sessionParams.discounts = [
          {
            promotion_code: order.discount.code,
          },
        ];
      }

      // allow user input promotion code
      if (this.configs.allowPromotionCodes && !sessionParams.discounts) {
        sessionParams.allow_promotion_codes = true;
      }

      // If currency is CNY, enable WeChat Pay and Alipay (only for one-time payments)
      // Note: WeChat Pay and Alipay through Stripe only supports one-time payments, not subscriptions
      const currency = order.price.currency.toLowerCase();
      const managed = this.configs.managedPayments !== false;
      if (
        !managed &&
        currency === 'cny' &&
        order.type === PaymentType.ONE_TIME
      ) {
        // Enable WeChat Pay and Alipay for CNY one-time payments
        sessionParams.payment_method_types = [];
        sessionParams.payment_method_options = {};

        // get allowed payment methods
        const allowedPaymentMethods = this.configs.allowedPaymentMethods || [];

        if (allowedPaymentMethods.includes('card')) {
          sessionParams.payment_method_types.push('card');
        }
        if (allowedPaymentMethods.includes('wechat_pay')) {
          sessionParams.payment_method_types.push('wechat_pay');
          sessionParams.payment_method_options.wechat_pay = {
            client: 'web',
          };
        }
        if (allowedPaymentMethods.includes('alipay')) {
          sessionParams.payment_method_types.push('alipay');
          sessionParams.payment_method_options.alipay = {};
        }

        if (allowedPaymentMethods.length === 0) {
          // not set allowed payment methods, use default payment methods
          sessionParams.payment_method_types = ['card'];
        }
      }

      if (managed) {
        // Not in the SDK's types yet; documented on Checkout Sessions.
        (
          sessionParams as Stripe.Checkout.SessionCreateParams & {
            managed_payments?: { enabled: boolean };
          }
        ).managed_payments = { enabled: true };
      } else if (order.type === PaymentType.ONE_TIME) {
        sessionParams.invoice_creation = {
          enabled: true,
        };
      }

      if (customerId) {
        sessionParams.customer = customerId;
      }

      if (order.metadata) {
        sessionParams.metadata = order.metadata;
      }

      // Checkout Session metadata is not automatically copied to the objects
      // delivered by every later webhook. Keep the server-generated orderNo on
      // the durable payment object as well, so async payment and invoice
      // events can always be linked back to the local order.
      if (order.type === PaymentType.SUBSCRIPTION) {
        sessionParams.subscription_data = {
          metadata: order.metadata || {},
        };
      } else {
        sessionParams.payment_intent_data = {
          metadata: order.metadata || {},
        };
      }

      if (order.successUrl) {
        sessionParams.success_url = order.successUrl;
      }

      if (order.cancelUrl) {
        sessionParams.cancel_url = order.cancelUrl;
      }

      const session = await this.client.checkout.sessions.create(
        sessionParams,
        order.requestId || order.orderNo
          ? { idempotencyKey: order.requestId || order.orderNo }
          : undefined
      );
      if (!session.id || !session.url) {
        throw new Error('create payment failed');
      }

      return {
        provider: this.name,
        checkoutParams: sessionParams,
        checkoutInfo: {
          sessionId: session.id,
          checkoutUrl: session.url,
        },
        checkoutResult: session,
        metadata: order.metadata || {},
      };
    } catch (error) {
      throw error;
    }
  }

  /**
   * Get payment session by session id
   */
  async getPaymentSession({
    sessionId,
  }: {
    sessionId: string;
  }): Promise<PaymentSession> {
    try {
      if (!sessionId) {
        throw new Error('sessionId is required');
      }

      const session = await this.client.checkout.sessions.retrieve(sessionId);

      return await this.buildPaymentSessionFromCheckoutSession(session);
    } catch (error) {
      throw error;
    }
  }

  /**
   * Expire an open checkout session. Stripe rejects the call once the session
   * is complete, so a paid session can never be expired here.
   */
  async expirePaymentSession({
    sessionId,
  }: {
    sessionId: string;
  }): Promise<PaymentSession> {
    if (!sessionId) {
      throw new Error('sessionId is required');
    }

    const session = await this.client.checkout.sessions.expire(sessionId);

    return await this.buildPaymentSessionFromCheckoutSession(session);
  }

  /**
   * Get payment event from webhook notification
   */
  async getPaymentEvent({ req }: { req: Request }): Promise<PaymentEvent> {
    try {
      const rawBody = await req.text();
      const signature = req.headers.get('stripe-signature') as string;

      if (!rawBody || !signature) {
        throw new Error('Invalid webhook request');
      }

      if (!this.configs.signingSecret) {
        throw new Error('Signing Secret not configured');
      }

      // Workers only has SubtleCrypto, which is async: the sync
      // constructEvent throws there, so every webhook used to fail.
      const event = await this.client.webhooks.constructEventAsync(
        rawBody,
        signature,
        this.configs.signingSecret
      );

      let paymentSession: PaymentSession | undefined = undefined;

      let eventType = mapStripeWebhookEventType(event.type);

      if (eventType === PaymentEventType.CHECKOUT_SUCCESS) {
        paymentSession = await this.buildPaymentSessionFromCheckoutSession(
          event.data.object as Stripe.Response<Stripe.Checkout.Session>
        );
      } else if (eventType === PaymentEventType.PAYMENT_SUCCESS) {
        if (event.type === 'checkout.session.async_payment_succeeded') {
          paymentSession = await this.buildPaymentSessionFromCheckoutSession(
            event.data.object as Stripe.Response<Stripe.Checkout.Session>
          );
          // This event is the delayed settlement of the original Checkout
          // Session, not a renewal invoice. Mark it as the initial cycle so
          // the service applies the checkout exactly once.
          if (paymentSession.paymentInfo && paymentSession.subscriptionId) {
            paymentSession.paymentInfo.subscriptionCycleType =
              SubscriptionCycleType.CREATE;
          }
        } else {
          paymentSession = await this.buildPaymentSessionFromInvoice(
            event.data.object as Stripe.Response<Stripe.Invoice>
          );
        }
      } else if (eventType === PaymentEventType.PAYMENT_FAILED) {
        if (event.type === 'checkout.session.async_payment_failed') {
          paymentSession = await this.buildPaymentSessionFromCheckoutSession(
            event.data.object as Stripe.Response<Stripe.Checkout.Session>
          );
          paymentSession.paymentStatus = PaymentStatus.FAILED;
        } else {
          paymentSession = await this.buildPaymentSessionFromInvoice(
            event.data.object as Stripe.Response<Stripe.Invoice>,
            PaymentStatus.FAILED
          );
        }
      } else if (eventType === PaymentEventType.PAYMENT_REFUNDED) {
        const charge = event.data.object as Stripe.Response<Stripe.Charge>;
        // A partial refund does not cancel the subscription product. Only a
        // fully refunded charge revokes entitlement and remaining credits.
        if (!charge.refunded || charge.amount_refunded < charge.amount) {
          eventType = PaymentEventType.IGNORED;
        } else {
          paymentSession =
            await this.buildPaymentSessionFromRefundedCharge(charge);
        }
      } else if (eventType === PaymentEventType.SUBSCRIBE_UPDATED) {
        paymentSession = await this.buildPaymentSessionFromSubscription(
          event.data.object as Stripe.Response<Stripe.Subscription>
        );
      } else if (eventType === PaymentEventType.SUBSCRIBE_CANCELED) {
        paymentSession = await this.buildPaymentSessionFromSubscription(
          event.data.object as Stripe.Response<Stripe.Subscription>
        );
      }

      if (eventType !== PaymentEventType.IGNORED && !paymentSession) {
        throw new Error('Invalid webhook event');
      }

      return {
        eventType: eventType,
        eventResult: event,
        paymentSession: paymentSession,
      };
    } catch (error) {
      throw error;
    }
  }

  async getPaymentInvoice({
    invoiceId,
  }: {
    invoiceId: string;
  }): Promise<PaymentInvoice> {
    try {
      const invoice = await this.client.invoices.retrieve(invoiceId);
      if (!invoice.id) {
        throw new Error('Invoice not found');
      }

      return {
        invoiceId: invoice.id,
        invoiceUrl: invoice.hosted_invoice_url || undefined,
        amount: invoice.amount_paid,
        currency: invoice.currency,
      };
    } catch (error) {
      throw error;
    }
  }

  async getPaymentBilling({
    customerId,
    returnUrl,
  }: {
    customerId: string;
    returnUrl?: string;
  }): Promise<PaymentBilling> {
    try {
      const billing = await this.client.billingPortal.sessions.create({
        customer: customerId,
        return_url: returnUrl,
      });

      if (!billing.url) {
        throw new Error('get billing url failed');
      }

      return {
        billingUrl: billing.url,
      };
    } catch (error) {
      throw error;
    }
  }

  async cancelSubscription({
    subscriptionId,
  }: {
    subscriptionId: string;
  }): Promise<PaymentSession> {
    try {
      if (!subscriptionId) {
        throw new Error('subscriptionId is required');
      }

      // The customer paid for the current period, so access runs until it
      // ends; customer.subscription.deleted arrives when it does.
      const subscription = await this.client.subscriptions.update(
        subscriptionId,
        { cancel_at_period_end: true }
      );

      if (!subscription.cancel_at && subscription.status !== 'canceled') {
        throw new Error('Cancel subscription failed');
      }

      return await this.buildPaymentSessionFromSubscription(subscription);
    } catch (error) {
      throw error;
    }
  }

  private mapStripeStatus(
    session: Stripe.Response<Stripe.Checkout.Session>
  ): PaymentStatus {
    switch (session.status) {
      case 'complete':
        // session complete, check payment status
        switch (session.payment_status) {
          case 'paid':
            // payment success
            return PaymentStatus.SUCCESS;
          case 'unpaid':
            // payment failed
            return PaymentStatus.PROCESSING;
          case 'no_payment_required':
            // means payment not required, should be success
            return PaymentStatus.SUCCESS;
          default:
            throw new Error(
              `Unknown Stripe payment status: ${session.payment_status}`
            );
        }
      case 'expired':
        // payment canceled
        return PaymentStatus.CANCELED;
      case 'open':
        return PaymentStatus.PROCESSING;
      default:
        throw new Error(`Unknown Stripe status: ${session.status}`);
    }
  }

  // build payment session from checkout session
  private async buildPaymentSessionFromCheckoutSession(
    session: Stripe.Response<Stripe.Checkout.Session>
  ): Promise<PaymentSession> {
    let subscription: Stripe.Response<Stripe.Subscription> | undefined =
      undefined;
    let billingUrl = '';

    if (session.subscription) {
      subscription = await this.client.subscriptions.retrieve(
        session.subscription as string
      );
    }

    const result: PaymentSession = {
      provider: this.name,
      paymentStatus: this.mapStripeStatus(session),
      paymentInfo: {
        transactionId: session.id,
        discountCode: session.discounts?.find(
          (discount) => discount.promotion_code
        )?.promotion_code as string,
        discountAmount: session.total_details?.amount_discount || 0,
        discountCurrency: session.currency || '',
        paymentAmount: session.amount_total || 0,
        paymentCurrency: session.currency || '',
        paymentEmail:
          session.customer_email ||
          session.customer_details?.email ||
          undefined,
        paymentUserName: session.customer_details?.name || '',
        paymentUserId: session.customer
          ? (session.customer as string)
          : undefined,
        paidAt: session.created ? new Date(session.created * 1000) : undefined,
        invoiceId: session.invoice ? (session.invoice as string) : undefined,
        invoiceUrl: '',
      },
      paymentResult: session,
      metadata: session.metadata,
    };

    if (subscription) {
      result.subscriptionId = subscription.id;
      result.subscriptionInfo = await this.buildSubscriptionInfo(subscription);
      result.subscriptionResult = subscription;
    }

    return result;
  }

  // build payment session from invoice
  private async buildPaymentSessionFromInvoice(
    invoice: Stripe.Invoice,
    paymentStatus: PaymentStatus = PaymentStatus.SUCCESS
  ): Promise<PaymentSession> {
    let subscription: Stripe.Response<Stripe.Subscription> | undefined =
      undefined;
    let billingUrl = '';

    if (invoice.lines.data.length > 0) {
      const data = invoice.lines.data[0];
      let subscriptionId = '';

      // get subscription id from invoice line data
      if (data.subscription) {
        subscriptionId = data.subscription as string;
      } else if (
        data.parent &&
        data.parent.subscription_item_details &&
        data.parent.subscription_item_details.subscription
      ) {
        subscriptionId = data.parent.subscription_item_details
          .subscription as string;
      }

      if (subscriptionId) {
        subscription = await this.client.subscriptions.retrieve(subscriptionId);
      }
    }

    const result: PaymentSession = {
      provider: this.name,

      paymentStatus,
      paymentInfo: {
        transactionId: invoice.id,
        discountCode: '',
        discountAmount:
          invoice.total_discount_amounts &&
          invoice.total_discount_amounts.length > 0
            ? invoice.total_discount_amounts[0].amount
            : 0,
        discountCurrency: invoice.currency || '',
        paymentAmount: invoice.amount_paid,
        paymentCurrency: invoice.currency,
        paymentEmail: invoice.customer_email || '',
        paymentUserName: invoice.customer_name || '',
        paymentUserId: invoice.customer
          ? (invoice.customer as string)
          : undefined,
        paidAt: invoice.created ? new Date(invoice.created * 1000) : undefined,
        invoiceId: invoice.id,
        invoiceUrl: invoice.hosted_invoice_url || '',
        subscriptionCycleType:
          invoice.billing_reason === 'subscription_create'
            ? SubscriptionCycleType.CREATE
            : invoice.billing_reason === 'subscription_cycle'
              ? SubscriptionCycleType.RENEWAL
              : undefined,
      },
      paymentResult: invoice,
      // Invoice metadata is not guaranteed to inherit Checkout Session
      // metadata. Subscription metadata is explicitly set at creation and is
      // the durable source for the local order link.
      metadata: {
        ...(subscription?.metadata || {}),
        ...(invoice.metadata || {}),
      },
    };

    if (subscription) {
      result.subscriptionId = subscription.id;
      result.subscriptionInfo = await this.buildSubscriptionInfo(subscription);
      const invoicePeriod = invoice.lines.data[0]?.period;
      if (
        invoicePeriod &&
        Number.isFinite(invoicePeriod.start) &&
        Number.isFinite(invoicePeriod.end) &&
        invoicePeriod.start < invoicePeriod.end
      ) {
        // The invoice's own period is the event version. A delayed webhook
        // must not borrow the subscription's newer current period.
        result.subscriptionInfo.currentPeriodStart = new Date(
          invoicePeriod.start * 1000
        );
        result.subscriptionInfo.currentPeriodEnd = new Date(
          invoicePeriod.end * 1000
        );
      }
      result.subscriptionResult = subscription;
    }

    return result;
  }

  private async buildPaymentSessionFromRefundedCharge(
    charge: Stripe.Response<Stripe.Charge>
  ): Promise<PaymentSession> {
    const paymentIntentId =
      typeof charge.payment_intent === 'string'
        ? charge.payment_intent
        : charge.payment_intent?.id;
    if (paymentIntentId) {
      const invoicePayments = await this.client.invoicePayments.list({
        payment: {
          type: 'payment_intent',
          payment_intent: paymentIntentId,
        },
        limit: 1,
        expand: ['data.invoice'],
      });
      const invoiceReference = invoicePayments.data[0]?.invoice;
      const invoice =
        typeof invoiceReference === 'string'
          ? await this.client.invoices.retrieve(invoiceReference)
          : invoiceReference && !('deleted' in invoiceReference)
            ? invoiceReference
            : undefined;
      if (invoice) {
        const session = await this.buildPaymentSessionFromInvoice(
          invoice,
          PaymentStatus.FAILED
        );
        session.paymentResult = charge;
        return session;
      }
    }

    // One-time payments have no subscription invoice. The server-generated
    // orderNo on PaymentIntent/Charge metadata remains a signed lookup key for
    // revoking that order's unspent credits.
    return {
      provider: this.name,
      paymentStatus: PaymentStatus.FAILED,
      paymentInfo: {
        transactionId: charge.id,
        paymentAmount: charge.amount,
        paymentCurrency: charge.currency,
      },
      paymentResult: charge,
      metadata: charge.metadata,
    };
  }

  // build payment session from invoice
  private async buildPaymentSessionFromSubscription(
    subscription: Stripe.Response<Stripe.Subscription>
  ): Promise<PaymentSession> {
    const result: PaymentSession = {
      provider: this.name,
    };

    if (subscription) {
      result.subscriptionId = subscription.id;
      result.subscriptionInfo = await this.buildSubscriptionInfo(subscription);
      result.subscriptionResult = subscription;
    }

    return result;
  }

  // build subscription info from subscription
  private async buildSubscriptionInfo(
    subscription: Stripe.Response<Stripe.Subscription>
  ): Promise<SubscriptionInfo> {
    // subscription data
    const data = subscription.items.data[0];

    const subscriptionInfo: SubscriptionInfo = {
      subscriptionId: subscription.id,
      productId: data.price.product as string,
      planId: data.price.id,
      description: '',
      amount: data.price.unit_amount || 0,
      currency: data.price.currency,
      currentPeriodStart: new Date(data.current_period_start * 1000),
      currentPeriodEnd: new Date(data.current_period_end * 1000),
      interval: data.plan.interval as PaymentInterval,
      intervalCount: data.plan.interval_count || 1,
      metadata: subscription.metadata,
    };

    if (
      subscription.status === 'active' ||
      subscription.status === 'trialing'
    ) {
      if (subscription.cancel_at) {
        subscriptionInfo.status = SubscriptionStatus.PENDING_CANCEL;
        // cancel apply at
        subscriptionInfo.canceledAt = new Date(
          (subscription.canceled_at || 0) * 1000
        );
        // cancel end date
        subscriptionInfo.canceledEndAt = new Date(
          subscription.cancel_at * 1000
        );
        subscriptionInfo.canceledReason =
          subscription.cancellation_details?.comment || '';
        subscriptionInfo.canceledReasonType =
          subscription.cancellation_details?.feedback || '';
      } else if (subscription.status === 'trialing') {
        subscriptionInfo.status = SubscriptionStatus.TRIALING;
      } else {
        subscriptionInfo.status = SubscriptionStatus.ACTIVE;
      }
    } else if (subscription.status === 'canceled') {
      // subscription canceled
      subscriptionInfo.status = SubscriptionStatus.CANCELED;
      subscriptionInfo.canceledAt = new Date(
        (subscription.canceled_at || 0) * 1000
      );
      subscriptionInfo.canceledReason =
        subscription.cancellation_details?.comment || '';
      subscriptionInfo.canceledReasonType =
        subscription.cancellation_details?.feedback || '';
    } else if (subscription.status === 'incomplete_expired') {
      subscriptionInfo.status = SubscriptionStatus.EXPIRED;
    } else {
      // incomplete, past_due, unpaid, and paused are all non-entitled. New
      // Stripe statuses also fail closed instead of leaving local Pro active.
      subscriptionInfo.status = SubscriptionStatus.PAUSED;
    }

    return subscriptionInfo;
  }
}

/**
 * Create Stripe provider with configs
 */
export function createStripeProvider(configs: StripeConfigs): StripeProvider {
  return new StripeProvider(configs);
}

/** Maps a verified Stripe event to an application action. Unknown event types
 * are intentionally acknowledged instead of retried forever. */
export function mapStripeWebhookEventType(eventType: string): PaymentEventType {
  switch (eventType) {
    case 'checkout.session.completed':
      return PaymentEventType.CHECKOUT_SUCCESS;
    case 'checkout.session.async_payment_succeeded':
    case 'invoice.payment_succeeded':
      return PaymentEventType.PAYMENT_SUCCESS;
    case 'checkout.session.async_payment_failed':
    case 'invoice.payment_failed':
      return PaymentEventType.PAYMENT_FAILED;
    case 'charge.refunded':
      return PaymentEventType.PAYMENT_REFUNDED;
    case 'customer.subscription.updated':
      return PaymentEventType.SUBSCRIBE_UPDATED;
    case 'customer.subscription.deleted':
      return PaymentEventType.SUBSCRIBE_CANCELED;
    default:
      return PaymentEventType.IGNORED;
  }
}
