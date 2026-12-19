import { useState, type ComponentType, type ReactNode } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  LogIn,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';

import { Link } from '@/core/i18n/navigation';
import { cn } from '@/lib/utils';
import { isCurrent } from '@/components/site-header';

/**
 * The app frame's left sidebar (docs/NAVIGATION.md §3): the page's "new"
 * action, the tools, the learning sections with the open section's pages
 * under it, the recent items of the current tool (problems, or videos on
 * /creator), then plan, account, language and theme. It is the only sidebar:
 * pages put their history here instead of drawing a second panel. Every link
 * stays inside the frame, so the content changes on the right and the
 * sidebar stays. `railed` shows only icons (56px); the drawer on phones is
 * the full sidebar with a close button.
 */

export type AppNavTone = 'amber' | 'blue' | 'green' | 'purple' | 'red';

export type AppNavItem = {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  tone: AppNavTone;
  /** The section's pages, listed under the item while it is open. */
  groups?: {
    title?: string;
    href?: string;
    links: { href: string; label: string }[];
  }[];
};

export type AppSidebarCopy = {
  home: string;
  tools: string;
  learn: string;
  collapse: string;
  expand: string;
  closeMenu: string;
  toggleSection: (label: string) => string;
  upgrade: string;
  signIn: string;
  quotaLeft: (left: number, limit: number) => string;
  quotaPaid: string;
  upgradeCardTitle: string;
  upgradeCardBody: string;
};

/** The top button: a new problem, or a new video on /creator. */
export type AppSidebarPrimary = { href: string; label: string };

export type AppSidebarRecentItem = {
  id: string;
  title: string;
  href: string;
  active: boolean;
  /** A dot after the title while it is being made, or when it stopped. */
  state?: 'busy' | 'failed';
  stateLabel?: string;
};

export type AppSidebarRecent = {
  heading: string;
  empty: string;
  items: readonly AppSidebarRecentItem[];
  /** Set to offer a delete button on each row. */
  onDelete?: (id: string) => void;
  deleteLabel?: string;
};

export type AppSidebarQuota = {
  plan: string;
  remaining: number;
  limit: number;
};

const TONES: Record<AppNavTone, string> = {
  amber: 'bg-[rgba(201,128,15,0.14)] text-[#9a5f08] dark:text-[#ffcf85]',
  blue: 'bg-[rgba(47,111,208,0.12)] text-[#2f6fd0] dark:text-[#6fb2ff]',
  green: 'bg-[rgba(47,143,78,0.12)] text-[#2f8f4e] dark:text-[#5fe08f]',
  purple: 'bg-[rgba(124,77,200,0.12)] text-[#7c4dc8] dark:text-[#b89cff]',
  red: 'bg-[rgba(208,69,47,0.12)] text-[#c0412c] dark:text-[#ff9a86]',
};

function ToneIcon({
  item,
  size = 'sm',
}: {
  item: AppNavItem;
  size?: 'sm' | 'md';
}) {
  const Icon = item.icon;
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-md',
        size === 'sm' ? 'size-6' : 'size-8',
        TONES[item.tone]
      )}
    >
      <Icon className={size === 'sm' ? 'size-3.5' : 'size-4'} />
    </span>
  );
}

/** A section is current on its hub and on every page listed under it. */
function sectionCurrent(item: AppNavItem, pathname: string) {
  return (
    isCurrent(item.href, pathname) ||
    !!item.groups?.some(
      (group) =>
        (group.href && isCurrent(group.href, pathname)) ||
        group.links.some((link) => isCurrent(link.href.split('#')[0], pathname))
    )
  );
}

