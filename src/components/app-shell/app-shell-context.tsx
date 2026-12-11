import { createContext, useContext, useEffect, useId } from 'react';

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
export type AppShellApi = {
  /** Opens the sign-in wall, the paywall or the daily-limit note. */
  openWall: (reason: SolveBlockReason) => void;
  /** While any page asks for it, the sidebar shrinks to its icon rail. */
  requestRail: (key: string, on: boolean) => void;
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
