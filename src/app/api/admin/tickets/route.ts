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
  const emailStatus = url.searchParams.get('emailStatus')?.trim() || '';
  const q = url.searchParams.get('q')?.trim() || '';

  try {
    const [tickets, totalCount, failedMailCount, openCount] = await Promise.all([
      prisma.ticket.findMany({
        where: {
          ...(status &&
          ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].includes(status)
            ? { status: status as 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED' }
            : {}),
          ...(category &&
          ['BUG', 'FEEDBACK', 'FEATURE_REQUEST'].includes(category)
            ? { category: category as 'BUG' | 'FEEDBACK' | 'FEATURE_REQUEST' }
            : {}),
          ...(emailStatus &&
          ['PENDING', 'SENT', 'FAILED'].includes(emailStatus)
            ? { emailStatus: emailStatus as 'PENDING' | 'SENT' | 'FAILED' }
            : {}),
          ...(q
            ? {
                OR: [
                  { ticketCode: { contains: q, mode: 'insensitive' } },
                  { subject: { contains: q, mode: 'insensitive' } },
                  { senderEmail: { contains: q, mode: 'insensitive' } },
                  { senderName: { contains: q, mode: 'insensitive' } },
                  { message: { contains: q, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 150,
        include: {
          replies: {
            orderBy: { createdAt: 'asc' },
          },
        },
      }),
      prisma.ticket.count(),
      prisma.ticket.count({ where: { emailStatus: 'FAILED' } }),
      prisma.ticket.count({
        where: { status: { in: ['OPEN', 'IN_PROGRESS'] } },
      }),
    ]);

    return NextResponse.json({
      tickets,
      summary: {
        totalCount,
        failedMailCount,
        openCount,
      },
    });
  } catch (err) {
    console.error('Admin tickets fetch error:', err);
    return NextResponse.json(
      { error: 'Failed to load tickets.' },
      { status: 500 },
    );
  }
}
