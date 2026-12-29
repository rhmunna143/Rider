import Link from 'next/link';
import { SignUp } from '@clerk/nextjs';
import { SiteHeader } from '@/components/common/SiteHeader';
import { SiteFooter } from '@/components/common/SiteFooter';
import { isClerkConfigured } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default function SignUpPage() {
  const configured = isClerkConfigured();

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-12">
        {configured ? (
          <div className="space-y-4 text-center">
            <p className="text-sm text-slate-300">
              Create an account to save scores permanently on the cloud and
              represent your home district.
            </p>
            <div className="flex justify-center">
              <SignUp
                fallbackRedirectUrl="/profile"
                signInUrl="/sign-in"
              />
            </div>
          </div>
        ) : (
          <div className="max-w-md rounded-2xl border border-slate-800 bg-slate-900/70 p-6 text-center">
            <h1 className="font-[family-name:var(--font-space-grotesk)] text-2xl font-bold text-white">
              Sign-up Not Configured
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              Set Clerk keys in <code className="font-mono text-emerald-300">.env</code> to
              enable cloud accounts. You can still play immediately as a guest.
            </p>
            <Link
              href="/play"
              className="mt-5 inline-flex rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950"
            >
              Play as Guest
            </Link>
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
