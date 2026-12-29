import type { Role, User, UserStatus } from '@prisma/client';
import { prisma, isDatabaseConfigured } from './prisma';

export function isClerkConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() &&
      process.env.CLERK_SECRET_KEY?.trim(),
  );
}

export interface SessionUser {
  clerkId: string;
  user: User;
}

/**
 * Resolves the current Clerk user ID safely. Returns null if Clerk is not
 * configured or the request is unauthenticated.
 */
export async function getClerkUserId(): Promise<string | null> {
  if (!isClerkConfigured()) return null;
  try {
    const { auth } = await import('@clerk/nextjs/server');
    const session = await auth();
    return session.userId ?? null;
  } catch {
    return null;
  }
}

/**
 * Returns the authenticated DB user row, creating a default USER record if a
 * valid Clerk user signed in before webhook delivery finished.
 */
export async function getCurrentDbUser(): Promise<SessionUser | null> {
  const clerkId = await getClerkUserId();
  if (!clerkId || !isDatabaseConfigured()) return null;

  let user = await prisma.user.findUnique({ where: { clerkId } });
  if (!user) {
    try {
      const { currentUser } = await import('@clerk/nextjs/server');
      const clerkUser = await currentUser();
      const primaryEmail =
        clerkUser?.emailAddresses?.find(
          (e) => e.id === clerkUser.primaryEmailAddressId,
        )?.emailAddress ??
        clerkUser?.emailAddresses?.[0]?.emailAddress ??
        null;
      const fullName = [clerkUser?.firstName, clerkUser?.lastName]
        .filter(Boolean)
        .join(' ')
        .trim();

      user = await prisma.user.create({
        data: {
          clerkId,
          email: primaryEmail,
          name: fullName || clerkUser?.username || 'Rider',
        },
      });
    } catch {
      return null;
    }
  }

  return { clerkId, user };
}

export function isActiveStatus(status: UserStatus): boolean {
  return status === 'ACTIVE';
}

export function isAdminRole(role: Role): boolean {
  return role === 'ADMIN' || role === 'SUPERADMIN';
}

export function isSuperAdminRole(role: Role): boolean {
  return role === 'SUPERADMIN';
}

export interface AuthGuardResult {
  ok: true;
  user: User;
}

export interface AuthGuardFailure {
  ok: false;
  status: number;
  error: string;
}

export async function requireActiveUser(): Promise<
  AuthGuardResult | AuthGuardFailure
> {
  if (!isDatabaseConfigured()) {
    return { ok: false, status: 503, error: 'Database is not configured.' };
  }
  const session = await getCurrentDbUser();
  if (!session) {
    return { ok: false, status: 401, error: 'Authentication required.' };
  }
  if (session.user.deletedAt) {
    return { ok: false, status: 403, error: 'Account has been deleted.' };
  }
  if (!isActiveStatus(session.user.status)) {
    return {
      ok: false,
      status: 403,
      error: `Account is ${session.user.status.toLowerCase()}.`,
    };
  }
  return { ok: true, user: session.user };
}

export async function requireAdmin(
  requireSuper = false,
): Promise<AuthGuardResult | AuthGuardFailure> {
  const result = await requireActiveUser();
  if (!result.ok) return result;
  if (requireSuper && !isSuperAdminRole(result.user.role)) {
    return { ok: false, status: 403, error: 'Superadmin access required.' };
  }
  if (!isAdminRole(result.user.role)) {
    return { ok: false, status: 403, error: 'Admin access required.' };
  }
  return result;
}
