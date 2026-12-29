'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  CloudUpload,
  MapPin,
  ShieldAlert,
  Trash2,
  User,
} from 'lucide-react';
import { TurnstileWidget } from '@/components/common/TurnstileWidget';
import { BANGLADESH_DISTRICTS } from '@/lib/districts';
import {
  getGuestRuns,
  getOrCreateAnonId,
  getUnsyncedGuestRuns,
  markGuestRunsSynced,
  saveCamera,
  saveCharacter,
} from '@/lib/guest-storage';
import type { CameraMode, LocalRun, RiderCharacter } from '@/game/types';
import { formatDuration, formatNumber } from '@/lib/utils';

interface ServerProfile {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
  status: string;
  homeDistrict: string | null;
  canChangeDistrictAt: string | null;
  character: RiderCharacter;
  cameraPref: CameraMode;
}

interface ServerRun {
  id: string;
  trackId: string;
  score: number;
  status: string;
  source: string;
  verified: boolean;
  durationMs: number;
  safeKm: number;
  crashCount: number;
  nearMisses: number;
  invalidReason: string | null;
  startedAt: string;
}

export function ProfileClient({ authEnabled = false }: { authEnabled?: boolean }) {
  const deleteDialogRef = useRef<HTMLDialogElement | null>(null);
  const [profile, setProfile] = useState<ServerProfile | null>(null);
  const [serverRuns, setServerRuns] = useState<ServerRun[]>([]);
  const [guestRuns, setGuestRuns] = useState<LocalRun[]>([]);
  const [unsyncedCount, setUnsyncedCount] = useState(0);
  const [authState, setAuthState] = useState<'loading' | 'signed_in' | 'guest'>('loading');

  const [homeDistrict, setHomeDistrict] = useState('Kushtia');
  const [character, setCharacter] = useState<RiderCharacter>('MALE');
  const [cameraPref, setCameraPref] = useState<CameraMode>('chase');
  const [profileToken, setProfileToken] = useState('');
  const [syncToken, setSyncToken] = useState('');
  const [profileResetKey, setProfileResetKey] = useState(0);
  const [syncResetKey, setSyncResetKey] = useState(0);
  const [message, setMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const handleProfileToken = useCallback((t: string) => setProfileToken(t), []);
  const handleSyncToken = useCallback((t: string) => setSyncToken(t), []);

  const loadData = useCallback(async () => {
    setGuestRuns(getGuestRuns());
    setUnsyncedCount(getUnsyncedGuestRuns().length);

    if (!authEnabled) {
      setAuthState('guest');
      return;
    }

    try {
      const [pRes, rRes] = await Promise.all([
        fetch('/api/profile'),
        fetch('/api/runs'),
      ]);
      if (pRes.status === 401 || pRes.status === 503) {
        setAuthState('guest');
        return;
      }
      if (pRes.ok) {
        const pData = await pRes.json();
        setProfile(pData.profile);
        setHomeDistrict(pData.profile.homeDistrict || 'Kushtia');
        setCharacter(pData.profile.character || 'MALE');
        setCameraPref((pData.profile.cameraPref as CameraMode) || 'chase');
        setAuthState('signed_in');
      } else {
        setAuthState('guest');
      }
      if (rRes.ok) {
        const rData = await rRes.json();
        setServerRuns(rData.runs ?? []);
      }
    } catch {
      setAuthState('guest');
    }
  }, [authEnabled]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          homeDistrict,
          character,
          cameraPref,
          turnstileToken: profileToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ tone: 'err', text: data.error || 'Could not save profile.' });
      } else {
        saveCharacter(character);
        saveCamera(cameraPref);
        setMessage({ tone: 'ok', text: 'Profile preferences saved!' });
        await loadData();
      }
    } catch {
      setMessage({ tone: 'err', text: 'Network error while saving profile.' });
    } finally {
      setBusy(false);
      setProfileResetKey((k) => k + 1);
    }
  };

  const handleSyncGuestRuns = async () => {
    const unsynced = getUnsyncedGuestRuns();
    if (unsynced.length === 0) return;

    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          anonId: getOrCreateAnonId(),
          turnstileToken: syncToken,
          runs: unsynced.map((r) => ({
            clientRunId: r.clientRunId,
            trackId: r.trackId,
            character: r.character,
            status: r.status,
            distanceMeter: r.distanceMeter,
            maxSpeedKmh: r.maxSpeedKmh,
            durationMs: r.durationMs,
            runLog: r.runLog,
            cameraUsed: r.cameraUsed,
            inputUsed: r.inputUsed,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ tone: 'err', text: data.error || 'Guest sync failed.' });
      } else {
        markGuestRunsSynced(data.syncedIds ?? unsynced.map((u) => u.clientRunId));
        setMessage({
          tone: 'ok',
          text: `Merged ${data.syncedCount} guest run(s) into personal history (${data.skippedDuplicates} duplicate(s) skipped).`,
        });
        await loadData();
      }
    } catch {
      setMessage({ tone: 'err', text: 'Network error while syncing runs.' });
    } finally {
      setBusy(false);
      setSyncResetKey((k) => k + 1);
    }
  };

  const handleDeleteAccount = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/profile', { method: 'DELETE' });
      const data = await res.json();
      deleteDialogRef.current?.close();
      if (!res.ok) {
        setMessage({ tone: 'err', text: data.error || 'Could not delete account.' });
      } else {
        setProfile(null);
        setAuthState('guest');
        setMessage({
          tone: 'ok',
          text: 'Your account has been anonymised and removed.',
        });
      }
    } catch {
      setMessage({ tone: 'err', text: 'Failed to reach server.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {message && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            message.tone === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          {message.tone === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <ShieldAlert className="h-4 w-4 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {authState === 'guest' && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <div className="flex items-start gap-3">
            <User className="mt-0.5 h-6 w-6 text-emerald-400" />
            <div>
              <h2 className="font-[family-name:var(--font-space-grotesk)] text-xl font-bold text-white">
                Playing as Guest
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Your runs and preferences are saved locally in this browser.
                Configure Clerk keys to enable accounts, cloud sync, and
                verified national/district leaderboard rankings.
              </p>
              <Link
                href="/play"
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-emerald-400"
              >
                Continue Riding
              </Link>
            </div>
          </div>
        </section>
      )}

      {authState === 'signed_in' && profile && (
        <>
          <form
            onSubmit={handleSaveProfile}
            className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/60 p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-[family-name:var(--font-space-grotesk)] text-xl font-bold text-white">
                  {profile.name || 'Rider'}
                </h2>
                <p className="text-xs text-slate-400">
                  {profile.email} · Role: {profile.role}
                </p>
              </div>
              <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
                {profile.status}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <label htmlFor="profile-district" className="text-xs font-medium text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                  Home District (public on boards)
                </span>
                <select
                  id="profile-district"
                  name="homeDistrict"
                  value={homeDistrict}
                  onChange={(e) => setHomeDistrict(e.target.value)}
                  disabled={Boolean(profile.canChangeDistrictAt)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white disabled:opacity-50"
                >
                  {BANGLADESH_DISTRICTS.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name} ({d.division})
                    </option>
                  ))}
                </select>
                {profile.canChangeDistrictAt && (
                  <span className="mt-1 block text-[11px] text-amber-300">
                    Next change allowed after {profile.canChangeDistrictAt.slice(0, 10)}.
                  </span>
                )}
              </label>

              <label htmlFor="profile-character" className="text-xs font-medium text-slate-300">
                Default Rider
                <select
                  id="profile-character"
                  name="character"
                  value={character}
                  onChange={(e) => setCharacter(e.target.value as RiderCharacter)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                >
                  <option value="MALE">Male Rider</option>
                  <option value="FEMALE">Female Rider</option>
                </select>
              </label>

              <label htmlFor="profile-camera" className="text-xs font-medium text-slate-300">
                Default Camera
                <select
                  id="profile-camera"
                  name="cameraPref"
                  value={cameraPref}
                  onChange={(e) => setCameraPref(e.target.value as CameraMode)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                >
                  <option value="chase">Chase Cam</option>
                  <option value="helmet">Helmet Cam</option>
                </select>
              </label>
            </div>

            {!profile.homeDistrict && (
              <TurnstileWidget
                action="register_profile"
                onToken={handleProfileToken}
                resetKey={profileResetKey}
              />
            )}

            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
            >
              {busy ? 'Saving…' : 'Save Preferences'}
            </button>
          </form>

          {/* Guest Run Sync */}
          {unsyncedCount > 0 && (
            <section className="space-y-4 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-6">
              <div>
                <h2 className="font-[family-name:var(--font-space-grotesk)] text-lg font-bold text-white">
                  Merge Local Guest Runs ({unsyncedCount})
                </h2>
                <p className="mt-1 text-xs text-amber-100/80">
                  Synced guest runs appear in your personal history only and
                  never rank on national or district leaderboards. Repeat syncs
                  are deduplicated automatically.
                </p>
              </div>
              <TurnstileWidget
                action="guest_sync"
                onToken={handleSyncToken}
                resetKey={syncResetKey}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSyncGuestRuns()}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300"
              >
                <CloudUpload className="h-4 w-4" />
                Sync Guest History
              </button>
            </section>
          )}
        </>
      )}

      {/* Personal Run History */}
      <section className="space-y-3">
        <h2 className="font-[family-name:var(--font-space-grotesk)] text-xl font-bold text-white">
          {authState === 'signed_in' ? 'Account Run History' : 'Local Guest Run History'}
        </h2>
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="history-caption"
          className="table-wrapper"
        >
          <table className="min-w-[600px] text-left text-sm">
            <caption id="history-caption" className="sr-only">
              Personal run history
            </caption>
            <thead>
              <tr className="text-xs uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Route</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Score</th>
                <th className="px-4 py-3 text-right">Time</th>
                <th className="px-4 py-3 text-right">Safe KM</th>
                <th className="px-4 py-3 text-right">Crashes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {(authState === 'signed_in' ? serverRuns : guestRuns).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No runs saved yet. Head to{' '}
                    <Link href="/play" className="text-emerald-400 hover:underline">
                      /play
                    </Link>{' '}
                    to record your first journey!
                  </td>
                </tr>
              ) : authState === 'signed_in' ? (
                serverRuns.map((r) => (
                  <tr key={r.id}>
                    <th className="px-4 py-3 font-medium text-white">
                      {r.trackId}
                    </th>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          r.verified && r.source === 'live'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : r.status === 'INVALIDATED'
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-slate-700 text-slate-300'
                        }`}
                      >
                        {r.status === 'INVALIDATED'
                          ? 'Invalidated'
                          : r.verified && r.source === 'live'
                            ? 'Verified'
                            : 'Guest Sync'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-[family-name:var(--font-jetbrains-mono)] font-bold text-emerald-400">
                      {formatNumber(r.score)}
                    </td>
                    <td className="px-4 py-3 text-right font-[family-name:var(--font-jetbrains-mono)] text-slate-200">
                      {formatDuration(r.durationMs)}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-300">
                      {r.safeKm}/10
                    </td>
                    <td className="px-4 py-3 text-right text-rose-400">
                      {r.crashCount}
                    </td>
                  </tr>
                ))
              ) : (
                guestRuns.map((r) => (
                  <tr key={r.clientRunId}>
                    <th className="px-4 py-3 font-medium text-white">
                      {r.trackId}
                    </th>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-300">
                        Local Guest
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-[family-name:var(--font-jetbrains-mono)] font-bold text-emerald-400">
                      {formatNumber(r.score)}
                    </td>
                    <td className="px-4 py-3 text-right font-[family-name:var(--font-jetbrains-mono)] text-slate-200">
                      {formatDuration(r.durationMs)}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-300">
                      {r.safeKm}/10
                    </td>
                    <td className="px-4 py-3 text-right text-rose-400">
                      {r.crashCount}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Account Deletion */}
      {authState === 'signed_in' && (
        <section className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-6">
          <h2 className="font-[family-name:var(--font-space-grotesk)] text-lg font-bold text-rose-200">
            Delete Account
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            Deleting your account clears your Clerk ID, email, name, coarse
            location, and home district. Ticket details are redacted and an
            anonymous record stays only to keep moderation audit logs intact.
          </p>
          <button
            type="button"
            onClick={() => deleteDialogRef.current?.showModal()}
            className="mt-4 inline-flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
          >
            <Trash2 className="h-4 w-4" />
            Delete My Account
          </button>

          <dialog ref={deleteDialogRef} aria-labelledby="delete-acct-title">
            <div className="p-6">
              <h1
                id="delete-acct-title"
                className="font-[family-name:var(--font-space-grotesk)] text-xl font-bold text-white"
              >
                Anonymise and delete your account?
              </h1>
              <p className="mt-2 text-sm text-slate-300">
                This action cannot be undone. Personal details and leaderboard
                visibility will be permanently removed.
              </p>
              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  autoFocus
                  onClick={() => deleteDialogRef.current?.close()}
                  className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
                >
                  Keep Account
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDeleteAccount()}
                  className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white hover:bg-rose-500"
                >
                  Confirm Delete
                </button>
              </div>
            </div>
          </dialog>
        </section>
      )}
    </div>
  );
}
