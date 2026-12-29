import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

const invalidateRunSchema = z.object({
  reason: z.string().trim().min(3).max(300),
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

  const parsed = invalidateRunSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Please provide an invalidation reason (3–300 characters).' },
      { status: 400 },
    );
  }

  const existing = await prisma.trackScore.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: 'Run not found.' }, { status: 404 });
  }

  try {
    const [updated] = await prisma.$transaction([
      prisma.trackScore.update({
        where: { id },
        data: {
          status: 'INVALIDATED',
          verified: false,
          invalidReason: parsed.data.reason,
        },
      }),
      prisma.auditLog.create({
        data: {
          actorId: authResult.user.id,
          targetId: id,
          action: 'RUN_INVALIDATED',
          reason: parsed.data.reason,
        },
      }),
    ]);

    return NextResponse.json({ run: updated });
  } catch (err) {
    console.error('Invalidate run error:', err);
    return NextResponse.json(
      { error: 'Failed to invalidate run.' },
      { status: 500 },
    );
  }
}
