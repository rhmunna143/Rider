'use client';

import { useCallback, useEffect, useState } from 'react';
import { Ban, CheckCircle, Flag, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { formatDuration, formatNumber, safeParseJson } from '@/lib/utils';

interface AdminUserRun {
  id: string;
  trackId: string;
  score: number;
  status: string;
  source: string;
  verified: boolean;
  durationMs: number;
  crashCount: number;
  invalidReason: string | null;
}

interface AdminUserRow {
  id: string;
  name: string | null;
  email: string | null;
  role: 'USER' | 'ADMIN' | 'SUPERADMIN';
  status: 'ACTIVE' | 'SUSPENDED' | 'BANNED';
  statusReason: string | null;
  homeDistrict: string | null;
  runs: AdminUserRun[];
}

export function AdminUsersClient() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [currentRole, setCurrentRole] = useState<'USER' | 'ADMIN' | 'SUPERADMIN'>('USER');
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams();
    if (q.trim()) qs.set('q', q.trim());
    if (statusFilter) qs.set('status', statusFilter);
    if (roleFilter) qs.set('role', roleFilter);

    try {
      const res = await fetch(`/api/admin/users?${qs.toString()}`);
      const data = await safeParseJson<{
        users?: AdminUserRow[];
        currentAdminRole?: 'USER' | 'ADMIN' | 'SUPERADMIN';
        error?: string;
      }>(res);
      if (!res.ok) {
        throw new Error(data?.error || `Admin access required (${res.status}).`);
      }
      setUsers(data?.users ?? []);
      setCurrentRole(data?.currentAdminRole ?? 'ADMIN');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter, roleFilter]);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  const updateUser = async (
    userId: string,
    payload: { status?: 'ACTIVE' | 'SUSPENDED' | 'BANNED'; role?: 'USER' | 'ADMIN'; reason?: string },
  ) => {
    setFeedback(null);
    setError(null);
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Action failed.');
    } else {
      setFeedback('User updated and recorded in audit log.');
      await fetchUsers();
    }
  };

  const deleteUser = async (userId: string) => {
    setFeedback(null);
    setError(null);
    const res = await fetch(`/api/admin/users/${userId}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Delete failed.');
    } else {
      setFeedback('User account anonymised.');
      await fetchUsers();
    }
  };

  const invalidateRun = async (runId: string) => {
    const reason = window.prompt('Reason for invalidating this run (3–300 chars):', 'Suspicious telemetry');
    if (!reason || reason.trim().length < 3) return;
    setFeedback(null);
    setError(null);
    const res = await fetch(`/api/admin/runs/${runId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: reason.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Run invalidation failed.');
    } else {
      setFeedback('Run invalidated and logged.');
      await fetchUsers();
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:grid-cols-3">
        <label className="text-xs text-slate-300">
          Search users
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-500" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Name, email, or district…"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-8 pr-3 text-sm text-white"
            />
          </div>
        </label>
        <label className="text-xs text-slate-300">
          Status
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            <option value="">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="BANNED">Banned</option>
          </select>
        </label>
        <label className="text-xs text-slate-300">
          Role
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            <option value="">All roles</option>
            <option value="USER">USER</option>
            <option value="ADMIN">ADMIN</option>
            <option value="SUPERADMIN">SUPERADMIN</option>
          </select>
        </label>
      </div>

      {feedback && (
        <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          {feedback}
        </p>
      )}
      {error && (
        <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </p>
      )}

      {loading ? (
        <p className="py-10 text-center text-sm text-slate-400">Loading users…</p>
      ) : users.length === 0 ? (
        <p className="rounded-xl border border-slate-800 bg-slate-900/50 py-10 text-center text-sm text-slate-400">
          No matching users found.
        </p>
      ) : (
        <div className="space-y-4">
          {users.map((u) => (
            <article
              key={u.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-white">
                    {u.name || 'Unnamed Rider'}{' '}
                    <span className="ml-1 rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">
                      {u.role}
                    </span>
                    <span className="ml-1 rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-300">
                      {u.status}
                    </span>
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {u.email || 'No email'} · District: {u.homeDistrict || 'Unset'}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {u.status === 'ACTIVE' ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          void updateUser(u.id, {
                            status: 'SUSPENDED',
                            reason: 'Suspended via admin panel',
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-200"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Suspend
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void updateUser(u.id, {
                            status: 'BANNED',
                            reason: 'Banned via admin panel',
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-200"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Ban
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        void updateUser(u.id, {
                          status: 'ACTIVE',
                          reason: 'Unbanned via admin panel',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-200"
                    >
                      <CheckCircle className="h-3.5 w-3.5" />
                      Unban
                    </button>
                  )}

                  {currentRole === 'SUPERADMIN' && u.role !== 'SUPERADMIN' && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          void updateUser(u.id, {
                            role: u.role === 'ADMIN' ? 'USER' : 'ADMIN',
                            reason: 'Role changed by superadmin',
                          })
                        }
                        className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200"
                      >
                        {u.role === 'ADMIN' ? 'Demote to USER' : 'Promote to ADMIN'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm('Anonymise and delete this user account?')) {
                            void deleteUser(u.id);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/50 bg-rose-950/60 px-2.5 py-1.5 text-xs font-semibold text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </>
                  )}
                </div>
              </div>

              {u.runs.length > 0 && (
                <div className="mt-4 space-y-1.5 border-t border-slate-800 pt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Recent Runs
                  </p>
                  {u.runs.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-950/70 px-3 py-2 text-xs"
                    >
                      <span className="font-mono text-slate-200">
                        {formatNumber(r.score)} pts · {formatDuration(r.durationMs)} ·{' '}
                        {r.status} ({r.source})
                      </span>
                      {r.status !== 'INVALIDATED' ? (
                        <button
                          type="button"
                          onClick={() => void invalidateRun(r.id)}
                          className="inline-flex items-center gap-1 rounded border border-rose-500/40 px-2 py-0.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/15"
                        >
                          <Flag className="h-3 w-3" />
                          Invalidate
                        </button>
                      ) : (
                        <span className="text-[11px] text-rose-400">
                          Invalid: {r.invalidReason || 'Flagged'}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
