import type { Metadata } from 'next';
import { SiteHeader } from '@/components/common/SiteHeader';
import { SiteFooter } from '@/components/common/SiteFooter';
import { AdminNav } from '@/components/admin/AdminNav';
import { AdminAnalyticsClient } from '@/components/admin/AdminAnalyticsClient';

export const metadata: Metadata = {
  title: 'Admin Analytics',
};

export default function AdminAnalyticsPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-10 sm:px-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-400">
            Operations & Moderation
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-space-grotesk)] text-3xl font-bold text-white">
            Analytics & Crash Hotspots
          </h1>
        </div>
        <AdminNav />
        <AdminAnalyticsClient />
      </main>
      <SiteFooter />
    </div>
  );
}
