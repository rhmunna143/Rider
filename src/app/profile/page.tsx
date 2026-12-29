import type { Metadata } from 'next';
import { SiteHeader } from '@/components/common/SiteHeader';
import { SiteFooter } from '@/components/common/SiteFooter';
import { ProfileClient } from '@/components/profile/ProfileClient';
import { isClerkConfigured } from '@/lib/auth';
import { isDatabaseConfigured } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Profile & Run History',
  description:
    'Manage your home district, default rider, camera preference, guest run sync, and account deletion.',
};

export default function ProfilePage() {
  const authEnabled = isClerkConfigured() && isDatabaseConfigured();
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-400">
            Player Settings
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-space-grotesk)] text-3xl font-bold text-white sm:text-4xl">
            Profile & History
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-400">
            Choose your home district for district leaderboards (changeable once
            every 30 days), manage preferences, and merge local guest runs.
          </p>
        </div>

        <ProfileClient authEnabled={authEnabled} />
      </main>
      <SiteFooter />
    </div>
  );
}
