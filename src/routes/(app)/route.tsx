import { createFileRoute, Outlet } from '@tanstack/react-router';

import { AppShell } from '@/blocks/app-shell';

/**
 * The app frame (docs/NAVIGATION.md §3): the solver, the video studio and
 * the learning sections share one sidebar and open on its right. A layout
 * only; URLs are unchanged.
 */
export const Route = createFileRoute('/(app)')({
  component: AppLayout,
});

function AppLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
