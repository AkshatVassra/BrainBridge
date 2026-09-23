'use client';

import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  History,
  LockKeyhole,
  MoreHorizontal,
  Plus,
  Settings2,
  ShieldCheck,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import {
  Badge,
  Button,
  PageHeader,
} from '@/components/common';
import { cn } from '@/lib/utils';

type IconType = LucideIcon;

export default function AdminPage() {
  const [tab, setTab] = useState('People');
  const tabs = ['People', 'Teams', 'Roles', 'Settings', 'Audit log'];
  const people = [
    ['Maya Chen', 'Knowledge lead', 'Owner'],
    ['Jon Bell', 'Platform engineering', 'Editor'],
    ['Aisha Patel', 'Customer operations', 'Reviewer'],
    ['Ren Ito', 'Security', 'Viewer'],
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Control room"
        title="Make memory accountable."
        description="Manage access, ownership, and the context behind changes to your organization’s knowledge system."
        action={
          <Button
            variant="secondary"
            data-testid="button-invite-user"
            onClick={() => setTab('People')}
          >
            <Plus size={16} /> Invite teammate
          </Button>
        }
      />

      <div className="flex gap-1 overflow-x-auto border-b border-[hsl(var(--border))]">
        {tabs.map((item) => (
          <button
            key={item}
            data-testid={`button-admin-tab-${item.toLowerCase().replaceAll(' ', '-')}`}
            onClick={() => setTab(item)}
            className={cn(
              'whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold transition',
              tab === item
                ? 'border-[hsl(var(--primary))] text-[hsl(var(--primary))]'
                : 'border-transparent text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]'
            )}
          >
            {item}
          </button>
        ))}
      </div>

      {tab === 'People' && (
        <div className="mt-5 overflow-hidden rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]">
          <div className="flex items-center justify-between border-b border-[hsl(var(--border))] p-5">
            <div>
              <h2 className="font-bold">Workspace people</h2>
              <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                Access is scoped to the knowledge people steward.
              </p>
            </div>
            <Badge tone="teal">
              <UsersRound size={12} /> 4 active
            </Badge>
          </div>
          {people.map(([name, team, role], index) => (
            <div
              key={name}
              data-testid={`row-admin-person-${index}`}
              className="flex items-center gap-3 border-b border-[hsl(var(--border))] px-5 py-4 last:border-0"
            >
              <div className="grid size-9 place-items-center rounded-full bg-[hsl(211_21%_26%)] text-xs font-bold text-[hsl(var(--primary-foreground))]">
                {name
                  .split(' ')
                  .map((part) => part[0])
                  .join('')}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold">{name}</div>
                <div className="text-xs text-[hsl(var(--muted-foreground))]">{team}</div>
              </div>
              <Badge tone={role === 'Owner' ? 'gold' : role === 'Reviewer' ? 'teal' : 'neutral'}>
                {role}
              </Badge>
              <button
                aria-label={`More actions for ${name}`}
                data-testid={`button-more-person-${index}`}
                className="rounded-lg p-2 text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]"
              >
                <MoreHorizontal size={16} />
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'Teams' && (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {['Platform reliability', 'Customer operations', 'Security & trust'].map(
            (team, index) => (
              <div
                key={team}
                className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5"
              >
                <div className="grid size-10 place-items-center rounded-xl bg-[hsl(var(--primary)/.1)] text-[hsl(var(--primary))]">
                  <UsersRound size={18} />
                </div>
                <h2 className="mt-4 font-bold">{team}</h2>
                <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                  {index + 2} people · {index + 4} knowledge areas
                </p>
                <button
                  data-testid={`button-open-team-${index}`}
                  onClick={() => setTab('People')}
                  className="mt-5 text-xs font-bold text-[hsl(var(--primary))]"
                >
                  View team <ArrowRight size={13} className="ml-1 inline" />
                </button>
              </div>
            )
          )}
        </div>
      )}

      {tab === 'Roles' && (
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {[
            ['Owner', 'Can manage workspace, people, and trust decisions.', LockKeyhole],
            ['Editor', 'Can capture, edit, and connect knowledge.', BookOpen],
            ['Reviewer', 'Can verify drafts and publish evidence.', ShieldCheck],
          ].map(([role, detail, Icon], index) => {
            const RoleIcon = Icon as IconType;
            return (
              <div
                key={String(role)}
                className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5"
              >
                <RoleIcon size={18} className="text-[hsl(var(--primary))]" />
                <h2 className="mt-4 font-bold">{String(role)}</h2>
                <p className="mt-2 text-sm leading-6 text-[hsl(var(--muted-foreground))]">
                  {String(detail)}
                </p>
                <button
                  data-testid={`button-edit-role-${index}`}
                  onClick={() => setTab('People')}
                  className="mt-5 text-xs font-bold text-[hsl(var(--primary))]"
                >
                  Manage people <ArrowRight size={13} className="ml-1 inline" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'Settings' && (
        <div className="mt-5 max-w-2xl space-y-4">
          <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5">
            <div className="flex items-center gap-3">
              <Settings2 size={18} className="text-[hsl(var(--primary))]" />
              <div>
                <h2 className="font-bold">Workspace defaults</h2>
                <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                  Small defaults keep the signal healthy without extra work.
                </p>
              </div>
            </div>
            {[
              'Remind owners before knowledge review',
              'Show source citations in assistant answers',
              'Allow interview resumes',
            ].map((setting, index) => (
              <label
                key={setting}
                className="mt-5 flex cursor-pointer items-center justify-between gap-4 border-t border-[hsl(var(--border))] pt-4 text-sm"
              >
                <span>{setting}</span>
                <input
                  type="checkbox"
                  defaultChecked={index !== 1}
                  data-testid={`input-setting-${index}`}
                  className="size-4 accent-[hsl(var(--primary))]"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {tab === 'Audit log' && (
        <div className="mt-5 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6">
          <div className="flex items-center gap-2 font-bold">
            <History size={17} className="text-[hsl(var(--primary))]" /> Audit context
          </div>
          <p className="mt-2 text-sm text-[hsl(var(--muted-foreground))]">
            Trust decisions and ownership changes are retained with their actor, timestamp, and
            source. Connect the audit feed to populate this view.
          </p>
          <div className="mt-6 rounded-xl bg-[hsl(var(--muted)/.6)] p-5 text-center text-xs text-[hsl(var(--muted-foreground))]">
            No audit events returned for this workspace.
          </div>
        </div>
      )}
    </div>
  );
}
