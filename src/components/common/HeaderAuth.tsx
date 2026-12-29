'use client';

import Link from 'next/link';
import { LogIn, User } from 'lucide-react';
import { useUser } from '@clerk/nextjs';

function ClerkHeaderAuth() {
  const { isLoaded, isSignedIn, user } = useUser();

  if (!isLoaded) return null;

  if (!isSignedIn || !user) {
    return (
      <Link
        href="/sign-in"
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-emerald-500/60 hover:bg-slate-800 sm:text-sm"
      >
        <LogIn className="h-4 w-4 text-emerald-400" aria-hidden="true" />
        Sign In
      </Link>
    );
  }

  const displayName =
    user.username ||
    user.firstName ||
    user.fullName ||
    'Rider';

  return (
    <Link
      href="/profile"
      title={`View ${displayName}'s profile`}
      className="inline-flex items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900/80 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:border-emerald-500/60"
    >
      {user.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={user.imageUrl}
          alt={displayName}
          className="h-6 w-6 rounded-full border border-emerald-400/60 object-cover"
        />
      ) : (
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
          <User className="h-3.5 w-3.5" />
        </span>
      )}
      <span className="hidden max-w-[100px] truncate sm:inline">{displayName}</span>
    </Link>
  );
}

const hasClerkPublicKey = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim(),
);

export function HeaderAuth() {
  if (!hasClerkPublicKey) {
    return null;
  }
  return <ClerkHeaderAuth />;
}
