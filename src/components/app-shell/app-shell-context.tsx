import { createContext, useContext, useEffect, useId } from 'react';

import type { PendingAction } from '@/lib/pending-action';
import type { SolveBlockReason } from '@/lib/solver/types';

declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    /**
     * The page needs the width: the app frame renders its sidebar as the
     * icon rail from the server on (lab chapters, wonder stages).
     */
    appRail?: boolean;
  }
}

/**
 * What a page inside the app frame (docs/NAVIGATION.md §3) can ask of it.
 * `null` outside the frame, so shared pieces like `SitePage` can tell which
 * shell they are in.
 */
export type WallContext = {
  /** What the visitor was doing; the wall's words follow it. */
  from: 'solve' | 'photo' | 'practice' | 'video' | 'hd' | 'checkout';
  /** The thing waiting behind the wall ("y = x^2 - 4"), shown on it. */
  item?: string;
  /** Picked up again after sign-in; dropped when the wall is closed. */
  pending?: PendingAction;
  /** Where sign-in and checkout come back to (locale-free); default here. */
  returnTo?: string;
};

export type AppShellApi = {
  /** Opens the sign-in wall, the paywall or the daily-limit note. */
  openWall: (reason: SolveBlockReason, context?: WallContext) => void;
  /** While any page asks for it, the sidebar shrinks to its icon rail. */
  requestRail: (key: string, on: boolean) => void;
  /** The page's own "Make a video" link for the top bar (null: none). */
  setVideoAction: (key: string, href: string | null) => void;
};

const AppShellContext = createContext<AppShellApi | null>(null);

export const AppShellProvider = AppShellContext.Provider;

export function useAppShell(): AppShellApi | null {
  return useContext(AppShellContext);
}

/**
 * Shrinks the sidebar to its icon rail while `on` (a side panel is open, a
 * wide workspace needs the room). Pages that always need it say so in the
 * route's `staticData.appRail` instead, so the server renders the rail.
 */
export function useSidebarRail(on: boolean) {
  const shell = useAppShell();
  const key = useId();
  useEffect(() => {
    if (!shell) return;
    shell.requestRail(key, on);
    return () => shell.requestRail(key, false);
  }, [shell, key, on]);
}

/**
 * Points the top bar's "Make a video" button at this page's subject: the
 * curve, lab chapter or story on screen, already filled in.
 */
export function useVideoAction(href: string | undefined) {
  const shell = useAppShell();
  const key = useId();
  useEffect(() => {
    if (!shell) return;
    // A curve's link follows its sliders; the frame only needs where they
    // stop, not a render per step of the drag.
    const timer = window.setTimeout(
      () => shell.setVideoAction(key, href ?? null),
      150
    );
    return () => window.clearTimeout(timer);
  }, [shell, key, href]);
  useEffect(() => {
    if (!shell) return;
    return () => shell.setVideoAction(key, null);
  }, [shell, key]);
}
