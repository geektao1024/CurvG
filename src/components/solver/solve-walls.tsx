import { Check } from 'lucide-react';

import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

/**
 * The two walls (docs/SOLVER_PLAN.md §1, §4): a free sign-in wall when a
 * guest runs out, and the paywall when a signed-in free user does. Proper
 * dialogs — close button, Escape, focus trap — and no fake answers behind.
 */

export type SignInWallCopy = {
  title: string;
  body: string;
  google: string;
  email: string;
  later: string;
};

export function SignInWall({
  open,
  onOpenChange,
  copy,
  googleEnabled,
  onGoogle,
  emailHref,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  copy: SignInWallCopy;
  googleEnabled: boolean;
  onGoogle: () => void;
  emailHref: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle className="text-lg">{copy.title}</DialogTitle>
          <DialogDescription className="leading-relaxed">
            {copy.body}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-2 grid gap-2">
          {googleEnabled ? (
            <button
              type="button"
              onClick={onGoogle}
              className="bg-foreground text-background inline-flex h-11 items-center justify-center gap-2 rounded-full text-sm font-medium transition-opacity hover:opacity-90"
            >
              <GoogleMark />
              {copy.google}
            </button>
          ) : null}
          <a
            href={emailHref}
            className={cn(
              'inline-flex h-11 items-center justify-center rounded-full border text-sm font-medium transition-colors',
              googleEnabled
                ? 'hover:bg-muted'
                : 'bg-foreground text-background border-transparent hover:opacity-90'
            )}
          >
            {copy.email}
          </a>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="text-muted-foreground hover:text-foreground mt-1 text-xs"
          >
            {copy.later}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export type PaywallPlan = {
  id: 'weekly' | 'monthly' | 'yearly';
  label: string;
  price: string;
  period: string;
  badge?: string;
  note?: string;
};

export type PaywallCopy = {
  title: string;
  subtitle: string;
  reasonLimit: string;
  reasonUpgrade: string;
  plans: PaywallPlan[];
  benefitsTitle: string;
  benefits: string[];
  cta: string;
  renewal: (plan: PaywallPlan) => string;
};

export function Paywall({
  open,
  onOpenChange,
  copy,
  reason,
  selected,
  onSelect,
  onContinue,
  pending,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  copy: PaywallCopy;
  reason: 'limit' | 'upgrade';
  selected: PaywallPlan['id'];
  onSelect: (id: PaywallPlan['id']) => void;
  onContinue: () => void;
  pending?: boolean;
}) {
  const plan = copy.plans.find((p) => p.id === selected) ?? copy.plans[0];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto rounded-2xl p-6 sm:p-7">
        <DialogHeader>
          <p className="text-primary text-xs font-medium">
            {reason === 'limit' ? copy.reasonLimit : copy.reasonUpgrade}
          </p>
          <DialogTitle className="text-xl">{copy.title}</DialogTitle>
          <DialogDescription>{copy.subtitle}</DialogDescription>
        </DialogHeader>

        <div
          role="radiogroup"
          aria-label={copy.title}
          className="mt-3 grid gap-2.5 sm:grid-cols-3"
        >
          {copy.plans.map((option) => {
            const active = option.id === selected;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onSelect(option.id)}
                className={cn(
                  'relative flex flex-col items-start rounded-xl border p-4 text-left transition-colors',
                  active
                    ? 'border-primary bg-accent ring-primary/30 ring-2'
                    : 'hover:bg-muted/60'
                )}
              >
                {option.badge ? (
                  <span className="bg-primary text-primary-foreground absolute -top-2.5 right-3 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase">
                    {option.badge}
                  </span>
                ) : null}
                <span className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
                  {option.label}
                </span>
                <span className="mt-1.5 text-2xl font-semibold tabular-nums">
                  {option.price}
                  <span className="text-muted-foreground ml-1 text-sm font-normal">
                    {option.period}
                  </span>
                </span>
                {option.note ? (
                  <span className="text-muted-foreground mt-1 text-xs">
                    {option.note}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="mt-4">
          <p className="text-sm font-medium">{copy.benefitsTitle}</p>
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {copy.benefits.map((benefit) => (
              <li key={benefit} className="flex items-start gap-2 text-sm">
                <Check className="text-success mt-0.5 size-4 shrink-0" />
                {benefit}
              </li>
            ))}
          </ul>
        </div>

        <button
          type="button"
          onClick={onContinue}
          disabled={pending}
          className="bg-foreground text-background mt-5 inline-flex h-11 w-full items-center justify-center rounded-full text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {copy.cta}
        </button>
        <p className="text-muted-foreground mt-2 text-center text-xs leading-relaxed">
          {copy.renewal(plan)}
        </p>
      </DialogContent>
    </Dialog>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h6a5.1 5.1 0 0 1-2.2 3.4v2.8h3.6c2.1-1.9 3.2-4.8 3.2-8.2Z"
      />
      <path
        fill="#34A853"
        d="M12 23c3 0 5.5-1 7.4-2.7l-3.6-2.8c-1 .7-2.3 1.1-3.8 1.1-2.9 0-5.4-2-6.3-4.6H2v2.9A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.7 14c-.2-.7-.4-1.3-.4-2s.1-1.4.4-2V7.1H2A11 11 0 0 0 1 12c0 1.8.4 3.4 1.1 4.9L5.7 14Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2 7.1L5.7 10C6.6 7.4 9.1 5.4 12 5.4Z"
      />
    </svg>
  );
}
