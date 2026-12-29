'use client';

import { useEffect, useState } from 'react';
import { safeParseJson } from '@/lib/utils';

interface AnalyticsData {
  timezone: string;
  dailySeries: Array<{ day: string; activePlayers: number }>;
  areaBreakdown: Array<{ area: string; count: number }>;
  crashHotspots: Array<{ kmLabel: string; crashes: number }>;
  inputSplit: Record<string, number>;
  cameraSplit: Record<string, number>;
}

function HorizontalBarList({
  items,
  barColor,
}: {
  items: Array<{ label: string; value: number }>;
  barColor: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="space-y-2.5">
      {items.map((item) => (
        <div key={item.label} className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="capitalize text-slate-300">{item.label}</span>
            <span className="font-[family-name:var(--font-jetbrains-mono)] text-slate-200">
              {item.value}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full ${barColor}`}
              style={{ width: `${Math.round((item.value / max) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminAnalyticsClient() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/admin/stats')
      .then(async (res) => {
        const json = await safeParseJson<AnalyticsData & { error?: string }>(res);
        if (!res.ok) {
          throw new Error(json?.error || `Admin access required (${res.status}).`);
        }
        if (!json) throw new Error('Server returned an empty response.');
        return json;
      })
      .then((json) => setData(json))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load analytics.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <p className="py-12 text-center text-sm text-slate-400">Loading analytics…</p>;
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-6 text-sm text-amber-200">
        {error || 'Sign in as ADMIN to view crash hotspots and area breakdown.'}
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="font-[family-name:var(--font-space-grotesk)] text-lg font-bold text-white">
          Crash Hotspots (Kushtia → Meherpur)
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Grouped by game kilometre from recorded CRASH events.
        </p>
        <div className="mt-5">
          <HorizontalBarList
            items={data.crashHotspots.map((h) => ({
              label: h.kmLabel,
              value: h.crashes,
            }))}
            barColor="bg-rose-500"
          />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="font-[family-name:var(--font-space-grotesk)] text-lg font-bold text-white">
          Area Breakdown (Coarse Geo)
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Country / region / city only — never used for district ranking.
        </p>
        <div className="mt-5">
          <HorizontalBarList
            items={data.areaBreakdown.map((a) => ({
              label: a.area,
              value: a.count,
            }))}
            barColor="bg-emerald-500"
          />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="font-[family-name:var(--font-space-grotesk)] text-lg font-bold text-white">
          Input Method Split
        </h2>
        <div className="mt-5">
          <HorizontalBarList
            items={Object.entries(data.inputSplit).map(([label, value]) => ({
              label,
              value,
            }))}
            barColor="bg-amber-400"
          />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <h2 className="font-[family-name:var(--font-space-grotesk)] text-lg font-bold text-white">
          Camera Mode Split
        </h2>
        <div className="mt-5">
          <HorizontalBarList
            items={Object.entries(data.cameraSplit).map(([label, value]) => ({
              label,
              value,
            }))}
            barColor="bg-teal-400"
          />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 lg:col-span-2">
        <h2 className="font-[family-name:var(--font-space-grotesk)] text-lg font-bold text-white">
          Daily Active Players (Last 14 Days · {data.timezone})
        </h2>
        <div className="mt-5">
          {data.dailySeries.length === 0 ? (
            <p className="text-xs text-slate-400">No events ingested yet.</p>
          ) : (
            <HorizontalBarList
              items={data.dailySeries.map((d) => ({
                label: d.day,
                value: d.activePlayers,
              }))}
              barColor="bg-emerald-400"
            />
          )}
        </div>
      </section>
    </div>
  );
}
