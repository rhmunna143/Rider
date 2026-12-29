import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { checkRateLimit } from '@/lib/rate-limit';
import { extractEphemeralRateKey } from '@/lib/geo';
import { verifyTurnstileToken } from '@/lib/turnstile';
import { guestSyncSchema } from '@/lib/validation';
import { scoreRun } from '@/game/scoring';

export async function POST(req: Request) {
  const authResult = await requireActiveUser();
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status },
    );
  }

  const ephemeralIp = extractEphemeralRateKey(req.headers);
  const rlKey = `${ephemeralIp}:${authResult.user.id}`;
  const rl = await checkRateLimit('guest-sync', rlKey, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many sync attempts. Please wait a minute.' },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = guestSyncSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid sync payload.', issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const verification = await verifyTurnstileToken(
    parsed.data.turnstileToken,
    'guest_sync',
    ephemeralIp,
  );
  if (!verification.ok) {
    return NextResponse.json(
      { error: verification.error },
      { status: verification.status },
    );
  }

  try {
    const dataToInsert = parsed.data.runs.map((run) => {
      const scored = scoreRun(
        run.runLog,
        run.distanceMeter,
        run.status === 'FINISHED',
      );
      return {
        clientRunId: run.clientRunId,
        userId: authResult.user.id,
        guestId: parsed.data.anonId ?? null,
        trackId: run.trackId,
        mode: 'JOURNEY' as const,
        character: run.character,
        status: run.status,
        score: scored.score,
        distanceMeter: run.distanceMeter,
        maxSpeedKmh: run.maxSpeedKmh,
        nearMisses: scored.nearMisses,
        crashCount: scored.crashCount,
        safeKm: scored.safeKm,
        durationMs: run.durationMs,
        runLog: run.runLog,
        cameraUsed: run.cameraUsed ?? null,
        inputUsed: run.inputUsed ?? null,
        // Guest synced runs stay off national & district leaderboards forever
        source: 'guest_sync',
        verified: false,
        endedAt: new Date(),
      };
    });

    const result = await prisma.trackScore.createMany({
      data: dataToInsert,
      skipDuplicates: true,
    });

    // Also link any past anonymous analytics events to this user
    if (parsed.data.anonId) {
      await prisma.analyticsEvent.updateMany({
        where: { anonId: parsed.data.anonId, userId: null },
        data: { userId: authResult.user.id },
      });
    }

    return NextResponse.json({
      syncedCount: result.count,
      skippedDuplicates: parsed.data.runs.length - result.count,
      syncedIds: parsed.data.runs.map((r) => r.clientRunId),
    });
  } catch (err) {
    console.error('Guest sync error:', err);
    return NextResponse.json(
      { error: 'Failed to merge guest runs.' },
      { status: 500 },
    );
  }
}
