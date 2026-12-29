import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET(req: Request) {
  const authResult = await requireAdmin(false);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status },
    );
  }

  const url = new URL(req.url);
  const query = url.searchParams.get('q')?.trim() || '';
  const status = url.searchParams.get('status')?.trim() || '';
  const role = url.searchParams.get('role')?.trim() || '';

  try {
    const users = await prisma.user.findMany({
      where: {
        deletedAt: null,
        ...(status && ['ACTIVE', 'SUSPENDED', 'BANNED'].includes(status)
          ? { status: status as 'ACTIVE' | 'SUSPENDED' | 'BANNED' }
          : {}),
        ...(role && ['USER', 'ADMIN', 'SUPERADMIN'].includes(role)
          ? { role: role as 'USER' | 'ADMIN' | 'SUPERADMIN' }
          : {}),
        ...(query
          ? {
              OR: [
                { name: { contains: query, mode: 'insensitive' } },
                { email: { contains: query, mode: 'insensitive' } },
                { homeDistrict: { contains: query, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        statusReason: true,
        homeDistrict: true,
        country: true,
        city: true,
        createdAt: true,
        runs: {
          orderBy: { startedAt: 'desc' },
          take: 5,
          select: {
            id: true,
            trackId: true,
            score: true,
            status: true,
            source: true,
            verified: true,
            durationMs: true,
            crashCount: true,
            invalidReason: true,
            startedAt: true,
          },
        },
      },
    });

    return NextResponse.json({
      users,
      currentAdminRole: authResult.user.role,
    });
  } catch (err) {
    console.error('Admin users list error:', err);
    return NextResponse.json(
      { error: 'Failed to load users.' },
      { status: 500 },
    );
  }
}
