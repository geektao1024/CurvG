import { cloudflareEmailFromConfigs } from './cloudflare';
import type { EmailProvider } from './index';
import { ResendProvider } from './resend';

/**
 * Build the configured email provider from admin settings (auth emails,
 * payment confirmations). Returns null if the chosen provider is not fully
 * configured.
 */
export function emailProviderFromConfigs(
  configs: Record<string, string>
): { provider: EmailProvider; from: string } | null {
  const selected = configs.email_provider || 'resend';

  if (selected === 'cloudflare') {
    // REST API with a token, else the Worker's `send_email` binding.
    const provider = cloudflareEmailFromConfigs(configs);
    if (!provider) return null;
    return { provider, from: configs.cloudflare_email_sender_email };
  }

  // Default: resend
  const apiKey = configs.resend_api_key;
  const from = configs.resend_sender_email;
  if (!apiKey || !from) return null;
  return { provider: new ResendProvider({ apiKey, defaultFrom: from }), from };
}
