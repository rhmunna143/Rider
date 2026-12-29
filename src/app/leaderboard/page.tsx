import type { Metadata } from 'next';
import { SiteHeader } from '@/components/common/SiteHeader';
import { SiteFooter } from '@/components/common/SiteFooter';
import { LeaderboardClient } from '@/components/leaderboard/LeaderboardClient';

export const metadata: Metadata = {
  title: 'Leaderboards',
  description:
    'National and district leaderboards for verified Kushtia to Meherpur runs.',
};

export default function LeaderboardPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-400">
            Kushtia → Meherpur · Journey
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-space-grotesk)] text-3xl font-bold text-white sm:text-4xl">
            Leaderboards
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-400">
            One best verified live run per active player. Equal scores are
            ranked by faster finishing time.
          </p>
        </div>

        <LeaderboardClient />
      </main>
      <SiteFooter />
    </div>
  );
}
