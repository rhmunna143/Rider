import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin, isSuperAdminRole } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

const adminUserPatchSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED', 'BANNED']).optional(),
  role: z.enum(['USER', 'ADMIN']).optional(),
  reason: z.string().trim().max(300).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authResult = await requireAdmin(false);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status },
    );
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = adminUserPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid moderation payload.', issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target || target.deletedAt) {
    return NextResponse.json({ error: 'User not found.' }, { status: 404 });
  }

  // Admins cannot act against superadmins
  if (target.role === 'SUPERADMIN' && !isSuperAdminRole(authResult.user.role)) {
    return NextResponse.json(
      { error: 'Admins cannot modify a superadmin account.' },
      { status: 403 },
    );
  }

  // Only superadmins can promote or demote roles
  if (parsed.data.role && !isSuperAdminRole(authResult.user.role)) {
    return NextResponse.json(
      { error: 'Only superadmins can change user roles.' },
      { status: 403 },
    );
  }

  // Guard last superadmin against ban/suspend/demote
  if (target.role === 'SUPERADMIN') {
    const superCount = await prisma.user.count({
      where: { role: 'SUPERADMIN', deletedAt: null },
    });
    if (superCount <= 1 && (parsed.data.status || parsed.data.role)) {
      return NextResponse.json(
        { error: 'Cannot restrict or demote the last superadmin.' },
        { status: 400 },
      );
    }
  }

  const ops = [];
  let action = 'USER_UPDATED';

  if (parsed.data.status && parsed.data.status !== target.status) {
    action =
      parsed.data.status === 'SUSPENDED'
        ? 'USER_SUSPENDED'
        : parsed.data.status === 'BANNED'
          ? 'USER_BANNED'
          : 'USER_UNBANNED';
  }
  if (parsed.data.role && parsed.data.role !== target.role) {
    action = 'ROLE_CHANGED';
  }

  ops.push(
    prisma.user.update({
      where: { id },
      data: {
        ...(parsed.data.status ? { status: parsed.data.status } : {}),
        ...(parsed.data.reason !== undefined
          ? { statusReason: parsed.data.reason }
          : {}),
        ...(parsed.data.role ? { role: parsed.data.role } : {}),
      },
      select: {
        id: true,
        name: true,
        role: true,
        status: true,
        statusReason: true,
      },
    }),
  );

  ops.push(
    prisma.auditLog.create({
      data: {
        actorId: authResult.user.id,
        targetId: id,
        action,
        reason: parsed.data.reason ?? null,
      },
    }),
  );

  try {
    const [updated] = await prisma.$transaction(ops);
    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error('Admin user update error:', err);
    return NextResponse.json(
      { error: 'Failed to update user.' },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  // Only SUPERADMIN can delete accounts
  const authResult = await requireAdmin(true);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status },
    );
  }

  const { id } = await context.params;
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target || target.deletedAt) {
    return NextResponse.json({ error: 'User not found.' }, { status: 404 });
  }

  if (target.role === 'SUPERADMIN') {
    const superCount = await prisma.user.count({
      where: { role: 'SUPERADMIN', deletedAt: null },
    });
    if (superCount <= 1) {
      return NextResponse.json(
        { error: 'Cannot delete the last superadmin account.' },
        { status: 400 },
      );
    }
  }

  try {
    await prisma.$transaction([
      prisma.user.update({
        where: { id },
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
        where: { userId: id },
        data: {
          senderName: 'Deleted Rider',
          senderEmail: 'redacted@deleted.local',
        },
      }),
      prisma.analyticsEvent.updateMany({
        where: { userId: id },
        data: { userId: null },
      }),
      prisma.auditLog.create({
        data: {
          actorId: authResult.user.id,
          targetId: id,
          action: 'USER_DELETED',
          reason: 'Superadmin account anonymisation',
        },
      }),
    ]);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error('Admin delete user error:', err);
    return NextResponse.json(
      { error: 'Failed to delete user.' },
      { status: 500 },
    );
  }
}