export function AppSidebar({
  copy,
  logo,
  tools,
  learn,
  pathname,
  primary,
  recent,
  quota,
  signedIn,
  account,
  settings,
  railed,
  variant,
  signInHref,
  onToggleRail,
  onClose,
  onUpgrade,
}: {
  copy: AppSidebarCopy;
  logo: { src: string; name: string };
  tools: readonly AppNavItem[];
  learn: readonly AppNavItem[];
  pathname: string;
  primary: AppSidebarPrimary;
  recent: AppSidebarRecent;
  quota?: AppSidebarQuota;
  signedIn: boolean;
  /** The user menu, or nothing for guests (they get the sign-in link). */
  account?: ReactNode;
  /** Language and theme switches. */
  settings: ReactNode;
  railed: boolean;
  variant: 'desktop' | 'drawer';
  signInHref: string;
  onToggleRail: () => void;
  onClose: () => void;
  onUpgrade: () => void;
}) {
  const [manual, setManual] = useState<Record<string, boolean>>({});
  const paid = quota?.plan === 'paid';
  const iconButton =
    'hover:bg-muted text-muted-foreground hover:text-foreground inline-flex size-9 items-center justify-center rounded-lg transition-colors';

  if (railed && variant === 'desktop') {
    return (
      <nav className="flex w-full flex-col items-center gap-1 py-3">
        <button
          type="button"
          onClick={onToggleRail}
          className={iconButton}
          aria-label={copy.expand}
          title={copy.expand}
        >
          <PanelLeftOpen className="size-4" />
        </button>
        <Link
          href={primary.href}
          className={iconButton}
          aria-label={primary.label}
          title={primary.label}
        >
          <Plus className="size-4" />
        </Link>
        <span className="bg-border my-1.5 h-px w-6" aria-hidden />
        {[...tools, ...learn].map((item) => {
          const current = sectionCurrent(item, pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              title={item.label}
              aria-current={current ? 'page' : undefined}
              className={cn(
                'inline-flex size-10 items-center justify-center rounded-lg transition-colors',
                current
                  ? 'bg-accent ring-primary/30 ring-1'
                  : 'hover:bg-muted/70'
              )}
            >
              <ToneIcon item={item} size="md" />
            </Link>
          );
        })}
        <div className="mt-auto flex flex-col items-center gap-1.5">
          {!paid ? (
            <button
              type="button"
              onClick={onUpgrade}
              className="bg-primary text-primary-foreground inline-flex size-9 items-center justify-center rounded-full hover:opacity-90"
              aria-label={copy.upgrade}
              title={copy.upgrade}
            >
              <Sparkles className="size-4" />
            </button>
          ) : null}
          {account ?? (
            <a
              href={signInHref}
              className="bg-card hover:bg-muted inline-flex size-9 items-center justify-center rounded-full border"
              aria-label={copy.signIn}
              title={copy.signIn}
            >
              <LogIn className="size-4" />
            </a>
          )}
        </div>
      </nav>
    );
  }

  const row =
    'flex h-9 w-full min-w-0 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors';

  const renderItem = (item: AppNavItem) => {
    const current = sectionCurrent(item, pathname);
    const open = (manual[item.href] ?? current) && !!item.groups?.length;
    return (
      <li key={item.href}>
        <div className="relative">
          <Link
            href={item.href}
            onClick={onClose}
            aria-current={isCurrent(item.href, pathname) ? 'page' : undefined}
            className={cn(
              row,
              item.groups?.length && 'pr-9',
              current
                ? 'bg-accent text-accent-foreground font-medium'
                : 'hover:bg-muted'
            )}
          >
            <ToneIcon item={item} />
            <span className="truncate">{item.label}</span>
          </Link>
          {item.groups?.length ? (
            <button
              type="button"
              onClick={() =>
                setManual((prev) => ({ ...prev, [item.href]: !open }))
              }
              aria-expanded={open}
              aria-label={copy.toggleSection(item.label)}
              className="text-muted-foreground hover:text-foreground hover:bg-background/70 absolute top-1/2 right-1 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-md"
            >
              <ChevronDown
                className={cn(
                  'size-3.5 transition-transform',
                  open && 'rotate-180'
                )}
              />
            </button>
          ) : null}
        </div>
        {open ? (
          <ul className="border-border/80 mt-0.5 mb-1.5 ml-[21px] border-l pl-2">
            {item.groups!.flatMap((group, g) => [
              ...(group.title
                ? [
                    <li key={`g${g}`} className="pt-1.5 first:pt-0.5">
                      {group.href ? (
                        <Link
                          href={group.href}
                          onClick={onClose}
                          className="text-muted-foreground hover:text-foreground block px-2 py-1 text-[11px] font-medium tracking-wider uppercase"
                        >
                          {group.title}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground block px-2 py-1 text-[11px] font-medium tracking-wider uppercase">
                          {group.title}
                        </span>
                      )}
                    </li>,
                  ]
                : []),
              ...group.links.map((link) => {
                const here =
                  isCurrent(link.href.split('#')[0], pathname) &&
                  !link.href.includes('#');
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      onClick={onClose}
                      aria-current={here ? 'page' : undefined}
                      className={cn(
                        'block truncate rounded-md px-2 py-1 text-[13px] transition-colors',
                        here
                          ? 'text-foreground bg-muted font-medium'
                          : 'text-muted-foreground hover:text-foreground hover:bg-muted/70'
                      )}
                    >
                      {link.label}
                    </Link>
                  </li>
                );
              }),
            ])}
          </ul>
        ) : null}
      </li>
    );
  };

  return (
    <nav className="flex h-full w-full min-w-0 flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between px-3">
        <Link
          href="/"
          onClick={onClose}
          className="flex items-center gap-2 font-semibold"
          aria-label={copy.home}
        >
          <img src={logo.src} alt="" className="size-7 rounded-lg" />
          <span className="font-heading text-lg">{logo.name}</span>
        </Link>
        {variant === 'desktop' ? (
          <button
            type="button"
            onClick={onToggleRail}
            className="hover:bg-muted text-muted-foreground hover:text-foreground inline-flex size-8 items-center justify-center rounded-lg"
            aria-label={copy.collapse}
            title={copy.collapse}
          >
            <PanelLeftClose className="size-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="hover:bg-muted inline-flex size-8 items-center justify-center rounded-lg"
            aria-label={copy.closeMenu}
          >
            <ChevronLeft className="size-4" />
          </button>
        )}
      </div>

      <div className="shrink-0 px-2">
        <Link
          href={primary.href}
          onClick={onClose}
          className={cn(row, 'bg-muted/70 hover:bg-muted font-medium')}
        >
          <Plus className="size-4" />
          {primary.label}
        </Link>
      </div>

      <div className="mt-2 min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        <p className="text-muted-foreground px-2.5 pt-2 pb-1 text-[11px] font-medium tracking-wider uppercase">
          {copy.tools}
        </p>
        <ul>{tools.map(renderItem)}</ul>

        <p className="text-muted-foreground px-2.5 pt-3 pb-1 text-[11px] font-medium tracking-wider uppercase">
          {copy.learn}
        </p>
        <ul>{learn.map(renderItem)}</ul>

        <p className="text-muted-foreground px-2.5 pt-3 pb-1 text-[11px] font-medium tracking-wider uppercase">
          {recent.heading}
        </p>
        {recent.items.length === 0 ? (
          <p className="text-muted-foreground px-2.5 py-1 text-xs">
            {recent.empty}
          </p>
        ) : (
          <ul>
            {recent.items.map((item) => (
              <li key={item.id} className="group relative">
                <Link
                  href={item.href}
                  onClick={onClose}
                  aria-current={item.active ? 'page' : undefined}
                  className={cn(
                    'flex h-9 w-full min-w-0 items-center gap-2 rounded-lg pl-2.5 text-left text-sm transition-colors',
                    recent.onDelete ? 'pr-8' : 'pr-2.5',
                    item.active ? 'bg-muted font-medium' : 'hover:bg-muted/70'
                  )}
                  title={item.title}
                >
                  <span className="min-w-0 flex-1 truncate">{item.title}</span>
                  {item.state ? (
                    <span
                      className={cn(
                        'size-1.5 shrink-0 rounded-full',
                        item.state === 'busy'
                          ? 'bg-primary animate-pulse motion-reduce:animate-none'
                          : 'bg-destructive/70'
                      )}
                      title={item.stateLabel}
                      aria-label={item.stateLabel}
                      role="img"
                    />
                  ) : null}
                </Link>
                {recent.onDelete ? (
                  <button
                    type="button"
                    onClick={() => recent.onDelete?.(item.id)}
                    className="text-muted-foreground hover:text-destructive absolute top-1/2 right-1.5 hidden size-6 -translate-y-1/2 items-center justify-center rounded group-hover:inline-flex focus-visible:inline-flex"
                    aria-label={recent.deleteLabel}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="shrink-0 border-t p-3">
        {paid ? (
          <p className="text-muted-foreground text-xs">{copy.quotaPaid}</p>
        ) : (
          <div className="bg-card rounded-xl border p-3">
            <p className="text-sm font-semibold">{copy.upgradeCardTitle}</p>
            <p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">
              {copy.upgradeCardBody}
            </p>
            {quota ? (
              <p className="mt-2 font-mono text-[11px] tabular-nums">
                {copy.quotaLeft(quota.remaining, quota.limit)}
              </p>
            ) : null}
            <button
              type="button"
              onClick={onUpgrade}
              className="bg-foreground text-background mt-2.5 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-full text-xs font-medium hover:opacity-90"
            >
              <Sparkles className="size-3.5" />
              {copy.upgrade}
            </button>
          </div>
        )}
        <div className="mt-2.5 flex items-center gap-1">
          {account ??
            (!signedIn ? (
              <a
                href={signInHref}
                className="bg-card hover:bg-muted inline-flex h-8 items-center rounded-full border px-3.5 text-[13px] font-medium"
              >
                {copy.signIn}
              </a>
            ) : null)}
          <div className="ml-auto flex items-center">{settings}</div>
        </div>
      </div>
    </nav>
  );
}
