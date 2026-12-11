import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Check,
  Film,
  Gift,
  Infinity as InfinityIcon,
  LineChart,
  Shapes,
  Sigma,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';

import { useSession } from '@/core/auth/client';
import { useRouter } from '@/core/i18n/navigation';
import { getPricingProduct, type PricingProduct } from '@/config/pricing';
import type { AnimationModelCatalog } from '@/lib/animation';
import { ApiError, apiGet, apiPost } from '@/lib/api-client';
import { m } from '@/paraglide/messages.js';
import { getLocale, localizeHref } from '@/paraglide/runtime.js';
import { usePublicConfig } from '@/hooks/use-public-config';
import {
  PaymentProviderModal,
  type PaymentProvider,
} from '@/components/payment-provider-modal';
import {
  PricingTable,
  type PricingComparisonSection,
  type PricingGroup,
  type PricingPlan,
} from '@/components/pricing-table';

const SUPPORTED_PROVIDERS: PaymentProvider[] = ['stripe', 'creem', 'paypal'];

interface PaymentProviderAvailability {
  providers: string[];
  defaultProvider: string | null;
}

function displayCents(amount: number, currency: string, locale: string) {
  return new Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: amount % 100 === 0 ? 0 : 2,
  }).format(amount / 100);
}

function displayPrice(product: PricingProduct, locale: string) {
  return displayCents(product.priceInCents, product.currency, locale);
}

/**
 * Where checkout lands: back where the upgrade started — the solver thread
 * (`/pricing?return=/solve?t=…`), the creator conversation, or the wonder
 * whose video export sent them (`/wonders/<slug>?export=1`) — else /solve.
 */
function checkoutReturnPath() {
  const back =
    typeof window === 'undefined'
      ? null
      : new URLSearchParams(window.location.search).get('return');
  return back &&
    (/^\/solve(\?|$)/.test(back) ||
      /^\/creator(\?|$)/.test(back) ||
      /^\/wonders\/[a-z0-9-]+(\?export=1)?$/.test(back))
    ? back
    : '/solve';
}

type Period = 'weekly' | 'monthly' | 'yearly';
const PERIODS: Period[] = ['weekly', 'monthly', 'yearly'];

