import { NextResponse } from 'next/server';
import { requireActiveUser, isSuperAdminRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import {
  DISTRICT_CHANGE_COOLDOWN_MS,
  isValidDistrict,
} from '@/lib/districts';
import { extractCoarseGeo, extractEphemeralRateKey } from '@/lib/geo';
import { checkRateLimit } from '@/lib/rate-limit';
import { verifyTurnstileToken } from '@/lib/turnstile';
import { profileUpdateSchema } from '@/lib/validation';

export async function GET() {
  const authResult = await requireActiveUser();
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status },
    );
  }

  const user = authResult.user;
  const nextDistrictChangeAt = user.districtChangedAt
    ? new Date(user.districtChangedAt.getTime() + DISTRICT_CHANGE_COOLDOWN_MS)
    : null;

  return NextResponse.json({
    profile: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      homeDistrict: user.homeDistrict,
      districtChangedAt: user.districtChangedAt,
      canChangeDistrictAt:
        nextDistrictChangeAt && nextDistrictChangeAt.getTime() > Date.now()
          ? nextDistrictChangeAt
          : null,
      character: user.character,
      cameraPref: user.cameraPref ?? 'chase',
      createdAt: user.createdAt,
    },
  });
}

export async function PATCH(req: Request) {
  const authResult = await requireActiveUser();
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status },
    );
  }

  const rlKey = `${extractEphemeralRateKey(req.headers)}:${authResult.user.id}`;
  const rl = await checkRateLimit('profile-patch', rlKey, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many requests.' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = profileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid profile update.', issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { homeDistrict, character, cameraPref, turnstileToken } = parsed.data;
  const user = authResult.user;
  const updateData: {
    homeDistrict?: string;
    districtChangedAt?: Date;
    character?: 'MALE' | 'FEMALE';
    cameraPref?: string;
    country?: string | null;
    region?: string | null;
    city?: string | null;
  } = {};

  if (character) updateData.character = character;
  if (cameraPref) updateData.cameraPref = cameraPref;

  if (homeDistrict && homeDistrict !== user.homeDistrict) {
    if (!isValidDistrict(homeDistrict)) {
      return NextResponse.json(
        { error: 'Please select a valid district of Bangladesh.' },
        { status: 400 },
      );
    }

    // Require Turnstile on initial home district registration step
    if (!user.homeDistrict) {
      const verification = await verifyTurnstileToken(
        turnstileToken,
        'register_profile',
        extractEphemeralRateKey(req.headers),
      );
      if (!verification.ok) {
        return NextResponse.json(
          { error: verification.error },
          { status: verification.status },
        );
      }
      const geo = extractCoarseGeo(req.headers);
      updateData.country = geo.country;
      updateData.region = geo.region;
      updateData.city = geo.city;
    } else if (user.districtChangedAt) {
      const elapsed = Date.now() - user.districtChangedAt.getTime();
      if (elapsed < DISTRICT_CHANGE_COOLDOWN_MS) {
        const nextAllowed = new Date(
          user.districtChangedAt.getTime() + DISTRICT_CHANGE_COOLDOWN_MS,
        );
        return NextResponse.json(
          {
            error: `Home district can only be changed once every 30 days. Next eligible date: ${nextAllowed.toISOString().slice(0, 10)}.`,
          },
          { status: 400 },
        );
      }
    }

    updateData.homeDistrict = homeDistrict;
    updateData.districtChangedAt = new Date();
  }

  try {
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: updateData,
    });
    return NextResponse.json({
      profile: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        homeDistrict: updated.homeDistrict,
        districtChangedAt: updated.districtChangedAt,
        character: updated.character,
        cameraPref: updated.cameraPref ?? 'chase',
      },
    });
  } catch (err) {
    console.error('Profile update error:', err);
    return NextResponse.json(
      { error: 'Failed to update profile.' },
      { status: 500 },
    );
  }
}

export async function DELETE() {
  const authResult = await requireActiveUser();
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status },
    );
  }

  const user = authResult.user;
  if (isSuperAdminRole(user.role)) {
    const superCount = await prisma.user.count({
      where: { role: 'SUPERADMIN', deletedAt: null },
    });
    if (superCount <= 1) {
      return NextResponse.json(
        { error: 'The last superadmin account cannot be deleted.' },
        { status: 400 },
      );
    }
  }

  try {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          clerkId: null,
          email: null,
          name: 'Deleted Rider',
          country: null,
          region: null,
          city: null,
          homeDistrict: null,
          deletedAt: new Date(),
        },
      }),
      prisma.ticket.updateMany({
        where: { userId: user.id },
        data: {
          senderName: 'Deleted Rider',
          senderEmail: 'redacted@deleted.local',
        },
      }),
      prisma.analyticsEvent.updateMany({
        where: { userId: user.id },
        data: { userId: null },
      }),
      prisma.auditLog.create({
        data: {
          actorId: user.id,
          targetId: user.id,
          action: 'USER_DELETED',
          reason: 'Self-service account anonymisation',
        },
      }),
    ]);

    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error('Account delete error:', err);
    return NextResponse.json(
      { error: 'Failed to delete account.' },
      { status: 500 },
    );
  }
}
