import { useEffect, useRef } from 'react';

import { getAuthClient, useSession } from '@/core/auth/client';
import { pendingReturnTo } from '@/lib/pending-action';
import { localizeHref } from '@/paraglide/runtime.js';
import { usePublicConfig } from '@/hooks/use-public-config';

/**
 * Signed in through the prompt: carry on where the visitor was. A saved
 * action's page first, then an auth page's `callbackUrl`, else this page.
 */
function continueAfterSignIn() {
  const { pathname, search } = window.location;
  const onAuthPage = /^(\/zh)?\/(sign-in|sign-up)$/.test(pathname);
  const asked = onAuthPage
    ? (new URLSearchParams(search).get('callbackUrl') ?? '/')
    : undefined;
  const target = pendingReturnTo() ?? asked;
  const safe =
    target && target.startsWith('/') && !/^\/[/\\]/.test(target)
      ? localizeHref(target)
      : undefined;
  if (safe) window.location.assign(safe);
  else window.location.reload();
}

// Mounts the Google One Tap prompt for signed-out visitors when the
// admin has enabled it. Self-contained: pulls config from
// /api/config/public, gates on session, and triggers at most once
// per page load.
export function GoogleOneTap() {
  const { data: session, isPending } = useSession();
  const { data: configs } = usePublicConfig();
  const triggered = useRef(false);

  useEffect(() => {
    if (triggered.current) return;
    if (!configs) return;
    if (isPending) return;
    if (session?.user) return;
    if (
      configs.google_one_tap_enabled !== 'true' ||
      !configs.google_client_id
    ) {
      return;
    }

    triggered.current = true;
    const client = getAuthClient(configs);
    (client as any)
      .oneTap?.({
        // No `callbackURL`: it is fixed when the prompt opens, and the
        // visitor may be on another page by the time they accept.
        fetchOptions: { onSuccess: continueAfterSignIn },
        onPromptNotification: () => {
          // Silently ignore dismissals / FedCM hiccups — the user can still
          // sign in via the normal /sign-in page.
        },
      })
      .catch(() => {
        // Same — One Tap cancellations throw NetworkError/AbortError that
        // aren't actionable.
      });
  }, [configs, session, isPending]);

  return null;
}
