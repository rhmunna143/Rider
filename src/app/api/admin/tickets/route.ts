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
  const status = url.searchParams.get('status')?.trim() || '';
  const category = url.searchParams.get('category')?.trim() || '';

  try {
    const tickets = await prisma.ticket.findMany({
      where: {
        ...(status &&
        ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].includes(status)
          ? { status: status as 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED' }
          : {}),
        ...(category &&
        ['BUG', 'FEEDBACK', 'FEATURE_REQUEST'].includes(category)
          ? { category: category as 'BUG' | 'FEEDBACK' | 'FEATURE_REQUEST' }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        replies: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    return NextResponse.json({ tickets });
  } catch (err) {
    console.error('Admin tickets fetch error:', err);
    return NextResponse.json(
      { error: 'Failed to load tickets.' },
      { status: 500 },
    );
  }
}
