'use client';

import { useEffect, useMemo, useState } from 'react';
import { Award, MapPin, ShieldCheck, Trophy, Users } from 'lucide-react';
import { BANGLADESH_DISTRICTS } from '@/lib/districts';
import { cn, formatDuration, formatNumber, safeParseJson } from '@/lib/utils';

interface LeaderboardRow {
  rank: number;
  runId: string;
  userId: string;
  playerName: string;
  homeDistrict: string | null;
  character: 'MALE' | 'FEMALE';
  score: number;
  durationMs: number;
  safeKm: number;
  nearMisses: number;
  crashCount: number;
  maxSpeedKmh: number;
}

export function LeaderboardClient() {
  const [tab, setTab] = useState<'national' | 'district'>('national');
  const [district, setDistrict] = useState('Kushtia');
  const [districtSearch, setDistrictSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<LeaderboardRow[]>([]);
  const [rankedPlayerCount, setRankedPlayerCount] = useState(0);
  const [configured, setConfigured] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const filteredDistricts = useMemo(() => {
    const q = districtSearch.trim().toLowerCase();
    if (!q) return BANGLADESH_DISTRICTS;
    return BANGLADESH_DISTRICTS.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.division.toLowerCase().includes(q),
    );
  }, [districtSearch]);

  // Keep selected district state aligned with the filtered options
  useEffect(() => {
    if (
      filteredDistricts.length > 0 &&
      !filteredDistricts.some((d) => d.name === district)
    ) {
      setDistrict(filteredDistricts[0].name);
    }
  }, [filteredDistricts, district]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const qs = new URLSearchParams({ trackId: 'kushtia-meherpur' });
    if (tab === 'district') qs.set('district', district);

    fetch(`/api/leaderboard?${qs.toString()}`)
      .then(async (res) => {
        const data = await safeParseJson<{
          entries?: LeaderboardRow[];
          rankedPlayerCount?: number;
          configured?: boolean;
          error?: string;
        }>(res);
        if (!res.ok) {
          throw new Error(data?.error || `Failed to load leaderboard (${res.status}).`);
        }
        return data ?? {};
      })
      .then((data) => {
        if (!active) return;
        setEntries(data.entries ?? []);
        setRankedPlayerCount(data.rankedPlayerCount ?? 0);
        setConfigured(data.configured !== false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to fetch leaderboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [tab, district]);

  return (
    <div className="space-y-6">
      {/* Controls & Tabs */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Leaderboard scope"
          className="inline-flex rounded-xl border border-slate-700/80 bg-slate-950 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'national'}
            onClick={() => setTab('national')}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition',
              tab === 'national'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300 hover:text-white',
            )}
          >
            <Trophy className="h-4 w-4" aria-hidden="true" />
            National
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'district'}
            onClick={() => setTab('district')}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition',
              tab === 'district'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300 hover:text-white',
            )}
          >
            <MapPin className="h-4 w-4" aria-hidden="true" />
            By District
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            {rankedPlayerCount} ranked {rankedPlayerCount === 1 ? 'player' : 'players'}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs text-slate-300">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            Verified live runs only
          </span>
        </div>
      </div>

      {/* District selector */}
      {tab === 'district' && (
        <div className="grid gap-3 rounded-2xl border border-slate-800 bg-slate-900/50 p-4 sm:grid-cols-2">
          <label htmlFor="district-search" className="text-xs font-medium text-slate-300">
            Filter 64 districts
            <input
              id="district-search"
              name="districtSearch"
              type="search"
              value={districtSearch}
              onChange={(e) => setDistrictSearch(e.target.value)}
              placeholder="Search Kushtia, Meherpur, Dhaka…"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
            />
          </label>
          <label htmlFor="district-select" className="text-xs font-medium text-slate-300">
            Selected district board
            <select
              id="district-select"
              name="district"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
            >
              {filteredDistricts.length === 0 ? (
                <option value={district}>No matches found</option>
              ) : (
                filteredDistricts.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name} ({d.division})
                  </option>
                ))
              )}
            </select>
          </label>
        </div>
      )}

      {/* Results table */}
      {!configured && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          Connect PostgreSQL (
          <code className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-xs text-amber-100">
            DATABASE_URL
          </code>
          ) to populate live national and district leaderboards. Guest play runs
          are saved locally on your device.
        </p>
      )}

      {error && (
        <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </p>
      )}

      <div
        tabIndex={0}
        role="region"
        aria-labelledby="leaderboard-table-caption"
        className="table-wrapper"
      >
        <table className="min-w-[680px] text-left text-sm">
          <caption id="leaderboard-table-caption" className="sr-only">
            {tab === 'national'
              ? 'National Kushtia to Meherpur leaderboard'
              : `${district} district leaderboard`}
          </caption>
          <thead>
            <tr className="text-xs uppercase tracking-wider text-slate-400">
              <th className="px-4 py-3 font-semibold">Rank</th>
              <th className="px-4 py-3 font-semibold">Rider</th>
              <th className="px-4 py-3 font-semibold">District</th>
              <th className="px-4 py-3 font-semibold text-right">Score</th>
              <th className="px-4 py-3 font-semibold text-right">Time</th>
              <th className="px-4 py-3 font-semibold text-right">Safe KM</th>
              <th className="px-4 py-3 font-semibold text-right">Near Misses</th>
              <th className="px-4 py-3 font-semibold text-right">Crashes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                  Loading verified runs…
                </td>
              </tr>
            ) : entries.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                  <Award className="mx-auto mb-2 h-8 w-8 text-slate-600" />
                  <p className="font-medium text-slate-300">
                    No verified ranked runs yet
                    {tab === 'district' ? ` in ${district}` : ''}.
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Finish Kushtia → Meherpur while signed in to claim rank #1.
                  </p>
                </td>
              </tr>
            ) : (
              entries.map((row) => (
                <tr key={row.runId} className="hover:bg-slate-800/40">
                  <th className="px-4 py-3 font-[family-name:var(--font-jetbrains-mono)] font-bold text-slate-200">
                    {row.rank <= 3 ? (
                      <span
                        className={cn(
                          'inline-flex h-7 w-7 items-center justify-center rounded-full text-xs',
                          row.rank === 1 && 'bg-amber-400 text-slate-950',
                          row.rank === 2 && 'bg-slate-300 text-slate-950',
                          row.rank === 3 && 'bg-amber-700 text-white',
                        )}
                      >
                        {row.rank}
                      </span>
                    ) : (
                      `#${row.rank}`
                    )}
                  </th>
                  <td className="px-4 py-3 font-medium text-white">
                    {row.playerName}
                    <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-slate-400">
                      {row.character === 'FEMALE' ? 'F' : 'M'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-300">
                    {row.homeDistrict ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-[family-name:var(--font-jetbrains-mono)] font-bold text-emerald-400">
                    {formatNumber(row.score)}
                  </td>
                  <td className="px-4 py-3 text-right font-[family-name:var(--font-jetbrains-mono)] text-slate-200">
                    {formatDuration(row.durationMs)}
                  </td>
                  <td className="px-4 py-3 text-right font-[family-name:var(--font-jetbrains-mono)] text-slate-300">
                    {row.safeKm}/10
                  </td>
                  <td className="px-4 py-3 text-right font-[family-name:var(--font-jetbrains-mono)] text-amber-300">
                    {row.nearMisses}
                  </td>
                  <td className="px-4 py-3 text-right font-[family-name:var(--font-jetbrains-mono)] text-rose-400">
                    {row.crashCount}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-slate-500">
        District boards use each player&apos;s chosen home district (never IP
        location). Synced guest runs stay in personal history and never appear
        on national or district boards. Ties break by shorter finishing time.
      </p>
    </div>
  );
}
