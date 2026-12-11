import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';
import { Footer } from '@/blocks/footer';
import { Header } from '@/blocks/header';
import { useAppShell } from '@/components/app-shell/app-shell-context';

/**
 * Every public page's scaffold: the framed paper shell, a <main> that fills
 * the height, and the footer. On its own it adds the sticky site header;
 * inside the app frame (solver, studio, labs, curves, wonders) the sidebar
 * is the navigation, so there is no header (docs/NAVIGATION.md §3).
 * `mainClassName` adds page padding or a frame; it never replaces `flex-1`.
 */
export function SitePage({
  children,
  mainClassName,
}: {
  children: ReactNode;
  mainClassName?: string;
}) {
  const inApp = useAppShell() !== null;
  return (
    <div
      className={cn(
        'curvg-page-shell bg-background text-foreground flex flex-col',
        inApp
          ? 'curvg-page-shell--app min-h-[calc(100dvh-var(--app-bar-h))]'
          : 'min-h-screen'
      )}
    >
      {inApp ? null : <Header />}
      <main className={cn('flex-1', mainClassName)}>{children}</main>
      <Footer />
    </div>
  );
}