export function Pricing({
  title,
  headingLevel: Heading = 'h1',
}: {
  title?: string;
  headingLevel?: 'h1' | 'h2';
} = {}) {
  const router = useRouter();
  const { data: session } = useSession();
  const locale = getLocale();
  const { data: configsData } = usePublicConfig();
  const configs = configsData ?? {};
  const [modalOpen, setModalOpen] = useState(false);
  const [pendingPlan, setPendingPlan] = useState<PricingPlan | null>(null);
  const [loadingPlanId, setLoadingPlanId] = useState<string | null>(null);
  const [loadingProvider, setLoadingProvider] =
    useState<PaymentProvider | null>(null);

  const tierQuery = useQuery({
    queryKey: ['animation-models', session?.user?.id],
    queryFn: () => apiGet<AnimationModelCatalog>('/api/animations/models'),
    enabled: !!session?.user,
    staleTime: 0,
  });
  const viewerTier = tierQuery.data?.viewerTier ?? 'free';
  // Model availability is informational, not a prerequisite for purchasing a
  // paid plan. The checkout endpoint performs the authoritative entitlement
  // check independently of the configured Kie credential.

  const providerQuery = useQuery({
    queryKey: ['payment-providers'],
    queryFn: () =>
      apiGet<PaymentProviderAvailability>('/api/payment/providers'),
    staleTime: 30_000,
  });

  const enabledProviders = useMemo<PaymentProvider[]>(
    () =>
      SUPPORTED_PROVIDERS.filter((provider) =>
        providerQuery.data?.providers.includes(provider)
      ),
    [providerQuery.data]
  );
  const paymentsAvailable =
    providerQuery.isSuccess && enabledProviders.length > 0;
  const products: Record<Period, PricingProduct> = {
    weekly: getPricingProduct('unlimited_weekly')!,
    monthly: getPricingProduct('unlimited_monthly')!,
    yearly: getPricingProduct('unlimited_yearly')!,
  };
  const renderCreditCost = Math.max(
    1,
    Number.parseInt(configs.animation_render_credits || '20', 10) || 20
  );
  const price = (period: Period) => displayPrice(products[period], locale);
  const videos = (period: Period) =>
    Math.floor(products[period].credits / renderCreditCost);
  const hasPaidPlan = viewerTier !== 'free';

  function freePlan(period: Period): PricingPlan {
    return {
      id: `free-${period}`,
      name: m['landing.pricing.free'](),
      description: m['landing.pricing.free_desc'](),
      price: displayCents(0, products.weekly.currency, locale),
      priceNote: m['landing.pricing.free_note'](),
      features: [
        { icon: Sigma, label: m['landing.pricing.feature_free_solves']() },
        { icon: LineChart, label: m['landing.pricing.feature_steps_graphs']() },
        { icon: Shapes, label: m['landing.pricing.feature_labs_free']() },
        { icon: Gift, label: m['landing.pricing.feature_first_video_free']() },
      ],
      comparison: {
        solves: m['landing.pricing.comparison.solves_free'](),
        steps: true,
        followups: true,
        hd: m['landing.pricing.comparison.first_free'](),
        expiration: '—',
      },
      buttonText: hasPaidPlan
        ? m['common.pricing.open_solver']()
        : m['common.pricing.start_free'](),
    };
  }

  function unlimitedPlan(period: Period): PricingPlan {
    const product = products[period];
    const videoLabel =
      period === 'weekly'
        ? m['landing.pricing.feature_videos_week']({
            renders: videos(period),
            credits: product.credits,
          })
        : period === 'monthly'
          ? m['landing.pricing.feature_videos_month']({
              renders: videos(period),
              credits: product.credits,
            })
          : m['landing.pricing.feature_videos_year']({
              renders: videos(period),
              credits: product.credits,
            });
    return {
      id: `unlimited-${period}`,
      name: m['landing.pricing.unlimited'](),
      description: m['landing.pricing.unlimited_desc'](),
      price: price(period),
      interval:
        period === 'weekly'
          ? m['common.pricing.per_week']()
          : period === 'monthly'
            ? m['common.pricing.per_month']()
            : m['common.pricing.per_year'](),
      // Auto-renewal is disclosed next to the price (docs/SOLVER_PLAN.md §8).
      priceNote:
        period === 'weekly'
          ? m['landing.pricing.note_weekly']({ price: price('weekly') })
          : period === 'monthly'
            ? m['landing.pricing.note_monthly']({
                price: price('monthly'),
                weekly: displayCents(
                  Math.round((product.priceInCents * 12) / 52),
                  product.currency,
                  locale
                ),
              })
            : m['landing.pricing.note_yearly']({
                price: price('yearly'),
                monthly: displayCents(
                  Math.round(product.priceInCents / 12),
                  product.currency,
                  locale
                ),
              }),
      featured: true,
      badge:
        period === 'yearly'
          ? m['landing.pricing.badge_best_value']()
          : m['landing.pricing.popular'](),
      features: [
        {
          icon: InfinityIcon,
          label: m['landing.pricing.feature_unlimited_solves'](),
        },
        { icon: LineChart, label: m['landing.pricing.feature_steps_graphs']() },
        { icon: Sparkles, label: m['landing.pricing.feature_followups']() },
        { icon: Film, label: videoLabel },
        { icon: Check, label: m['landing.pricing.feature_everything_free']() },
      ],
      comparison: {
        solves: m['landing.pricing.comparison.solves_unlimited'](),
        steps: true,
        followups: true,
        hd: videoLabel,
        expiration: m['landing.pricing.comparison.period_end'](),
      },
      productId: product.productId,
      buttonText: hasPaidPlan
        ? m['common.pricing.manage_plan']()
        : m['common.pricing.upgrade_unlimited'](),
    };
  }

  const groupLabel: Record<Period, string> = {
    weekly: m['landing.pricing.weekly'](),
    monthly: m['landing.pricing.monthly'](),
    yearly: m['landing.pricing.yearly'](),
  };
  const groups: PricingGroup[] = PERIODS.map((period) => ({
    key: period,
    label: groupLabel[period],
    ...(period === 'yearly'
      ? { note: m['landing.pricing.save_yearly']() }
      : {}),
    plans: [freePlan(period), unlimitedPlan(period)],
  }));

  const comparisonSections: PricingComparisonSection[] = [
    {
      label: m['landing.pricing.comparison.section_solver'](),
      rows: [
        { key: 'solves', label: m['landing.pricing.comparison.solves']() },
        { key: 'steps', label: m['landing.pricing.comparison.steps']() },
        {
          key: 'followups',
          label: m['landing.pricing.comparison.followups'](),
        },
      ],
    },
    {
      label: m['landing.pricing.comparison.section_video'](),
      rows: [
        { key: 'hd', label: m['landing.pricing.comparison.hd']() },
        {
          key: 'expiration',
          label: m['landing.pricing.comparison.expiration'](),
        },
      ],
    },
  ];

  const checkoutMutation = useMutation({
    mutationFn: ({
      plan,
      provider,
    }: {
      plan: PricingPlan;
      provider: PaymentProvider;
    }) =>
      apiPost<{ checkout_url?: string }>('/api/payment/checkout', {
        product_id: plan.productId,
        payment_provider: provider,
        redirect: localizeHref(checkoutReturnPath()),
        cancel_redirect: localizeHref('/pricing'),
      }),
    onSuccess: (data) => {
      if (!data?.checkout_url) {
        toast.error(m['common.pricing.checkout_failed']());
        setLoadingPlanId(null);
        setLoadingProvider(null);
        return;
      }
      window.location.href = data.checkout_url;
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError && error.status === 409
          ? m['common.pricing.checkout_busy']()
          : m['common.pricing.checkout_failed']()
      );
      setLoadingPlanId(null);
      setLoadingProvider(null);
    },
  });

  function startCheckout(plan: PricingPlan, provider: PaymentProvider) {
    setLoadingPlanId(plan.id);
    setLoadingProvider(provider);
    checkoutMutation.mutate({ plan, provider });
  }

  function handleCheckout(plan: PricingPlan) {
    if (!plan.productId) {
      router.push('/solve');
      return;
    }
    if (!session?.user) {
      router.push(
        `/sign-in?callbackUrl=${encodeURIComponent(`/pricing${window.location.search}`)}`
      );
      return;
    }
    if (viewerTier !== 'free') {
      router.push('/settings/billing');
      return;
    }
    if (!paymentsAvailable) {
      toast.error(m['common.pricing.payments_unavailable']());
      return;
    }

    const selectEnabled = configs.select_payment_enabled === 'true';
    const configuredDefault = providerQuery.data?.defaultProvider as
      | PaymentProvider
      | undefined;
    const defaultProvider =
      configuredDefault && enabledProviders.includes(configuredDefault)
        ? configuredDefault
        : enabledProviders[0];
    if (!defaultProvider) {
      toast.error(m['common.pricing.payments_unavailable']());
      return;
    }

    if (selectEnabled && enabledProviders.length > 1) {
      setPendingPlan(plan);
      setModalOpen(true);
      return;
    }
    startCheckout(plan, defaultProvider);
  }

  return (
    <section
      id="pricing"
      className="curvg-pricing-shell relative overflow-hidden"
    >
      <div className="curvg-coordinate-grid pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_82%)] opacity-30" />
      <div className="relative mx-auto w-full max-w-[1440px] px-5 sm:px-10">
        <div className="border-border bg-background/90 relative border-x">
          <div className="border-border relative flex min-h-[302px] flex-col items-center justify-center overflow-hidden border-b px-5 py-12 text-center sm:min-h-[388px] sm:px-10 sm:py-16">
            <div className="curvg-dotmatrix pointer-events-none absolute -top-12 left-[4%] size-60 opacity-20" />
            <div className="curvg-dotmatrix pointer-events-none absolute -right-10 bottom-1 size-56 opacity-15" />
            <span className="curvg-corner top-5 left-3 opacity-55" />
            <span className="curvg-corner right-3 bottom-5 rotate-180 opacity-55" />
            <p className="text-foreground relative font-mono text-xs font-medium tracking-normal">
              <span className="text-muted-foreground mr-2">《</span>
              <span className="text-primary">◎</span>{' '}
              {m['landing.pricing.eyebrow']()}
              <span className="text-muted-foreground ml-2">》</span>
            </p>
            <Heading className="relative mt-7 max-w-3xl text-[30px] leading-[1.2] font-semibold tracking-[0.01em] sm:text-[52px]">
              {title ?? m['landing.pricing.title']({ price: price('weekly') })}
            </Heading>
            <p className="text-muted-foreground relative mx-auto mt-6 max-w-xl text-base leading-6">
              {m['landing.pricing.description']()}
            </p>
          </div>
          <PricingTable
            planHeading={Heading === 'h1' ? 'h2' : 'h3'}
            groups={groups}
            defaultGroupKey="weekly"
            onCheckout={handleCheckout}
            loadingPlanId={loadingPlanId}
            comparisonEyebrow={m['landing.pricing.comparison.eyebrow']()}
            comparisonTitle={m['landing.pricing.comparison.title']()}
            comparisonDescription={m[
              'landing.pricing.comparison.description'
            ]()}
            comparisonSections={comparisonSections}
            billingPeriodLabel={m['landing.pricing.billing_period']()}
            includedLabel={m['landing.pricing.comparison.included']()}
            notIncludedLabel={m['landing.pricing.comparison.not_included']()}
            disabledPlanIds={
              checkoutMutation.isPending
                ? PERIODS.flatMap((period) => [
                    `free-${period}`,
                    `unlimited-${period}`,
                  ])
                : []
            }
          />
        </div>
      </div>

      <PaymentProviderModal
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open);
          if (!open && !checkoutMutation.isPending) {
            setPendingPlan(null);
            setLoadingPlanId(null);
            setLoadingProvider(null);
          }
        }}
        providers={enabledProviders}
        loadingProvider={loadingProvider}
        onSelect={(provider) => {
          if (pendingPlan) startCheckout(pendingPlan, provider);
        }}
        planName={pendingPlan?.name}
        price={pendingPlan?.price}
      />
    </section>
  );
}
