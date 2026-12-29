'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { LogIn, User } from 'lucide-react';
import { useUser } from '@clerk/nextjs';

function ClerkPlayerBadge({
  compact = false,
  onAuthState,
}: {
  compact?: boolean;
  onAuthState?: (state: { loaded: boolean; signedIn: boolean }) => void;
}) {
  const { isLoaded, isSignedIn, user } = useUser();

  useEffect(() => {
    onAuthState?.({ loaded: isLoaded, signedIn: Boolean(isSignedIn) });
  }, [isLoaded, isSignedIn, onAuthState]);

  if (!isLoaded) return null;

  if (!isSignedIn || !user) {
    if (compact) {
      return (
        <Link
          href="/sign-in"
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-slate-950/75 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 backdrop-blur-md transition hover:bg-emerald-500/15"
        >
          <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
          Sign In
        </Link>
      );
    }
    return null;
  }

  const displayName =
    user.username ||
    user.firstName ||
    user.fullName ||
    user.primaryEmailAddress?.emailAddress?.split('@')[0] ||
    'Rider';
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <Link
      href="/profile"
      title={`Go to ${displayName}'s profile`}
      className="inline-flex items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-950/80 px-2.5 py-1.5 text-xs text-slate-100 backdrop-blur-md transition hover:border-emerald-400/70 hover:bg-slate-900"
    >
      {user.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={user.imageUrl}
          alt={displayName}
          className="h-6 w-6 rounded-full border border-emerald-400/60 object-cover"
        />
      ) : (
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20 text-[10px] font-bold text-emerald-300">
          {initials || <User className="h-3.5 w-3.5" />}
        </span>
      )}
      <span className="max-w-[110px] truncate font-semibold text-white">
        {displayName}
      </span>
    </Link>
  );
}

const hasClerkPublicKey = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim(),
);

export function PlayerBadge({
  compact = false,
  onAuthState,
}: {
  compact?: boolean;
  onAuthState?: (state: { loaded: boolean; signedIn: boolean }) => void;
}) {
  useEffect(() => {
    if (!hasClerkPublicKey) {
      onAuthState?.({ loaded: true, signedIn: false });
    }
  }, [onAuthState]);

  if (!hasClerkPublicKey) {
    return null;
  }
  return <ClerkPlayerBadge compact={compact} onAuthState={onAuthState} />;
}
