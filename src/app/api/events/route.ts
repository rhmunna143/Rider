import { NextResponse } from 'next/server';
import { prisma, isDatabaseConfigured } from '@/lib/prisma';
import { getCurrentDbUser } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { extractCoarseGeo, extractEphemeralRateKey } from '@/lib/geo';
import { analyticsBatchSchema } from '@/lib/validation';
import type { Prisma } from '@prisma/client';

export async function POST(req: Request) {
  const rateKey = extractEphemeralRateKey(req.headers);
  const rl = await checkRateLimit('events', rateKey, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded.' },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = analyticsBatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid analytics batch.', issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  if (!isDatabaseConfigured()) {
    // Gracefully accept in local guest-only preview without failing console logs.
    return NextResponse.json({
      accepted: parsed.data.events.length,
      persisted: false,
    });
  }

  const session = await getCurrentDbUser();
  const userId = session?.user.id ?? null;
  const geo = extractCoarseGeo(req.headers);

  try {
    const rows: Prisma.AnalyticsEventCreateManyInput[] = parsed.data.events.map(
      (evt) => ({
        eventId: evt.eventId,
        type: evt.type,
        anonId: evt.anonId,
        userId,
        runId: evt.runId ?? null,
        trackId: evt.trackId ?? null,
        atMeter: typeof evt.atMeter === 'number' ? evt.atMeter : null,
        props: evt.props ?? undefined,
        country: geo.country,
        region: geo.region,
        city: geo.city,
        occurredAt: new Date(evt.occurredAt),
      }),
    );

    const inserted = await prisma.analyticsEvent.createMany({
      data: rows,
      skipDuplicates: true,
    });

    // When a signed-in user emits SIGN_UP, link prior guest events for this anonId.
    if (userId) {
      const signUpAnonIds = Array.from(
        new Set(
          parsed.data.events
            .filter((e) => e.type === 'SIGN_UP')
            .map((e) => e.anonId),
        ),
      );
      if (signUpAnonIds.length > 0) {
        await prisma.analyticsEvent.updateMany({
          where: {
            anonId: { in: signUpAnonIds },
            userId: null,
          },
          data: { userId },
        });
      }
    }

    return NextResponse.json({
      accepted: parsed.data.events.length,
      inserted: inserted.count,
      persisted: true,
    });
  } catch (err) {
    console.error('Analytics ingestion error:', err);
    return NextResponse.json(
      { error: 'Failed to store analytics events.' },
      { status: 500 },
    );
  }
}
