import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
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
import {
  clearPending,
  savePending,
  takePending,
  type PlanId,
} from '@/lib/pending-action';
import type { SolveBlockReason, SolveThreadsData } from '@/lib/solver/types';
import { m } from '@/paraglide/messages.js';
import { localizeHref } from '@/paraglide/runtime.js';
import { usePublicConfig } from '@/hooks/use-public-config';
import { AppFrame } from '@/components/app-shell/app-frame';
import {
  AppShellProvider,
  type AppShellApi,
  type WallContext,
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
  type SignInWallCopy,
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

/** "Monthly · $14.99/month", on the wall that stands before checkout. */
function checkoutItem(planId: PlanId): string {
  const chosen = paywallPlans().find((option) => option.id === planId);
  return chosen ? `${chosen.label} · ${chosen.price}${chosen.period}` : '';
}

type Wall = { reason: SolveBlockReason; context?: WallContext };

/** The sign-in wall says what the visitor gets, for what they were doing. */
function signInWallCopy(context: WallContext | undefined): SignInWallCopy {
  const from = context?.from ?? 'solve';
  const words: Record<WallContext['from'], { title: string; body: string }> = {
    solve: { title: m['solve.wall.title'](), body: m['solve.wall.body']() },
    photo: { title: m['solve.wall.title'](), body: m['solve.wall.body']() },
    practice: {
      title: m['solve.wall.practice_title'](),
      body: m['solve.wall.practice_body'](),
    },
    video: context?.pending
      ? {
          title: m['solve.wall.video_title'](),
          body: m['solve.wall.video_body'](),
        }
      : // Out of guest matches: there is a topic, but no film chosen yet.
        {
          title: m['solve.wall.video_more_title'](),
          body: m['solve.wall.video_more_body'](),
        },
    hd: {
      title: m['solve.wall.video_title'](),
      body: m['solve.wall.video_body'](),
    },
    checkout: {
      title: m['solve.wall.checkout_title'](),
      body: m['solve.wall.checkout_body'](),
    },
  };
  return {
    ...words[from],
    saved: m['solve.wall.saved'](),
    google: m['solve.wall.google'](),
    email: m['solve.wall.email'](),
    later: m['solve.wall.later'](),
  };
}

/** The line above the paywall title: why it opened. */
function paywallReason(from: WallContext['from'] | undefined): string {
  switch (from) {
    case 'solve':
    case 'photo':
      return m['solve.paywall.reason_limit']();
    case 'practice':
      return m['solve.paywall.reason_practice']();
    case 'video':
      return m['solve.paywall.reason_video']();
    case 'hd':
      return m['solve.paywall.reason_hd']();
    default:
      return m['solve.paywall.reason_upgrade']();
  }
}

/** What Unlimited includes, with what the visitor was after first. */
function paywallBenefits(from: WallContext['from'] | undefined): string[] {
  const solutions = m['solve.paywall.benefit_1']();
  const graphs = m['solve.paywall.benefit_2']();
  const checked = m['solve.paywall.benefit_3']();
  const videos = m['solve.paywall.benefit_4']();
  const history = m['solve.paywall.benefit_5']();
  const practice = m['solve.paywall.benefit_practice']();
  if (from === 'video' || from === 'hd')
    return [videos, solutions, practice, graphs, checked, history];
  if (from === 'practice')
    return [practice, solutions, checked, graphs, videos, history];
  return [solutions, graphs, checked, practice, videos, history];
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
  // Same key as the video studio: one request, and its deletes and new
  // videos show up here at once.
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
  const [wall, setWall] = useState<Wall | null>(null);
  const [plan, setPlan] = useState<PlanId>('weekly');
  const [checkoutPending, setCheckoutPending] = useState(false);
  const wallReturnTo = wall?.context?.returnTo ?? returnTo;

  const openWall = useCallback(
    (reason: SolveBlockReason, context?: WallContext) => {
      if (context?.pending) savePending(context.pending, context.returnTo);
      const from = context?.from ?? 'solve';
      if (reason === 'SIGN_IN_REQUIRED')
        trackSolveEvent('wall_signin_view', { from });
      else if (reason === 'UPGRADE_REQUIRED')
        trackSolveEvent('paywall_view', { from, reason: 'limit' });
      setWall({ reason, context });
    },
    []
  );

  // Closing a wall is a no: what waited behind it must not start later.
  const closeWall = () => {
    clearPending();
    setWall(null);
  };

  const openUpgrade = () => {
    trackSolveEvent('paywall_view', { reason: 'button' });
    setWall({ reason: 'UPGRADE_REQUIRED' });
  };

  const startCheckout = useCallback(async (planId: PlanId, back: string) => {
    setCheckoutPending(true);
    try {
      const data = await apiPost<{ checkout_url?: string }>(
        '/api/payment/checkout',
        {
          product_id: `unlimited_${planId}`,
          redirect: localizeHref(back),
          cancel_redirect: localizeHref(back),
        }
      );
      if (!data?.checkout_url) throw new Error('No checkout URL');
      window.location.href = data.checkout_url;
    } catch {
      toast.error(m['solve.paywall.checkout_failed']());
      setCheckoutPending(false);
    }
  }, []);

  const continueCheckout = () => {
    trackSolveEvent('paywall_click', { plan, from: wall?.context?.from });
    if (!signedIn) {
      openWall('SIGN_IN_REQUIRED', {
        from: 'checkout',
        item: checkoutItem(plan),
        pending: { kind: 'checkout', plan },
        returnTo: wallReturnTo,
      });
      return;
    }
    void startCheckout(plan, wallReturnTo);
  };

  // Back from sign-in with a plan already chosen: straight on to payment.
  const resumedCheckout = useRef(false);
  useEffect(() => {
    if (resumedCheckout.current || !user || !quota) return;
    resumedCheckout.current = true;
    const pending = takePending('checkout');
    if (!pending || quota.plan === 'paid') return;
    trackSolveEvent('resume_checkout', { plan: pending.plan });
    setPlan(pending.plan);
    setWall({ reason: 'UPGRADE_REQUIRED', context: { from: 'checkout' } });
    void startCheckout(pending.plan, returnTo);
  }, [user, quota, returnTo, startCheckout]);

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
  const [videoActions, setVideoActions] = useState<Record<string, string>>({});
  const setVideoAction = useCallback((key: string, href: string | null) => {
    setVideoActions((prev) => {
      if ((prev[key] ?? null) === href) return prev;
      const next = { ...prev };
      if (href) next[key] = href;
      else delete next[key];
      return next;
    });
  }, []);
  const api = useMemo<AppShellApi>(
    () => ({ openWall, requestRail, setVideoAction }),
    [openWall, requestRail, setVideoAction]
  );

  // ------------------------------------------------------------------ view
  const links = siteNavLinks();
  const items = links.map(navItem).filter((item) => item !== null);
  const tools = items.filter((item) => SECTIONS[item.href].group === 'tools');
  const learn = items.filter((item) => SECTIONS[item.href].group === 'learn');
  const copy = sidebarCopy();
  const logo = { src: envConfigs.app_logo, name: envConfigs.app_name };
  const signInHref = localizeHref(
    `/sign-in?callbackUrl=${encodeURIComponent(returnTo)}`
  );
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
  const onLearn = learn.some(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );
  const videoHref = Object.values(videoActions).at(-1) ?? '/creator';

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
          href: `/creator?animationId=${encodeURIComponent(video.id)}`,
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
      {onLearn ? (
        // Readers of a curve or a lab came for the subject, not for a plan:
        // the button offers its video instead.
        <Link
          href={videoHref}
          className={`${pill} bg-primary text-primary-foreground hover:opacity-90`}
        >
          <Clapperboard className="size-3.5" />
          {m['solve.chip_video']()}
        </Link>
      ) : !paid ? (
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
        open={wall?.reason === 'SIGN_IN_REQUIRED'}
        onOpenChange={(open) => !open && closeWall()}
        copy={signInWallCopy(wall?.context)}
        from={wall?.context?.from ?? 'solve'}
        item={wall?.context?.item}
        googleEnabled={googleEnabled}
        onGoogle={() => {
          trackSolveEvent('wall_signin_click', {
            method: 'google',
            from: wall?.context?.from,
          });
          void signIn.social({
            provider: 'google',
            callbackURL: localizeHref(wallReturnTo),
          });
        }}
        onEmail={() =>
          trackSolveEvent('wall_signin_click', {
            method: 'email',
            from: wall?.context?.from,
          })
        }
        emailHref={localizeHref(
          `/sign-up?callbackUrl=${encodeURIComponent(wallReturnTo)}`
        )}
      />
      <Paywall
        open={wall?.reason === 'UPGRADE_REQUIRED'}
        onOpenChange={(open) => !open && closeWall()}
        copy={{
          title: m['solve.paywall.title'](),
          subtitle: m['solve.paywall.subtitle'](),
          plans: paywallPlans(),
          benefitsTitle: m['solve.paywall.benefits_title'](),
          benefits: paywallBenefits(wall?.context?.from),
          cta: m['solve.paywall.cta'](),
          pending: m['solve.paywall.pending'](),
          renewal: (selected) =>
            m['solve.paywall.renewal']({
              price: selected.price,
              period: selected.period,
            }),
        }}
        reason={paywallReason(
          wall?.context?.from ??
            (quota && quota.remaining === 0 ? 'solve' : undefined)
        )}
        selected={plan}
        onSelect={setPlan}
        onContinue={continueCheckout}
        pending={checkoutPending}
      />
      {wall?.reason === 'DAILY_LIMIT' || wall?.reason === 'RATE_LIMITED' ? (
        <div className="fixed inset-x-0 bottom-24 z-50 flex justify-center px-4">
          <div className="bg-card flex items-center gap-3 rounded-full border px-4 py-2 text-sm shadow-lg">
            {m['solve.daily_limit']()}
            <button
              type="button"
              onClick={closeWall}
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
