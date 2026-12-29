import { NextResponse } from 'next/server';
import { prisma, isDatabaseConfigured } from '@/lib/prisma';
import { isValidDistrict } from '@/lib/districts';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const trackId = url.searchParams.get('trackId') || 'kushtia-meherpur';
  const districtParam = url.searchParams.get('district')?.trim() || '';

  if (districtParam && !isValidDistrict(districtParam)) {
    return NextResponse.json(
      { error: 'Invalid district filter.' },
      { status: 400 },
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      trackId,
      district: districtParam || null,
      rankedPlayerCount: 0,
      entries: [],
      configured: false,
    });
  }

  try {
    // Only verified, live, FINISHED runs by ACTIVE non-deleted users qualify.
    const rawRuns = await prisma.trackScore.findMany({
      where: {
        trackId,
        mode: 'JOURNEY',
        source: 'live',
        verified: true,
        status: 'FINISHED',
        user: {
          status: 'ACTIVE',
          deletedAt: null,
          ...(districtParam ? { homeDistrict: districtParam } : {}),
        },
      },
      select: {
        id: true,
        userId: true,
        score: true,
        durationMs: true,
        nearMisses: true,
        crashCount: true,
        safeKm: true,
        character: true,
        maxSpeedKmh: true,
        endedAt: true,
        user: {
          select: {
            id: true,
            name: true,
            homeDistrict: true,
          },
        },
      },
      orderBy: [{ score: 'desc' }, { durationMs: 'asc' }],
      take: 500,
    });

    // Deduplicate to one best run per player (higher score, then shorter durationMs).
    const bestByPlayer = new Map<string, (typeof rawRuns)[number]>();
    for (const run of rawRuns) {
      if (!run.userId || !run.user) continue;
      if (!bestByPlayer.has(run.userId)) {
        bestByPlayer.set(run.userId, run);
      }
    }

    const ranked = Array.from(bestByPlayer.values()).sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.durationMs - b.durationMs;
    });

    const entries = ranked.slice(0, 100).map((run, idx) => ({
      rank: idx + 1,
      runId: run.id,
      userId: run.userId,
      playerName: run.user?.name || 'Anonymous Rider',
      homeDistrict: run.user?.homeDistrict ?? null,
      character: run.character,
      score: run.score,
      durationMs: run.durationMs,
      safeKm: run.safeKm,
      nearMisses: run.nearMisses,
      crashCount: run.crashCount,
      maxSpeedKmh: run.maxSpeedKmh,
      endedAt: run.endedAt,
    }));

    return NextResponse.json({
      trackId,
      district: districtParam || null,
      rankedPlayerCount: ranked.length,
      entries,
      configured: true,
    });
  } catch (err) {
    console.error('Leaderboard query error:', err);
    const code = (err as { code?: string } | null)?.code;
    if (code === 'P2021') {
      return NextResponse.json(
        {
          error:
            'Database tables are not pushed yet. Set DIRECT_URL in .env to your real Postgres direct connection URL and run pnpm db:push.',
        },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: 'Failed to load leaderboard.' },
      { status: 500 },
    );
  }
}
