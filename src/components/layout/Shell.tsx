'use client';

import React, { type ReactNode, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity as ActivityIcon,
  AlertTriangle,
  BookOpen,
  BrainCircuit,
  CircleHelp,
  FileCheck2,
  FolderOpen,
  Headphones,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  MoreHorizontal,
  Network,
  Settings2,
  Sparkles,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useHealthCheck } from '@/hooks/use-api';
import { cn } from '@/lib/utils';

type IconType = LucideIcon;

const navItems: { href: string; label: string; icon: IconType; exact?: boolean }[] = [
  { href: '/', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/knowledge', label: 'Knowledge', icon: BookOpen },
  { href: '/review', label: 'Review queue', icon: FileCheck2 },
  { href: '/interview', label: 'Interviews', icon: Headphones },
  { href: '/risk', label: 'Continuity risk', icon: AlertTriangle },
  { href: '/transfers', label: 'Transfers', icon: Network },
  { href: '/documents', label: 'Source documents', icon: FolderOpen },
  { href: '/assistant', label: 'Ask BrainBridge', icon: MessageSquareText },
];

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const health = useHealthCheck();

  const activeItem = navItems.find((item) =>
    item.exact ? pathname === item.href : pathname.startsWith(item.href)
  );
  const activeLabel = activeItem?.label ?? (pathname.startsWith('/admin') ? 'Admin & settings' : 'Overview');

  return (
    <div className="noise min-h-[100dvh] bg-[hsl(var(--background))]">
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-[250px] flex-col border-r border-[hsl(var(--border))] bg-[hsl(42_32%_95%/.92)] px-4 py-5 backdrop-blur-xl transition-transform duration-300 lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex items-center gap-3 px-2">
          <div className="grid size-9 place-items-center rounded-xl bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] shadow-lg shadow-[hsl(var(--primary)/.18)]">
            <BrainCircuit size={19} />
          </div>
          <div>
            <div className="text-[15px] font-bold tracking-[-.03em]">BrainBridge</div>
            <div className="font-mono text-[9px] uppercase tracking-[.18em] text-[hsl(var(--muted-foreground))]">
              Continuity OS
            </div>
          </div>
          <button
            aria-label="Close navigation"
            data-testid="button-close-navigation"
            onClick={() => setMobileOpen(false)}
            className="ml-auto rounded-md p-1 text-[hsl(var(--muted-foreground))] lg:hidden"
          >
            <X size={16} />
          </button>
        </div>

        <div className="mt-9 px-2 font-mono text-[9px] font-bold uppercase tracking-[.18em] text-[hsl(var(--muted-foreground))]">
          Workspace
        </div>
        <nav className="mt-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const selected = item.exact ? pathname === item.href : pathname.startsWith(item.href);
            return (
              <Link
                href={item.href}
                key={item.href}
                onClick={() => setMobileOpen(false)}
                data-testid={`link-nav-${item.label.toLowerCase().replaceAll(' ', '-')}`}
                className={cn(
                  'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold transition',
                  selected
                    ? 'bg-[hsl(var(--primary)/.11)] text-[hsl(var(--primary))]'
                    : 'text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))]'
                )}
              >
                <Icon size={17} strokeWidth={selected ? 2.4 : 1.8} />
                <span>{item.label}</span>
                {item.href === '/review' && (
                  <span className="ml-auto rounded-full bg-[hsl(var(--accent))] px-1.5 py-0.5 font-mono text-[9px] text-[hsl(var(--accent-foreground))]">
                    04
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="mt-8 px-2 font-mono text-[9px] font-bold uppercase tracking-[.18em] text-[hsl(var(--muted-foreground))]">
          Control room
        </div>
        <nav className="mt-3 space-y-1">
          <Link
            href="/admin"
            data-testid="link-nav-admin"
            onClick={() => setMobileOpen(false)}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-semibold transition',
              pathname.startsWith('/admin')
                ? 'bg-[hsl(var(--primary)/.11)] text-[hsl(var(--primary))]'
                : 'text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]'
            )}
          >
            <Settings2 size={17} /> Admin & settings
          </Link>
        </nav>

        <div className="mt-auto rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card)/.75)] p-3">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'size-2 rounded-full',
                health.isError ? 'bg-[hsl(var(--destructive))]' : 'bg-[hsl(var(--primary))]'
              )}
            />
            <span className="font-mono text-[9px] font-bold uppercase tracking-[.13em] text-[hsl(var(--muted-foreground))]">
              {health.isError ? 'API reconnecting' : 'Systems nominal'}
            </span>
          </div>
          <p className="mt-2 text-xs leading-5 text-[hsl(var(--muted-foreground))]">
            Memory is a team sport. Keep the signal moving.
          </p>
        </div>

        <div className="mt-4 flex items-center gap-2 border-t border-[hsl(var(--border))] px-2 pt-4">
          <div className="grid size-8 place-items-center rounded-full bg-[hsl(211_21%_26%)] text-xs font-bold text-[hsl(var(--primary-foreground))]">
            MC
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-bold">Maya Chen</div>
            <div className="truncate text-[10px] text-[hsl(var(--muted-foreground))]">Knowledge lead</div>
          </div>
          <button
            aria-label="Open user menu"
            data-testid="button-user-menu"
            className="text-[hsl(var(--muted-foreground))]"
          >
            <MoreHorizontal size={16} />
          </button>
        </div>
      </aside>

      {mobileOpen && (
        <button
          aria-label="Close menu overlay"
          data-testid="button-close-overlay"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-30 bg-[hsl(210_24%_17%/.35)] lg:hidden"
        />
      )}

      <div className="lg:pl-[250px]">
        <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-[hsl(var(--border))] bg-[hsl(var(--background)/.86)] px-4 backdrop-blur-xl sm:px-7">
          <div className="flex items-center gap-3">
            <button
              aria-label="Open navigation"
              data-testid="button-open-navigation"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] lg:hidden"
            >
              <Menu size={20} />
            </button>
            <div className="text-sm font-semibold text-[hsl(var(--muted-foreground))]">{activeLabel}</div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/assistant"
              data-testid="link-header-assistant"
              className="hidden items-center gap-2 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-3 py-2 text-xs font-semibold text-[hsl(var(--foreground))] transition hover:border-[hsl(var(--primary)/.5)] sm:flex"
            >
              <Sparkles size={14} className="text-[hsl(var(--primary))]" /> Ask your memory
            </Link>
            <button
              aria-label="Help center"
              data-testid="button-help"
              className="rounded-lg p-2 text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]"
            >
              <CircleHelp size={18} />
            </button>
            <button
              aria-label="Notifications"
              data-testid="button-notifications"
              className="relative rounded-lg p-2 text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]"
            >
              <ActivityIcon size={18} />
              <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-[hsl(var(--accent))]" />
            </button>
          </div>
        </header>
        <main className="mx-auto max-w-[1440px] px-4 py-7 sm:px-7 lg:px-10 lg:py-9">{children}</main>
      </div>
    </div>
  );
}
