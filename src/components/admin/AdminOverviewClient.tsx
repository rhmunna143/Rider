'use client';

import { useEffect, useState } from 'react';
import {
  Activity,
  Flag,
  MessageSquare,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { formatDhakaDate, safeParseJson } from '@/lib/utils';

interface AdminStatsPayload {
  timezone: string;
  kpis: {
    dau: number;
    mau: number;
    conversionRate: number;
    openTickets: number;
    totalUsers: number;
    totalFinishedRuns: number;
  };
  recentAudits: Array<{
    id: string;
    action: string;
    targetId: string | null;
    reason: string | null;
    createdAt: string;
    actor: { name: string | null; role: string };
  }>;
}

export function AdminOverviewClient() {
  const [data, setData] = useState<AdminStatsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/admin/stats')
      .then(async (res) => {
        const json = await safeParseJson<AdminStatsPayload & { error?: string }>(res);
        if (!res.ok) {
          throw new Error(
            json?.error ||
              (res.status === 401
                ? 'Please sign in with an ADMIN or SUPERADMIN account.'
                : `Unable to load admin overview (${res.status}).`),
          );
        }
        if (!json) throw new Error('Server returned an empty response.');
        return json;
      })
      .then((json) => setData(json))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to load KPIs.'),
      )
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <p className="py-12 text-center text-sm text-slate-400">Loading admin overview…</p>;
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-6 text-sm text-amber-200">
        <p className="font-semibold">Admin Dashboard Access Required</p>
        <p className="mt-1 text-xs text-amber-100/80">
          {error || 'Sign in with an ADMIN or SUPERADMIN account backed by PostgreSQL to view live metrics.'}
        </p>
      </div>
    );
  }

  const cards = [
    { label: 'DAU (Today)', value: data.kpis.dau, icon: Activity, tone: 'text-emerald-400' },
    { label: 'MAU (30 days)', value: data.kpis.mau, icon: Users, tone: 'text-teal-300' },
    { label: 'Guest → Sign-up', value: `${data.kpis.conversionRate}%`, icon: TrendingUp, tone: 'text-amber-300' },
    { label: 'Open Tickets', value: data.kpis.openTickets, icon: MessageSquare, tone: 'text-rose-400' },
    { label: 'Registered Users', value: data.kpis.totalUsers, icon: ShieldCheck, tone: 'text-white' },
    { label: 'Finished Runs', value: data.kpis.totalFinishedRuns, icon: Flag, tone: 'text-emerald-300' },
  ];

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>Reporting timezone: {data.timezone}</span>
        <span>Counts are estimates (anonymous IDs reset on cleared storage).</span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <article
              key={c.label}
              className="rounded-2xl border border-slate-800 bg-slate-900/65 p-5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  {c.label}
                </span>
                <Icon className={`h-4 w-4 ${c.tone}`} aria-hidden="true" />
              </div>
              <p className={`mt-3 font-[family-name:var(--font-jetbrains-mono)] text-3xl font-bold ${c.tone}`}>
                {c.value}
              </p>
            </article>
          );
        })}
      </div>

      <section className="space-y-3">
        <h2 className="font-[family-name:var(--font-space-grotesk)] text-xl font-bold text-white">
          Recent Audit Log
        </h2>
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="audit-caption"
          className="table-wrapper"
        >
          <table className="min-w-[640px] text-left text-xs">
            <caption id="audit-caption" className="sr-only">
              Immutable moderation and ticket audit log
            </caption>
            <thead>
              <tr className="uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Time (BST)</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {data.recentAudits.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    No moderation or ticket reply actions recorded yet.
                  </td>
                </tr>
              ) : (
                data.recentAudits.map((log) => (
                  <tr key={log.id}>
                    <th className="px-4 py-2.5 font-mono text-slate-300">
                      {formatDhakaDate(log.createdAt)}
                    </th>
                    <td className="px-4 py-2.5 text-slate-200">
                      {log.actor.name || 'Admin'}{' '}
                      <span className="text-[10px] text-slate-500">
                        ({log.actor.role})
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-amber-300">
                      {log.action}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-400">
                      {log.targetId ? log.targetId.slice(0, 10) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-300">
                      {log.reason ?? '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
