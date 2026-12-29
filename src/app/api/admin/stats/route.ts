import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { toDhakaDayKey } from '@/lib/utils';

export async function GET() {
  const authResult = await requireAdmin(false);
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status },
    );
  }

  try {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const todayDhaka = toDhakaDayKey(now);

    const [
      events,
      openTickets,
      totalUsers,
      totalFinishedRuns,
      recentAudits,
      runsForSplits,
    ] = await Promise.all([
      prisma.analyticsEvent.findMany({
        where: { occurredAt: { gte: thirtyDaysAgo } },
        select: {
          type: true,
          anonId: true,
          userId: true,
          trackId: true,
          atMeter: true,
          country: true,
          region: true,
          city: true,
          props: true,
          occurredAt: true,
        },
        orderBy: { occurredAt: 'desc' },
        take: 10_000,
      }),
      prisma.ticket.count({
        where: { status: { in: ['OPEN', 'IN_PROGRESS'] } },
      }),
      prisma.user.count({ where: { deletedAt: null } }),
      prisma.trackScore.count({ where: { status: 'FINISHED' } }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: {
          actor: { select: { name: true, role: true } },
        },
      }),
      prisma.trackScore.findMany({
        where: { startedAt: { gte: thirtyDaysAgo } },
        select: { inputUsed: true, cameraUsed: true },
        take: 5000,
      }),
    ]);

    const dauSet = new Set<string>();
    const mauSet = new Set<string>();
    const guestAnonSet = new Set<string>();
    const signedUpAnonSet = new Set<string>();
    const dailyMap = new Map<string, Set<string>>();
    const areaMap = new Map<string, number>();
    const crashBinMap = new Map<number, number>();

    for (const evt of events) {
      const playerKey = evt.userId ?? evt.anonId;
      const dayKey = toDhakaDayKey(evt.occurredAt);

      mauSet.add(playerKey);
      if (dayKey === todayDhaka) dauSet.add(playerKey);

      if (!dailyMap.has(dayKey)) dailyMap.set(dayKey, new Set());
      dailyMap.get(dayKey)?.add(playerKey);

      if (!evt.userId) guestAnonSet.add(evt.anonId);
      if (evt.type === 'SIGN_UP') signedUpAnonSet.add(evt.anonId);

      const areaLabel = [evt.city, evt.region, evt.country]
        .filter(Boolean)
        .join(', ') || 'Unknown';
      areaMap.set(areaLabel, (areaMap.get(areaLabel) ?? 0) + 1);

      if (evt.type === 'CRASH' && typeof evt.atMeter === 'number') {
        // Bucket crash hotspots into 1 km segments (0..9)
        const kmBucket = Math.min(9, Math.max(0, Math.floor(evt.atMeter / 1000)));
        crashBinMap.set(kmBucket, (crashBinMap.get(kmBucket) ?? 0) + 1);
      }
    }

    const conversionRate =
      guestAnonSet.size > 0
        ? Math.round((signedUpAnonSet.size / guestAnonSet.size) * 1000) / 10
        : 0;

    const inputSplit: Record<string, number> = {
      keyboard: 0,
      tilt: 0,
      touch: 0,
    };
    const cameraSplit: Record<string, number> = {
      helmet: 0,
      chase: 0,
      mixed: 0,
    };
    for (const r of runsForSplits) {
      if (r.inputUsed && r.inputUsed in inputSplit) {
        inputSplit[r.inputUsed] += 1;
      }
      if (r.cameraUsed && r.cameraUsed in cameraSplit) {
        cameraSplit[r.cameraUsed] += 1;
      }
    }

    const dailySeries = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([day, set]) => ({ day, activePlayers: set.size }));

    const areaBreakdown = Array.from(areaMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([area, count]) => ({ area, count }));

    const crashHotspots = Array.from({ length: 10 }, (_, km) => ({
      kmLabel: `KM ${km}–${km + 1}`,
      crashes: crashBinMap.get(km) ?? 0,
    }));

    return NextResponse.json({
      timezone: 'Asia/Dhaka (UTC+6)',
      kpis: {
        dau: dauSet.size,
        mau: mauSet.size,
        conversionRate,
        openTickets,
        totalUsers,
        totalFinishedRuns,
      },
      dailySeries,
      areaBreakdown,
      crashHotspots,
      inputSplit,
      cameraSplit,
      recentAudits,
    });
  } catch (err) {
    console.error('Admin stats error:', err);
    return NextResponse.json(
      { error: 'Failed to load admin statistics.' },
      { status: 500 },
    );
  }
}
