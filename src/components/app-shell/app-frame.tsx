import { useEffect, type ReactNode } from 'react';
import { Menu } from 'lucide-react';

import { Link } from '@/core/i18n/navigation';
import { cn } from '@/lib/utils';

/**
 * The app frame (docs/NAVIGATION.md §3): a sticky left sidebar (240px, or a
 * 56px icon rail) beside the page, which scrolls with the document. On
 * phones the sidebar is a drawer and a 52px bar sits on top; pages size
 * full-height views with `calc(100dvh - var(--app-bar-h))`.
 */
export function AppFrame({
  sidebar,
  drawer,
  railed,
  drawerOpen,
  onDrawerChange,
  logo,
  homeLabel,
  menuLabel,
  closeLabel,
  barActions,
  children,
}: {
  /** The desktop sidebar (rendered in either width). */
  sidebar: ReactNode;
  /** The same sidebar laid out for the phone drawer. */
  drawer: ReactNode;
  railed: boolean;
  drawerOpen: boolean;
  onDrawerChange: (open: boolean) => void;
  logo: { src: string; name: string };
  homeLabel: string;
  menuLabel: string;
  closeLabel: string;
  /** Right side of the phone bar: new problem, upgrade or sign in. */
  barActions?: ReactNode;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) =>
      e.key === 'Escape' && onDrawerChange(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen, onDrawerChange]);

  return (
    <div className="curvg-app bg-background text-foreground flex min-h-dvh">
      <aside
        className={cn(
          'bg-sidebar sticky top-0 z-30 hidden h-dvh shrink-0 border-r transition-[width] duration-200 md:flex',
          railed ? 'w-14' : 'w-60'
        )}
      >
        {sidebar}
      </aside>

      {drawerOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label={closeLabel}
            className="absolute inset-0 bg-black/30"
            onClick={() => onDrawerChange(false)}
          />
          <aside className="bg-sidebar absolute inset-y-0 left-0 flex w-[17rem] max-w-[85vw] border-r shadow-xl">
            {drawer}
          </aside>
        </div>
      ) : null}

      <div className="curvg-app-main flex min-w-0 flex-1 flex-col">
        <div className="bg-background/95 sticky top-0 z-40 flex h-[var(--app-bar-h)] shrink-0 items-center gap-1 border-b px-2 backdrop-blur md:hidden">
          <button
            type="button"
            onClick={() => onDrawerChange(true)}
            className="hover:bg-muted inline-flex size-9 items-center justify-center rounded-lg"
            aria-label={menuLabel}
          >
            <Menu className="size-5" />
          </button>
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold"
            aria-label={homeLabel}
          >
            <img src={logo.src} alt="" className="size-6 rounded-md" />
            <span className="font-heading text-base">{logo.name}</span>
          </Link>
          <div className="ml-auto flex items-center gap-1.5">{barActions}</div>
        </div>
        {children}
      </div>
    </div>
  );
}
