import type { Metadata } from 'next';
import { SiteHeader } from '@/components/common/SiteHeader';
import { SiteFooter } from '@/components/common/SiteFooter';

export const metadata: Metadata = {
  title: 'Privacy Notice',
  description:
    'How Ride handles location metadata, anonymous analytics IDs, diagnostics, feedback emails, retention, and account deletion.',
};

export default function PrivacyPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-400">
          Privacy & Data Protection
        </p>
        <h1 className="mt-2 font-[family-name:var(--font-space-grotesk)] text-3xl font-bold text-white sm:text-4xl">
          Privacy Notice
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          Last updated: 29 December 2026
        </p>

        <div className="mt-8 space-y-8 text-sm leading-relaxed text-slate-300">
          <section className="space-y-2">
            <h2 className="font-[family-name:var(--font-space-grotesk)] text-xl font-bold text-white">
              1. Location & Public District Leaderboards
            </h2>
            <p>
              For aggregate analytics only, Ride stores coarse location headers
              at the <strong>country, region, and city</strong> level. Raw IP
              addresses are never stored long term (they are used ephemerally in
              memory/Redis for sliding-window rate limiting).
            </p>
            <p>
              If you sign in and choose a <strong>home district</strong>, that
              district appears <strong>publicly</strong> alongside your display
              name on national and district leaderboards. IP location is never
              used to rank you on a district board.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-[family-name:var(--font-space-grotesk)] text-xl font-bold text-white">
              2. Anonymous Analytics ID
            </h2>
            <p>
              Guest players receive a random UUID stored in browser{' '}
              <code className="font-mono text-emerald-300">localStorage</code> so
              we can estimate active players, conversion, and highway crash
              hotspots (in Bangladesh Standard Time, UTC+6). Clearing browser
              data or switching devices resets this ID.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-[family-name:var(--font-space-grotesk)] text-xl font-bold text-white">
              3. Feedback & Bug Report Diagnostics
            </h2>
            <p>
              When you submit a ticket, you provide your email address so we can
              reply regarding your ticket code (e.g.{' '}
              <code className="font-mono text-amber-300">TKT-1042</code>). We
              also attach technical diagnostics: track ID, camera mode, input
              mode, device type, browser family, screen resolution, and
              approximate frame-rate band.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-[family-name:var(--font-space-grotesk)] text-xl font-bold text-white">
              4. Retention Periods & Account Deletion
            </h2>
            <ul className="list-disc space-y-1.5 pl-5 text-slate-300">
              <li>
                <strong>Analytics events:</strong> retained for up to 12 months
                for gameplay and crash-hotspot analysis, then aggregated or
                pruned.
              </li>
              <li>
                <strong>Support tickets:</strong> retained for up to 24 months
                after resolution unless redacted earlier upon account deletion.
              </li>
              <li>
                <strong>Account deletion:</strong> you can delete your account
                from <strong>Profile → Delete My Account</strong>. We clear your
                Clerk ID, email, name, coarse location, and home district,
                redact your ticket sender details, and unlink your analytics
                events. An anonymised row remains solely to preserve moderation
                audit log integrity.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-[family-name:var(--font-space-grotesk)] text-xl font-bold text-white">
              5. Open Data Credits
            </h2>
            <p>
              Road corridor data is attributed to{' '}
              <strong>© OpenStreetMap contributors</strong>. Smoothed elevation
              reference is credited to <strong>SRTM (NASA/USGS)</strong>.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
