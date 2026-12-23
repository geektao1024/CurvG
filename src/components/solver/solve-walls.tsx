import {
  Camera,
  Check,
  Clapperboard,
  ClipboardList,
  CreditCard,
  LoaderCircle,
  Sigma,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import type { WallContext } from '@/components/app-shell/app-shell-context';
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
 * The sign-in wall names what the visitor was doing and shows it as saved,
 * because signing in picks it up again (lib/pending-action.ts).
 */

export type SignInWallCopy = {
  title: string;
  body: string;
  /** Label of the saved item. */
  saved: string;
  google: string;
  email: string;
  later: string;
};

const FROM_ICONS: Record<WallContext['from'], typeof Sigma> = {
  solve: Sigma,
  photo: Camera,
  practice: ClipboardList,
  video: Clapperboard,
  hd: Clapperboard,
  checkout: CreditCard,
};

export function SignInWall({
  open,
  onOpenChange,
  copy,
  from,
  item,
  googleEnabled,
  onGoogle,
  onEmail,
  emailHref,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  copy: SignInWallCopy;
  from: WallContext['from'];
  /** What is waiting behind the wall, in a few words. */
  item?: string;
  googleEnabled: boolean;
  onGoogle: () => void;
  onEmail: () => void;
  emailHref: string;
}) {
  const Icon = FROM_ICONS[from];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle className="pr-6 text-lg leading-snug text-balance">
            {copy.title}
          </DialogTitle>
          <DialogDescription className="leading-relaxed">
            {copy.body}
          </DialogDescription>
        </DialogHeader>
        {item ? (
          <div className="bg-muted/50 mt-1 flex items-center gap-3 rounded-xl border p-3">
            <span className="bg-accent text-primary inline-flex size-9 shrink-0 items-center justify-center rounded-lg">
              <Icon className="size-4.5" />
            </span>
            <div className="min-w-0">
              <p className="text-muted-foreground flex items-center gap-1 text-[11px] font-medium">
                <Check className="text-success size-3" />
                {copy.saved}
              </p>
              <p className="truncate text-sm font-medium">{item}</p>
            </div>
          </div>
        ) : null}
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
            onClick={onEmail}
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
  plans: PaywallPlan[];
  benefitsTitle: string;
  benefits: string[];
  cta: string;
  /** On the button while the payment page opens. */
  pending: string;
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
  /** Why it opened, above the title. */
  reason: string;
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
          <p className="text-primary text-xs font-medium">{reason}</p>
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
                <span className="mt-1.5 text-[22px] leading-7 font-semibold tracking-tight whitespace-nowrap tabular-nums">
                  {option.price}
                  <span className="text-muted-foreground ml-0.5 text-xs font-normal tracking-normal">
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
          className="bg-foreground text-background mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {pending ? (
            <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />
          ) : null}
          {pending ? copy.pending : copy.cta}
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
