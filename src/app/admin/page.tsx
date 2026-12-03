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
  LoadingRows,
  PageHeader,
} from '@/components/common';
import { useAddUser, useListActivity, useListUsers, useResetDemo, useSession, useSetRole } from '@/hooks/use-api';
import { workspaceRoles } from '@/lib/workflow';
import { cn } from '@/lib/utils';

type IconType = LucideIcon;
type Person = { name: string; team: string; role: string };


export default function AdminPage() {
  const [tab, setTab] = useState('People');
  const usersQuery = useListUsers();
  const session = useSession();
  const setRole = useSetRole();
  const reset = useResetDemo();
  const [adminMsg, setAdminMsg] = useState('');
  const isAdmin = session.data?.user.role === 'Admin';
  const isDemoOrg = ['org-acme', 'org-globex'].includes(session.data?.org.id ?? '');
  const addUser = useAddUser();
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [inviteError, setInviteError] = useState('');
  const people: (Person & { id?: string; ownedItems?: number })[] = usersQuery.data ?? [];
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState('Employee');
  const [settings, setSettings] = useState([true, true, true]);
  const tabs = ['People', 'Teams', 'Roles', 'Settings', 'Audit log'];
  const activityQuery = useListActivity();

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
            disabled={!isAdmin}
            title={isAdmin ? undefined : 'Only Admins can add people'}
            onClick={() => {
              setTab('People');
              setInviteOpen(true);
            }}
          >
            <Plus size={16} /> Invite teammate
          </Button>
        }
      />

      {adminMsg && (
        <div className="mb-4 rounded-lg bg-[hsl(var(--primary)/.1)] px-4 py-3 text-sm text-[hsl(var(--primary))]">{adminMsg}</div>
      )}
      {isAdmin && isDemoOrg && (
        <div className="mb-4 flex justify-end">
          <Button
            variant="ghost"
            data-testid="button-reset-demo"
            disabled={reset.isPending}
            onClick={() => {
              if (window.confirm('Reset all demo data to the seeded state? Interviews, reviews and transfers you created will be lost.')) {
                reset.mutate(undefined, { onSuccess: () => setAdminMsg('Demo data reset to the seeded state.') });
              }
            }}
          >
            Reset demo data
          </Button>
        </div>
      )}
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
        <div className="card-pop mt-5 overflow-hidden rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]">
          <div className="flex items-center justify-between border-b border-[hsl(var(--border))] p-5">
            <div>
              <h2 className="font-bold">Workspace people</h2>
              <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                Roles match the workspace model: Admin, Manager, Reviewer, Employee, Successor, HR.
              </p>
            </div>
            <Badge tone="teal">
              <UsersRound size={12} /> {people.length} active
            </Badge>
          </div>
          {people.map((person, index) => (
            <div
              key={person.name}
              data-testid={`row-admin-person-${index}`}
              className="flex items-center gap-3 border-b border-[hsl(var(--border))] px-5 py-4 last:border-0"
            >
              <div className="gradient-ink grid size-9 place-items-center rounded-full text-xs font-bold text-[hsl(var(--primary-foreground))] ring-2 ring-[hsl(var(--primary)/.22)]">
                {person.name
                  .split(' ')
                  .map((part) => part[0])
                  .join('')}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold">{person.name}</div>
                <div className="text-xs text-[hsl(var(--muted-foreground))]">{person.team}</div>
              </div>
              {person.ownedItems !== undefined && (
                <span className="hidden text-xs text-[hsl(var(--muted-foreground))] sm:inline">{person.ownedItems} items owned</span>
              )}
              {person.id && isAdmin ? (
                <select
                  aria-label={`Role for ${person.name}`}
                  data-testid={`select-role-${index}`}
                  value={person.role}
                  disabled={setRole.isPending}
                  onChange={(e) =>
                    setRole.mutate(
                      { id: person.id!, role: e.target.value },
                      { onSuccess: () => setAdminMsg(`${person.name} is now ${e.target.value}.`), onError: (err) => setAdminMsg(err.message) }
                    )
                  }
                  className="h-8 rounded-lg border border-[hsl(var(--input))] bg-[hsl(var(--background))] px-2 text-xs"
                >
                  {workspaceRoles.map((role) => (
                    <option key={role}>{role}</option>
                  ))}
                </select>
              ) : (
                <Badge tone={person.role === 'Admin' ? 'gold' : person.role === 'Reviewer' ? 'teal' : 'neutral'}>
                  {person.role}
                </Badge>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'Teams' && (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {['Payments platform', 'Customer success', 'Engineering enablement'].map(
            (team, index) => (
              <div
                key={team}
                className="card-pop card-hover rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5"
              >
                <div className="grid size-10 place-items-center rounded-xl bg-[hsl(var(--primary)/.1)] text-[hsl(var(--primary))]">
                  <UsersRound size={18} />
                </div>
                <h2 className="mt-4 font-bold">{team}</h2>
                <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                  {index + 2} people · knowledge area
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
            ['Admin', 'Owns workspace, people, and trust settings.', LockKeyhole],
            ['Manager', 'Owns areas, transfers, and continuity risk.', BookOpen],
            ['Reviewer', 'Verifies drafts and publishes evidence.', ShieldCheck],
          ].map(([role, detail, Icon], index) => {
            const RoleIcon = Icon as IconType;
            return (
              <div
                key={String(role)}
                className="card-pop card-hover rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5"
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
          <div className="card-pop rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5">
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
                  checked={settings[index]}
                  onChange={() =>
                    setSettings((current) =>
                      current.map((value, settingIndex) =>
                        settingIndex === index ? !value : value
                      )
                    )
                  }
                  data-testid={`input-setting-${index}`}
                  className="size-4 accent-[hsl(var(--primary))]"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {tab === 'Audit log' && (
        <div className="card-pop mt-5 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6">
          <div className="flex items-center gap-2 font-bold">
            <History size={17} className="text-[hsl(var(--primary))]" /> Audit context
          </div>
          <p className="mt-2 text-sm text-[hsl(var(--muted-foreground))]">
            Trust decisions and ownership changes are retained with their actor, timestamp, and
            source.
          </p>
          <div className="mt-6 space-y-4">
            {activityQuery.isLoading ? (
              <LoadingRows count={3} />
            ) : activityQuery.data?.length ? (
              activityQuery.data.map((item) => (
                <div key={item.id} className="rounded-xl bg-[hsl(var(--muted)/.6)] p-4">
                  <div className="text-sm font-semibold">{item.title}</div>
                  <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{item.detail}</div>
                  <div className="mt-2 font-mono text-[10px] text-[hsl(var(--muted-foreground))]">
                    {item.time}
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-xl bg-[hsl(var(--muted)/.6)] p-5 text-center text-xs text-[hsl(var(--muted-foreground))]">
                No audit events returned for this workspace.
              </div>
            )}
          </div>
        </div>
      )}

      {inviteOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[hsl(210_24%_17%/.35)] p-4">
          <div className="w-full max-w-md rounded-2xl bg-[hsl(var(--card))] p-6 shadow-2xl">
            <h2 className="text-xl font-bold">Add a teammate</h2>
            <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
              They sign in with this email and initial password. Share it with them securely.
            </p>
            <label className="mt-5 block text-xs font-bold" htmlFor="invite-name">
              Name
            </label>
            <input
              id="invite-name"
              data-testid="input-invite-name"
              value={inviteName}
              onChange={(event) => setInviteName(event.target.value)}
              className="mt-2 h-11 w-full rounded-lg border border-[hsl(var(--input))] px-3 text-sm outline-none"
            />
            <label className="mt-4 block text-xs font-bold" htmlFor="invite-email">
              Work email
            </label>
            <input
              id="invite-email"
              type="email"
              data-testid="input-invite-email"
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              className="mt-2 h-11 w-full rounded-lg border border-[hsl(var(--input))] px-3 text-sm outline-none"
            />
            <label className="mt-4 block text-xs font-bold" htmlFor="invite-password">
              Initial password <span className="font-normal text-[hsl(var(--muted-foreground))]">(8+ characters)</span>
            </label>
            <input
              id="invite-password"
              type="password"
              autoComplete="new-password"
              data-testid="input-invite-password"
              value={invitePassword}
              onChange={(event) => setInvitePassword(event.target.value)}
              className="mt-2 h-11 w-full rounded-lg border border-[hsl(var(--input))] px-3 text-sm outline-none"
            />
            <label className="mt-4 block text-xs font-bold" htmlFor="invite-role">
              Role
            </label>
            <select
              id="invite-role"
              data-testid="select-invite-role"
              value={inviteRole}
              onChange={(event) => setInviteRole(event.target.value)}
              className="mt-2 h-11 w-full rounded-lg border border-[hsl(var(--input))] px-3 text-sm outline-none"
            >
              {workspaceRoles.map((role) => (
                <option key={role}>{role}</option>
              ))}
            </select>
            {inviteError && <p className="mt-3 text-xs text-[hsl(var(--destructive))]">{inviteError}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setInviteOpen(false)}>
                Cancel
              </Button>
              <Button
                data-testid="button-submit-invite"
                disabled={!inviteName.trim() || !inviteEmail.trim() || invitePassword.length < 8 || addUser.isPending}
                onClick={() =>
                  addUser.mutate(
                    { name: inviteName.trim(), email: inviteEmail.trim(), password: invitePassword, role: inviteRole },
                    {
                      onSuccess: (u) => {
                        setAdminMsg(`${u.name} can now sign in as ${u.email}.`);
                        setInviteName('');
                        setInviteEmail('');
                        setInvitePassword('');
                        setInviteError('');
                        setInviteOpen(false);
                      },
                      onError: (e) => setInviteError(e.message),
                    }
                  )
                }
              >
                Add to workspace
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
