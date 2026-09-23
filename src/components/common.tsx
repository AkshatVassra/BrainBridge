import React, { type ReactNode } from 'react';
import { AlertTriangle, RefreshCw, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Button({
  children,
  className,
  variant = 'primary',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
}) {
  const styles = {
    primary:
      'bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] hover:brightness-110 shadow-sm',
    secondary:
      'bg-[hsl(var(--secondary))] text-[hsl(var(--secondary-foreground))] hover:bg-[hsl(var(--border))]',
    ghost:
      'text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))]',
    danger:
      'bg-[hsl(var(--destructive))] text-[hsl(var(--destructive-foreground))] hover:brightness-110',
  };
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-50',
        styles[variant],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'teal' | 'gold' | 'red' | 'blue';
}) {
  const styles = {
    neutral: 'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]',
    teal: 'bg-[hsl(var(--primary)/.12)] text-[hsl(var(--primary))]',
    gold: 'bg-[hsl(var(--accent)/.22)] text-[hsl(35_48%_32%)]',
    red: 'bg-[hsl(var(--destructive)/.12)] text-[hsl(var(--destructive))]',
    blue: 'bg-[hsl(202_48%_90%)] text-[hsl(205_49%_34%)]',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide',
        styles[tone]
      )}
    >
      {children}
    </span>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-col justify-between gap-4 md:flex-row md:items-end animate-rise">
      <div>
        {eyebrow && (
          <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[.18em] text-[hsl(var(--primary))]">
            {eyebrow}
          </div>
        )}
        <h1 className="text-[clamp(1.75rem,3vw,2.5rem)] font-bold tracking-[-.045em] text-[hsl(var(--foreground))]">
          {title}
        </h1>
        {description && (
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[hsl(var(--muted-foreground))]">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

export function LoadingRows({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-label="Loading">
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="h-16 animate-pulse rounded-xl bg-[hsl(var(--muted))]" />
      ))}
    </div>
  );
}

export function QueryMessage({
  error,
  onRetry,
  label = 'This signal is temporarily unavailable.',
}: {
  error?: boolean;
  onRetry?: () => void;
  label?: string;
}) {
  if (error) {
    return (
      <div className="rounded-xl border border-[hsl(var(--destructive)/.25)] bg-[hsl(var(--destructive)/.06)] p-5 text-sm text-[hsl(var(--destructive))]">
        <div className="flex items-center gap-2 font-semibold">
          <AlertTriangle size={16} /> {label}
        </div>
        {onRetry && (
          <Button
            variant="ghost"
            className="mt-3 px-0 text-[hsl(var(--destructive))]"
            onClick={onRetry}
          >
            Try again <RefreshCw size={14} />
          </Button>
        )}
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-dashed border-[hsl(var(--border))] p-8 text-center text-sm text-[hsl(var(--muted-foreground))]">
      No records yet. As your team captures knowledge, it will appear here.
    </div>
  );
}

export function Metric({
  label,
  value,
  detail,
  icon: Icon,
  tone = 'teal',
}: {
  label: string;
  value: string | number;
  detail: string;
  icon: LucideIcon;
  tone?: 'teal' | 'gold' | 'red';
}) {
  return (
    <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 shadow-[0_8px_30px_hsl(210_24%_17%/.03)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_10px_32px_hsl(210_24%_17%/.08)]">
      <div className="flex items-start justify-between">
        <div className="font-mono text-[10px] font-bold uppercase tracking-[.12em] text-[hsl(var(--muted-foreground))]">
          {label}
        </div>
        <div
          className={cn(
            'rounded-lg p-2',
            tone === 'red'
              ? 'bg-[hsl(var(--destructive)/.1)] text-[hsl(var(--destructive))]'
              : tone === 'gold'
              ? 'bg-[hsl(var(--accent)/.2)] text-[hsl(35_48%_32%)]'
              : 'bg-[hsl(var(--primary)/.11)] text-[hsl(var(--primary))]'
          )}
        >
          <Icon size={16} />
        </div>
      </div>
      <div className="mt-4 text-3xl font-bold tracking-[-.06em]">{value}</div>
      <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{detail}</div>
    </div>
  );
}
