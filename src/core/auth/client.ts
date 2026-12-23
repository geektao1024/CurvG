import { useHydrated } from '@tanstack/react-router';
import { oneTapClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

const baseURL =
  typeof window !== 'undefined'
    ? window.location.origin
    : import.meta.env?.VITE_APP_URL || 'http://localhost:3000';

export const authClient = createAuthClient({ baseURL });

export const { signIn, signUp, signOut, requestPasswordReset, resetPassword } =
  authClient;

/**
 * The server renders every page without a session. A page that hydrates late
 * can find the session already loaded; showing it in that first render makes
 * React throw the server HTML away, so it stays pending until hydration is done.
 */
export function useSession(): ReturnType<typeof authClient.useSession> {
  const hydrated = useHydrated();
  const session = authClient.useSession();
  return hydrated
    ? session
    : { ...session, data: null, error: null, isPending: true };
}

// Build a per-call auth client with the Google One Tap plugin attached.
// The plugin needs the client_id at construction time, so we can't add
// it to the default `authClient` — callers must pass live configs.
export function getAuthClient(configs: Record<string, string>) {
  return createAuthClient({
    baseURL,
    plugins:
      configs.google_client_id && configs.google_one_tap_enabled === 'true'
        ? [
            oneTapClient({
              clientId: configs.google_client_id,
              autoSelect: false,
              cancelOnTapOutside: false,
              context: 'signin',
              promptOptions: {
                baseDelay: 1000,
                maxAttempts: 1,
              },
            }),
          ]
        : [],
  });
}
