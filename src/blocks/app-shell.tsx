import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useMatches } from '@tanstack/react-router';
import {
  Calculator,
  Clapperboard,
  ClipboardList,
  FlaskConical,
  FunctionSquare,
  Orbit,
  Plus,
  Sigma,
  Sparkles,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

import { signIn, useSession } from '@/core/auth/client';
import { Link, useRouter } from '@/core/i18n/navigation';
import { envConfigs } from '@/config';
import { pricingCatalog } from '@/config/pricing';
import { isAnimationBusy, type AnimationSummary } from '@/lib/animation';
import { apiDelete, apiGet, apiPost } from '@/lib/api-client';
import type { SolveBlockReason, SolveThreadsData } from '@/lib/solver/types';
import { m } from '@/paraglide/messages.js';
import { localizeHref } from '@/paraglide/runtime.js';
import { usePublicConfig } from '@/hooks/use-public-config';
import { AppFrame } from '@/components/app-shell/app-frame';
import {
  AppShellProvider,
  type AppShellApi,
} from '@/components/app-shell/app-shell-context';
import {
  AppSidebar,
  type AppNavItem,
  type AppSidebarCopy,
  type AppSidebarPrimary,
  type AppSidebarRecent,
} from '@/components/app-shell/app-sidebar';
import { LocaleSelector } from '@/components/locale-selector';
import type { NavLink } from '@/components/site-header';
import { SiteUserMenu } from '@/components/site-user-menu';
import {
  Paywall,
  SignInWall,
  type PaywallPlan,
} from '@/components/solver/solve-walls';
import { trackSolveEvent } from '@/components/solver/track';
import { ThemeToggle } from '@/components/theme-toggle';

import { siteNavLinks } from './site-nav';

/**
 * The app frame around the solver, the video studio and the learning
 * sections (labs, curves, wonders): one sidebar, the page on the right
 * (docs/NAVIGATION.md §3). The sidebar is built from `siteNavLinks()`, the
 * same list as the site header, so both always show the same sections. The
 * sign-in wall and the paywall live here, so "Upgrade" works on any page and
 * checkout comes back to the page it started from.
 */

const RAIL_KEY = 'curvg.sidebar.rail';
/** Recent rows in the sidebar; the full list is one click away on the page. */
const RECENT_LIMIT = 20;

/** Tools first, then the learning sections; pricing is the paywall here. */
const SECTIONS: Record<
  string,
  {
    group: 'tools' | 'learn';
    icon: AppNavItem['icon'];
    tone: AppNavItem['tone'];
  }
> = {
  '/solve': { group: 'tools', icon: Sigma, tone: 'amber' },
  '/practice-tests': { group: 'tools', icon: ClipboardList, tone: 'green' },
  '/calculators': { group: 'tools', icon: Calculator, tone: 'purple' },
  '/creator': { group: 'tools', icon: Clapperboard, tone: 'blue' },
  '/labs': { group: 'learn', icon: FlaskConical, tone: 'green' },
  '/wonders': { group: 'learn', icon: Orbit, tone: 'red' },
  '/curves': { group: 'learn', icon: FunctionSquare, tone: 'purple' },
};

function navItem(link: NavLink): AppNavItem | null {
  const section = SECTIONS[link.href];
  if (!section) return null;
  return {
    href: link.href,
    label: link.label,
    icon: section.icon,
    tone: section.tone,
    groups: link.menu?.groups.map((group) => ({
      title: group.title,
      href: group.href,
      links: group.links.map(({ href, label }) => ({ href, label })),
    })),
  };
}

function sidebarCopy(): AppSidebarCopy {
  return {
    home: m['app.home'](),
    tools: m['solve.tools'](),
    learn: m['solve.learn'](),
    collapse: m['solve.collapse'](),
    expand: m['solve.expand'](),
    closeMenu: m['common.nav.close_menu'](),
    toggleSection: (label) => m['app.toggle_section']({ label }),
    upgrade: m['solve.upgrade'](),
    signIn: m['solve.sign_in'](),
    quotaLeft: (left, limit) =>
      m['solve.quota_left']({ left: String(left), limit: String(limit) }),
    quotaPaid: m['solve.quota_paid'](),
    upgradeCardTitle: m['solve.upgrade_card_title'](),
    upgradeCardBody: m['solve.upgrade_card_body'](),
  };
}

function price(productId: string): string {
  const cents = pricingCatalog[productId]?.priceInCents ?? 0;
  return '$' + (cents / 100).toFixed(2);
}

function paywallPlans(): PaywallPlan[] {
  return [
    {
      id: 'monthly',
      label: m['solve.paywall.monthly'](),
      price: price('unlimited_monthly'),
      period: m['solve.paywall.per_month'](),
      note: m['solve.paywall.monthly_note'](),
    },
    {
      id: 'weekly',
      label: m['solve.paywall.weekly'](),
      price: price('unlimited_weekly'),
      period: m['solve.paywall.per_week'](),
      badge: m['solve.paywall.popular'](),
      note: m['solve.paywall.weekly_note'](),
    },
    {
      id: 'yearly',
      label: m['solve.paywall.yearly'](),
      price: price('unlimited_yearly'),
      period: m['solve.paywall.per_year'](),
      note: m['solve.paywall.yearly_note'](),
    },
  ];
}

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const pathname = location.pathname;
  const search = location.search as Record<string, unknown>;
  const activeThreadId =
    pathname === '/solve' && typeof search.t === 'string'
      ? search.t
      : undefined;
  // On the video maker the sidebar lists videos instead of problems.
  const onCreator = pathname === '/creator';
  const activeAnimationId =
    onCreator && typeof search.animationId === 'string'
      ? search.animationId
      : undefined;
  const returnTo = location.href;
  const queryClient = useQueryClient();
  const router = useRouter();
  const { data: session } = useSession();
  const user = session?.user;
  const { data: configs } = usePublicConfig();
  const googleEnabled = configs?.google_auth_enabled === 'true';

  const threadsQuery = useQuery({
    queryKey: ['solve-threads'],
    queryFn: () => apiGet<SolveThreadsData>('/api/solve/threads'),
    staleTime: 30_000,
  });
  const quota = threadsQuery.data?.quota;
  const signedIn = threadsQuery.data?.signedIn ?? !!user;
  // Same key as the video studio and the beta workspace: one request, and
  // their renames, deletes and new videos show up here at once.
  const videosQuery = useQuery({
    queryKey: ['animations', user?.id],
    queryFn: () => apiGet<AnimationSummary[]>('/api/animations'),
    enabled: onCreator && !!user,
  });

  // --------------------------------------------------------------- sidebar
  const routeRail = useMatches({
    select: (matches) => matches.some((match) => match.staticData?.appRail),
  });
  const [requests, setRequests] = useState<Set<string>>(() => new Set());
  const [preferRail, setPreferRail] = useState(false);
  const [override, setOverride] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const wantsRail = routeRail || requests.size > 0;
  const railed = wantsRail ? !override : preferRail;

  useEffect(() => {
    try {
      setPreferRail(window.localStorage.getItem(RAIL_KEY) === '1');
    } catch {}
  }, []);
  // Each page starts from its own default; a phone drawer never stays open.
  useEffect(() => {
    setOverride(false);
    setDrawerOpen(false);
  }, [pathname]);

  const toggleRail = () => {
    if (wantsRail) {
      setOverride((value) => !value);
      return;
    }
    setPreferRail((value) => {
      try {
        window.localStorage.setItem(RAIL_KEY, value ? '0' : '1');
      } catch {}
      return !value;
    });
  };

  // ----------------------------------------------------------------- walls
  const [wall, setWall] = useState<SolveBlockReason | null>(null);
  const [plan, setPlan] = useState<PaywallPlan['id']>('weekly');
  const [checkoutPending, setCheckoutPending] = useState(false);

  const openUpgrade = () => {
    trackSolveEvent('paywall_view', { reason: 'button' });
    setWall('UPGRADE_REQUIRED');
  };

  const continueCheckout = async () => {
    trackSolveEvent('paywall_click', { plan });
    if (!signedIn) {
      setWall('SIGN_IN_REQUIRED');
      return;
    }
    setCheckoutPending(true);
    try {
      const data = await apiPost<{ checkout_url?: string }>(
        '/api/payment/checkout',
        {
          product_id: `unlimited_${plan}`,
          redirect: localizeHref(returnTo),
          cancel_redirect: localizeHref(returnTo),
        }
      );
      if (!data?.checkout_url) throw new Error('No checkout URL');
      window.location.href = data.checkout_url;
    } catch {
      toast.error(m['solve.paywall.checkout_failed']());
    } finally {
      setCheckoutPending(false);
    }
  };

  const deleteThread = async (id: string) => {
    await apiDelete(`/api/solve/threads/${id}`).catch(() => undefined);
    if (id === activeThreadId) router.push('/solve');
    void queryClient.invalidateQueries({ queryKey: ['solve-threads'] });
  };

  const requestRail = useCallback((key: string, on: boolean) => {
    setRequests((prev) => {
      if (prev.has(key) === on) return prev;
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);
  const api = useMemo<AppShellApi>(
    () => ({ openWall: setWall, requestRail }),
    [requestRail]
  );

  // ------------------------------------------------------------------ view
  const links = siteNavLinks();
  const items = links.map(navItem).filter((item) => item !== null);
  const tools = items.filter((item) => SECTIONS[item.href].group === 'tools');
  const learn = items.filter((item) => SECTIONS[item.href].group === 'learn');
  const copy = sidebarCopy();
  const logo = { src: envConfigs.app_logo, name: envConfigs.app_name };
  const signInHref = `/sign-in?callbackUrl=${encodeURIComponent(returnTo)}`;
  const account = user ? (
    <SiteUserMenu
      name={user.name || m['common.nav.user']()}
      email={user.email}
      image={user.image}
    />
  ) : undefined;
  const settings = (
    <>
      <LocaleSelector switchLabel={m['common.nav.switch_language']()} />
      <ThemeToggle label={m['common.nav.toggle_theme']()} />
    </>
  );
  const paid = quota?.plan === 'paid';

  const primary: AppSidebarPrimary = onCreator
    ? { href: '/creator', label: m['app.new_video']() }
    : { href: '/solve', label: m['solve.new_problem']() };
  const recent: AppSidebarRecent = onCreator
    ? {
        heading: m['app.recent_videos'](),
        empty: m['app.recent_videos_empty'](),
        items: (videosQuery.data ?? []).slice(0, RECENT_LIMIT).map((video) => ({
          id: video.id,
          title: video.title,
          // Beta videos open straight in the beta workspace, without a
          // detour through the template studio while the video loads.
          href: video.beta
            ? `/creator?animationId=${encodeURIComponent(video.id)}&mode=beta`
            : `/creator?animationId=${encodeURIComponent(video.id)}`,
          active: video.id === activeAnimationId,
          state: isAnimationBusy(video.status)
            ? 'busy'
            : video.status === 'failed'
              ? 'failed'
              : undefined,
          stateLabel: isAnimationBusy(video.status)
            ? m['app.video_busy']()
            : video.status === 'failed'
              ? m['app.video_failed']()
              : undefined,
        })),
      }
    : {
        heading: m['solve.recent'](),
        empty: m['solve.recent_empty'](),
        items: (threadsQuery.data?.threads ?? []).map((thread) => ({
          id: thread.id,
          title: thread.title,
          href: `/solve?t=${thread.id}`,
          active: pathname === '/solve' && thread.id === activeThreadId,
        })),
        onDelete: (id) => void deleteThread(id),
        deleteLabel: m['solve.delete_thread'](),
      };

  const sidebar = (variant: 'desktop' | 'drawer') => (
    <AppSidebar
      copy={copy}
      logo={logo}
      tools={tools}
      learn={learn}
      pathname={pathname}
      primary={primary}
      recent={recent}
      quota={quota}
      signedIn={signedIn}
      account={account}
      settings={settings}
      railed={variant === 'desktop' && railed}
      variant={variant}
      signInHref={signInHref}
      onToggleRail={toggleRail}
      onClose={() => setDrawerOpen(false)}
      onUpgrade={openUpgrade}
    />
  );

  const pill =
    'inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium';
  const barActions = (
    <>
      {activeThreadId || activeAnimationId ? (
        <Link
          href={primary.href}
          className="hover:bg-muted inline-flex size-9 items-center justify-center rounded-lg"
          aria-label={primary.label}
        >
          <Plus className="size-5" />
        </Link>
      ) : null}
      {!paid ? (
        <button
          type="button"
          onClick={openUpgrade}
          className={`${pill} bg-primary text-primary-foreground hover:opacity-90`}
        >
          <Sparkles className="size-3.5" />
          {copy.upgrade}
        </button>
      ) : null}
      {!signedIn ? (
        <a
          href={signInHref}
          className={`${pill} bg-card hover:bg-muted border`}
        >
          {copy.signIn}
        </a>
      ) : null}
    </>
  );

  return (
    <AppShellProvider value={api}>
      <AppFrame
        sidebar={sidebar('desktop')}
        drawer={sidebar('drawer')}
        railed={railed}
        drawerOpen={drawerOpen}
        onDrawerChange={setDrawerOpen}
        logo={logo}
        homeLabel={copy.home}
        menuLabel={m['solve.open_menu']()}
        closeLabel={copy.closeMenu}
        barActions={barActions}
      >
        {children}
      </AppFrame>

      <SignInWall
        open={wall === 'SIGN_IN_REQUIRED'}
        onOpenChange={(open) => !open && setWall(null)}
        copy={{
          title: m['solve.wall.title'](),
          body: m['solve.wall.body'](),
          google: m['solve.wall.google'](),
          email: m['solve.wall.email'](),
          later: m['solve.wall.later'](),
        }}
        googleEnabled={googleEnabled}
        onGoogle={() => {
          trackSolveEvent('wall_signin_click', { method: 'google' });
          void signIn.social({ provider: 'google', callbackURL: returnTo });
        }}
        emailHref={`/sign-up?callbackUrl=${encodeURIComponent(returnTo)}`}
      />
      <Paywall
        open={wall === 'UPGRADE_REQUIRED'}
        onOpenChange={(open) => !open && setWall(null)}
        copy={{
          title: m['solve.paywall.title'](),
          subtitle: m['solve.paywall.subtitle'](),
          reasonLimit: m['solve.paywall.reason_limit'](),
          reasonUpgrade: m['solve.paywall.reason_upgrade'](),
          plans: paywallPlans(),
          benefitsTitle: m['solve.paywall.benefits_title'](),
          benefits: [
            m['solve.paywall.benefit_1'](),
            m['solve.paywall.benefit_2'](),
            m['solve.paywall.benefit_3'](),
            m['solve.paywall.benefit_4'](),
            m['solve.paywall.benefit_5'](),
          ],
          cta: m['solve.paywall.cta'](),
          renewal: (selected) =>
            m['solve.paywall.renewal']({
              price: selected.price,
              period: selected.period,
            }),
        }}
        reason={quota && quota.remaining === 0 ? 'limit' : 'upgrade'}
        selected={plan}
        onSelect={setPlan}
        onContinue={() => void continueCheckout()}
        pending={checkoutPending}
      />
      {wall === 'DAILY_LIMIT' || wall === 'RATE_LIMITED' ? (
        <div className="fixed inset-x-0 bottom-24 z-50 flex justify-center px-4">
          <div className="bg-card flex items-center gap-3 rounded-full border px-4 py-2 text-sm shadow-lg">
            {m['solve.daily_limit']()}
            <button
              type="button"
              onClick={() => setWall(null)}
              aria-label={m['solve.close_panel']()}
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      ) : null}
    </AppShellProvider>
  );
}
