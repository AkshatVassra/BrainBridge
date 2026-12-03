import React, { type ReactNode } from 'react';
import { AlertTriangle, RefreshCw, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/* ------------------------------------------------------------------ */
/*  Buttons                                                            */
/* ------------------------------------------------------------------ */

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
      'gradient-primary text-[hsl(var(--primary-foreground))] shadow-[0_10px_24px_-12px_hsl(var(--primary)/.85)] hover:shadow-[0_14px_30px_-12px_hsl(var(--primary)/.9)] hover:brightness-[1.07]',
    secondary:
      'border border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--foreground))] hover:border-[hsl(var(--primary)/.42)] hover:bg-[hsl(var(--primary-soft))]',
    ghost:
      'text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))]',
    danger:
      'bg-[hsl(var(--destructive))] text-[hsl(var(--destructive-foreground))] shadow-[0_10px_24px_-12px_hsl(var(--destructive)/.9)] hover:brightness-110',
  };
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition duration-200 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100',
        styles[variant],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  Badges                                                             */
/* ------------------------------------------------------------------ */

type BadgeTone = 'neutral' | 'teal' | 'gold' | 'red' | 'blue' | 'violet' | 'green';

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  const styles: Record<BadgeTone, string> = {
    neutral:
      'bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] ring-[hsl(var(--border))]',
    teal: 'bg-[hsl(var(--primary)/.10)] text-[hsl(var(--primary))] ring-[hsl(var(--primary)/.20)]',
    gold: 'bg-[hsl(var(--accent)/.20)] text-[hsl(30_72%_31%)] dark:text-[hsl(40_90%_68%)] ring-[hsl(var(--accent)/.32)]',
    red: 'bg-[hsl(var(--destructive)/.10)] text-[hsl(var(--destructive))] ring-[hsl(var(--destructive)/.20)]',
    blue: 'bg-[hsl(205_72%_47%/.12)] text-[hsl(205_72%_36%)] dark:text-[hsl(205_80%_70%)] ring-[hsl(205_72%_47%/.22)]',
    violet: 'bg-[hsl(262_58%_58%/.12)] text-[hsl(262_58%_44%)] dark:text-[hsl(262_70%_76%)] ring-[hsl(262_58%_58%/.22)]',
    green: 'bg-[hsl(158_56%_38%/.12)] text-[hsl(158_56%_28%)] dark:text-[hsl(158_55%_62%)] ring-[hsl(158_56%_38%/.22)]',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide ring-1',
        styles[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Page header                                                        */
/* ------------------------------------------------------------------ */

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end animate-rise">
      <div className="min-w-0">
        {eyebrow && (
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[hsl(var(--primary)/.18)] bg-[hsl(var(--primary)/.07)] px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-[.16em] text-[hsl(var(--primary))]">
            <span className="size-1.5 rounded-full bg-[hsl(var(--primary))]" />
            {eyebrow}
          </div>
        )}
        <h1 className="text-[clamp(1.9rem,3.4vw,2.7rem)] font-bold leading-[1.05] tracking-[-.05em] text-[hsl(var(--foreground))]">
          {title}
        </h1>
        {description && (
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[hsl(var(--muted-foreground))]">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  States                                                             */
/* ------------------------------------------------------------------ */

export function LoadingRows({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-label="Loading">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="h-16 animate-pulse overflow-hidden rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--muted))]"
        >
          <div className="sheen h-full w-full" />
        </div>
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
      <div className="rounded-2xl border border-[hsl(var(--destructive)/.28)] bg-[hsl(var(--destructive)/.06)] p-5 text-sm text-[hsl(var(--destructive))]">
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
    <div className="dot-grid rounded-2xl border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--card)/.6)] p-10 text-center text-sm text-[hsl(var(--muted-foreground))]">
      No records yet. As your team captures knowledge, it will appear here.
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Metric card                                                        */
/* ------------------------------------------------------------------ */

type MetricTone = 'teal' | 'gold' | 'red' | 'blue';

const METRIC_TONES: Record<MetricTone, { grad: string; glow: string }> = {
  teal: {
    grad: 'linear-gradient(135deg, hsl(var(--primary)), hsl(172 58% 43%))',
    glow: 'hsl(var(--primary) / .55)',
  },
  gold: {
    grad: 'linear-gradient(135deg, hsl(44 92% 59%), hsl(28 88% 56%))',
    glow: 'hsl(38 91% 55% / .55)',
  },
  red: {
    grad: 'linear-gradient(135deg, hsl(var(--destructive)), hsl(14 80% 55%))',
    glow: 'hsl(var(--destructive) / .5)',
  },
  blue: {
    grad: 'linear-gradient(135deg, hsl(205 72% 47%), hsl(190 70% 50%))',
    glow: 'hsl(205 72% 47% / .5)',
  },
};

export function Metric({
  label,
  value,
  detail,
  icon: Icon,
  tone = 'teal',
  trend,
}: {
  label: string;
  value: string | number;
  detail: string;
  icon: LucideIcon;
  tone?: MetricTone;
  trend?: number;
}) {
  const t = METRIC_TONES[tone];
  return (
    <div className="card-pop card-hover group relative overflow-hidden rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5">
      <span
        className="absolute inset-x-0 top-0 h-1 opacity-90"
        style={{ backgroundImage: t.grad }}
      />
      <div className="flex items-start justify-between gap-3">
        <div className="font-mono text-[10px] font-bold uppercase tracking-[.14em] text-[hsl(var(--muted-foreground))]">
          {label}
        </div>
        <div
          className="grid size-10 shrink-0 place-items-center rounded-xl text-white transition-transform duration-300 group-hover:scale-105"
          style={{ backgroundImage: t.grad, boxShadow: `0 12px 24px -12px ${t.glow}` }}
        >
          <Icon size={18} />
        </div>
      </div>
      <div className="mt-4 flex items-end gap-2">
        <span className="text-[2.3rem] font-bold leading-none tracking-[-.06em]">{value}</span>
        {typeof trend === 'number' && (
          <span
            className={cn(
              'mb-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold',
              trend >= 0
                ? 'bg-[hsl(158_56%_38%/.12)] text-[hsl(158_56%_28%)] dark:text-[hsl(158_55%_62%)]'
                : 'bg-[hsl(var(--destructive)/.12)] text-[hsl(var(--destructive))]'
            )}
          >
            {trend >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
            {trend >= 0 ? '+' : ''}
            {trend}
          </span>
        )}
      </div>
      <div className="mt-2 text-xs leading-5 text-[hsl(var(--muted-foreground))]">{detail}</div>
    </div>
  );
}
