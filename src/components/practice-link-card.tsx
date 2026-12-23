import { ArrowRight, ClipboardList } from 'lucide-react';

import { Link } from '@/core/i18n/navigation';
import { cn } from '@/lib/utils';
import type { PracticeLink } from '@/content/practice-links';

/**
 * "Test yourself": the AP practice test this page's topic is on. The link
 * text is the exam's full name, which is what people search for.
 */
export function PracticeLinkCard({
  link,
  className,
}: {
  link: PracticeLink;
  className?: string;
}) {
  return (
    <Link
      href={link.href}
      className={cn(
        'bg-card hover:border-primary/40 group flex items-start gap-3.5 rounded-2xl border p-5 transition-colors',
        className
      )}
    >
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
        <ClipboardList className="size-4.5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">
          {link.exam} practice test
        </span>
        <span className="text-muted-foreground mt-1 block text-sm leading-relaxed">
          This topic is in the unit “{link.unit}”. Answer key and worked steps
          included.
        </span>
      </span>
      <ArrowRight
        className="text-muted-foreground group-hover:text-primary mt-1 size-4 shrink-0 transition-[color,transform] group-hover:translate-x-0.5"
        aria-hidden
      />
    </Link>
  );
}
