import Link from 'next/link';
import {
  ArrowRight,
  Bike,
  CloudUpload,
  Compass,
  ExternalLink,
  Gauge,
  Github,
  Globe,
  MapPin,
  ShieldCheck,
  Smartphone,
  Trophy,
} from 'lucide-react';
import { SiteHeader } from '@/components/common/SiteHeader';
import { SiteFooter } from '@/components/common/SiteFooter';
import { FeedbackDialog } from '@/components/feedback/FeedbackDialog';
import { TRACK_CARDS } from '@/game/tracks';
import { strings } from '@/lib/strings';

export default function LandingPage() {
  const playableTrack = TRACK_CARDS.find((t) => t.playable);
  const upcomingTracks = TRACK_CARDS.filter((t) => !t.playable);

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-slate-800/80">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(16,185,129,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.06) 1px, transparent 1px)',
              backgroundSize: '48px 48px',
              maskImage: 'radial-gradient(ellipse at center top, black 35%, transparent 80%)',
            }}
          />

          <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-24">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-emerald-300">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                Bangladesh Highway Edition · v1
              </div>

              <h1 className="mt-5 font-[family-name:var(--font-space-grotesk)] text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl">
                Ride from{' '}
                <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-amber-300 bg-clip-text text-transparent">
                  Kushtia to Meherpur
                </span>
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Weave through left-hand CNGs, buses, and trucks across a 10 km
                browser-based 3D highway journey. No install, no sign-up needed
                to play—just pick your rider, tilt or tap, and reach Meherpur.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href="/play"
                  className="inline-flex items-center gap-2.5 rounded-xl bg-emerald-500 px-6 py-3.5 text-base font-bold text-slate-950 shadow-xl shadow-emerald-500/25 transition hover:-translate-y-0.5 hover:bg-emerald-400"
                >
                  <Bike className="h-5 w-5" aria-hidden="true" />
                  Play Now
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>

                <Link
                  href="/sign-in"
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/45 bg-emerald-500/10 px-5 py-3.5 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-500/20"
                >
                  <CloudUpload className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  Login to Save Scores
                </Link>

                <Link
                  href="/leaderboard"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/75 px-5 py-3.5 text-sm font-semibold text-slate-100 transition hover:border-amber-400/50 hover:bg-slate-800"
                >
                  <Trophy className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  Leaderboards
                </Link>

                <FeedbackDialog triggerLabel="Feedback & Bugs" />
              </div>

              <dl className="mt-10 grid grid-cols-2 gap-4 border-t border-slate-800/80 pt-6 sm:grid-cols-4">
                <div>
                  <dt className="text-xs uppercase tracking-wider text-slate-400">
                    Corridor
                  </dt>
                  <dd className="mt-1 font-[family-name:var(--font-jetbrains-mono)] text-lg font-bold text-white">
                    10 km
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-slate-400">
                    Clean Score
                  </dt>
                  <dd className="mt-1 font-[family-name:var(--font-jetbrains-mono)] text-lg font-bold text-emerald-400">
                    17,000+
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-slate-400">
                    Traffic Rule
                  </dt>
                  <dd className="mt-1 font-[family-name:var(--font-jetbrains-mono)] text-lg font-bold text-amber-300">
                    Keep Left
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-slate-400">
                    Riders
                  </dt>
                  <dd className="mt-1 font-[family-name:var(--font-jetbrains-mono)] text-lg font-bold text-white">
                    Male / Female
                  </dd>
                </div>
              </dl>
            </div>

            {/* Stylized Highway Route Card Preview */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-b from-[#13202b] to-[#0c141d] p-6 shadow-2xl shadow-black/50">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
                    {strings.tracks.playableBadge}
                  </span>
                  <span className="font-[family-name:var(--font-jetbrains-mono)] text-xs text-slate-400">
                    OSM + SRTM
                  </span>
                </div>

                <h2 className="mt-4 font-[family-name:var(--font-space-grotesk)] text-2xl font-bold text-white">
                  {playableTrack?.name}
                </h2>
                <p className="mt-1.5 text-sm text-slate-300">
                  {playableTrack?.description}
                </p>

                {/* Route milestone timeline */}
                <ol className="mt-6 space-y-2.5 border-l-2 border-emerald-500/40 pl-4 text-sm">
                  {[
                    { km: '0.0', label: 'Kushtia Gate' },
                    { km: '1.5', label: 'Mirpur' },
                    { km: '2.9', label: 'Amla Bazar' },
                    { km: '4.2', label: 'Khalishakundi' },
                    { km: '5.6', label: 'Bamundi' },
                    { km: '7.1', label: 'Gangni' },
                    { km: '8.5', label: 'Amjhupi' },
                    { km: '10.0', label: 'Meherpur Finish Gate' },
                  ].map((stop, idx, arr) => (
                    <li key={stop.label} className="relative flex items-center justify-between gap-3">
                      <span
                        className={`absolute -left-[22px] h-3 w-3 rounded-full border-2 border-[#0e1721] ${
                          idx === 0 || idx === arr.length - 1
                            ? 'bg-emerald-400'
                            : 'bg-amber-400'
                        }`}
                      />
                      <span className="text-slate-200">{stop.label}</span>
                      <span className="font-[family-name:var(--font-jetbrains-mono)] text-xs text-slate-400">
                        KM {stop.km}
                      </span>
                    </li>
                  ))}
                </ol>

                <Link
                  href="/play"
                  className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
                >
                  Start Journey
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Cloud Save Encouragement Band */}
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-emerald-500/35 bg-gradient-to-r from-emerald-950/70 via-slate-900/90 to-slate-900/80 p-6 sm:p-8 md:flex-row md:items-center">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-400">
                <CloudUpload className="h-4 w-4" aria-hidden="true" />
                Save Your Progress Permanently
              </p>
              <h2 className="mt-2 font-[family-name:var(--font-space-grotesk)] text-2xl font-bold text-white">
                Log in so your scores always save to the cloud
              </h2>
              <p className="mt-1.5 text-sm text-slate-300">
                Guests can ride right away, but clearing browser data loses your
                best times. Sign in or create a free account to back up every
                run to the cloud and compete on national and 64-district
                leaderboards.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2.5">
              <Link
                href="/sign-up"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
              >
                Create Free Account
              </Link>
              <Link
                href="/sign-in"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:border-emerald-400/60"
              >
                Sign In
              </Link>
            </div>
          </div>
        </section>

        {/* Feature highlights */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="grid gap-5 md:grid-cols-3">
            <article className="rounded-2xl border border-slate-800 bg-slate-900/55 p-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <Smartphone className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-4 font-[family-name:var(--font-space-grotesk)] text-lg font-bold text-white">
                Keyboard, Tilt & Touch
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Steer on desktop with WASD or Arrow keys, lean your phone with
                calibrated tilt steering, or use responsive on-screen touch pads.
              </p>
            </article>

            <article className="rounded-2xl border border-slate-800 bg-slate-900/55 p-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                <Gauge className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-4 font-[family-name:var(--font-space-grotesk)] text-lg font-bold text-white">
                Helmet & Chase Cameras
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Press <kbd className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-slate-200">C</kbd>{' '}
                or tap the camera icon mid-ride to switch between immersive
                handlebar helmet cam and spring-damped chase cam.
              </p>
            </article>

            <article className="rounded-2xl border border-slate-800 bg-slate-900/55 p-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-4 font-[family-name:var(--font-space-grotesk)] text-lg font-bold text-white">
                National & District Boards
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Play instantly as a guest with local saves. Sign in to submit
                server-verified runs and represent your home district across 64
                districts of Bangladesh.
              </p>
            </article>
          </div>
        </section>

        {/* Track Cards (Playable + 4 Coming Soon) */}
        <section className="border-y border-slate-800/80 bg-[#0b1118]/70">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-400">
                  Highway Corridors
                </p>
                <h2 className="mt-1 font-[family-name:var(--font-space-grotesk)] text-3xl font-bold text-white">
                  Routes built as data manifests
                </h2>
              </div>
              <p className="max-w-md text-sm text-slate-400">
                New corridors drop in as OpenStreetMap-based JSON manifests
                without changing the 3D engine.
              </p>
            </div>

            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {TRACK_CARDS.map((track) => (
                <article
                  key={track.id}
                  className={`flex flex-col rounded-2xl border p-5 transition ${
                    track.playable
                      ? 'border-emerald-500/45 bg-gradient-to-br from-emerald-500/10 to-slate-900/80 shadow-lg shadow-emerald-950/30'
                      : 'border-slate-800 bg-slate-900/45 opacity-85'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                        track.playable
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {track.playable
                        ? strings.tracks.playableBadge
                        : strings.tracks.comingSoonBadge}
                    </span>
                    <span className="font-[family-name:var(--font-jetbrains-mono)] text-xs capitalize text-slate-400">
                      {track.difficulty}
                    </span>
                  </div>

                  <h3 className="mt-4 font-[family-name:var(--font-space-grotesk)] text-xl font-bold text-white">
                    {track.name}
                  </h3>
                  <p className="mt-1 text-xs text-emerald-300/80">
                    {track.regionLabel} · {track.distanceKm} game km ({track.realDistanceKm} km real)
                  </p>
                  <p className="mt-3 flex-1 text-sm text-slate-400">
                    {track.description}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {track.highlights.map((h) => (
                      <span
                        key={h}
                        className="rounded-md bg-slate-800/80 px-2 py-0.5 text-[11px] text-slate-300"
                      >
                        {h}
                      </span>
                    ))}
                  </div>

                  <div className="mt-5">
                    {track.playable ? (
                      <Link
                        href="/play"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
                      >
                        Ride This Route
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="w-full cursor-not-allowed rounded-xl border border-slate-700/80 px-4 py-2.5 text-sm font-medium text-slate-500"
                      >
                        Coming Soon
                      </button>
                    )}
                  </div>
                </article>
              ))}

              {/* Coming soon roadmap card */}
              <article className="flex flex-col justify-between rounded-2xl border border-dashed border-slate-700 bg-slate-900/30 p-5">
                <div>
                  <Compass className="h-6 w-6 text-amber-400" aria-hidden="true" />
                  <h3 className="mt-3 font-[family-name:var(--font-space-grotesk)] text-lg font-bold text-white">
                    Suggest a Highway Route
                  </h3>
                  <p className="mt-2 text-sm text-slate-400">
                    Want to ride your own district highway in v2? Send a feature
                    request with your route suggestions.
                  </p>
                </div>
                <div className="mt-5">
                  <FeedbackDialog
                    triggerLabel="Request a Route"
                    triggerClassName="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm font-semibold text-amber-300 hover:bg-amber-500/20"
                  />
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Scoring breakdown */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-400">
                Transparent Rules
              </p>
              <h2 className="mt-1 font-[family-name:var(--font-space-grotesk)] text-3xl font-bold text-white">
                How Scoring Works
              </h2>
              <p className="mt-3 text-sm text-slate-400">
                The exact same pure scoring function runs in the browser and on
                the server during run verification. Sitting still earns zero
                points.
              </p>
              <ul className="mt-5 space-y-2 text-sm text-slate-300">
                {strings.scoring.notes.map((note) => (
                  <li key={note} className="flex gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
              {[
                { label: 'Distance travelled', val: '+1 / m', tone: 'text-slate-100' },
                { label: 'Crash-free kilometre', val: '+500', tone: 'text-emerald-400' },
                { label: 'Near miss (combo 1–5×)', val: '+50 × combo', tone: 'text-amber-300' },
                { label: 'Reaching Meherpur', val: '+2,000', tone: 'text-emerald-300' },
                { label: 'Crash: medical cost', val: '−500', tone: 'text-rose-400' },
                { label: 'Crash: bike repair', val: '−300', tone: 'text-rose-400' },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3.5"
                >
                  <span className="text-sm text-slate-300">{row.label}</span>
                  <span
                    className={`font-[family-name:var(--font-jetbrains-mono)] text-base font-bold ${row.tone}`}
                  >
                    {row.val}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Developer bio */}
        <section className="border-t border-slate-800/80 bg-[#0c121b]">
          <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 py-12 sm:px-6 md:flex-row md:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-400">
                Built By
              </p>
              <h2 className="mt-1 font-[family-name:var(--font-space-grotesk)] text-2xl font-bold text-white">
                {strings.developer.name}{' '}
                <span className="font-[family-name:var(--font-jetbrains-mono)] text-base font-medium text-slate-400">
                  ({strings.developer.handle})
                </span>
              </h2>
              <p className="mt-2 max-w-xl text-sm text-slate-400">
                {strings.developer.bio}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <a
                href={strings.developer.links.portfolio}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-emerald-500/60"
              >
                <Globe className="h-3.5 w-3.5 text-emerald-400" />
                munna-dev.web.app
                <ExternalLink className="h-3 w-3 opacity-60" />
              </a>
              <a
                href={strings.developer.links.site}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-emerald-500/60"
              >
                rabbihaque.dev
                <ExternalLink className="h-3 w-3 opacity-60" />
              </a>
              <a
                href={strings.developer.links.github}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-emerald-500/60"
              >
                <Github className="h-3.5 w-3.5" />
                GitHub
              </a>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
