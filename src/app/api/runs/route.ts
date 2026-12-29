import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { checkRateLimit } from '@/lib/rate-limit';
import { extractEphemeralRateKey } from '@/lib/geo';
import { runSubmitSchema, validateRunPlausibility } from '@/lib/validation';
import { scoreRun } from '@/game/scoring';
import { getTrackManifest } from '@/game/tracks';

export async function GET() {
  const authResult = await requireActiveUser();
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status },
    );
  }

  try {
    const runs = await prisma.trackScore.findMany({
      where: { userId: authResult.user.id },
      orderBy: { startedAt: 'desc' },
      take: 50,
    });
    return NextResponse.json({ runs });
  } catch (err) {
    console.error('Fetch runs error:', err);
    return NextResponse.json(
      { error: 'Failed to load run history.' },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  const authResult = await requireActiveUser();
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status },
    );
  }

  const rlKey = `${extractEphemeralRateKey(req.headers)}:${authResult.user.id}`;
  const rl = await checkRateLimit('runs-submit', rlKey, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many run submissions. Please slow down.' },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = runSubmitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid run submission.', issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const manifest = getTrackManifest(data.trackId);
  if (!manifest) {
    return NextResponse.json({ error: 'Unknown track.' }, { status: 400 });
  }

  const trackDistanceMeter = manifest.distanceKm * 1000;
  // Server recomputes score from run log, ignoring any client-supplied score
  const computed = scoreRun(
    data.runLog,
    data.distanceMeter,
    data.status === 'FINISHED',
  );

  try {
    const existing = data.runId
      ? await prisma.trackScore.findUnique({ where: { id: data.runId } })
      : await prisma.trackScore.findUnique({
          where: { clientRunId: data.clientRunId },
        });

    if (existing) {
      if (existing.userId !== authResult.user.id) {
        return NextResponse.json(
          { error: 'Run does not belong to this user.' },
          { status: 403 },
        );
      }
      if (existing.status !== 'STARTED') {
        return NextResponse.json(
          { error: 'Run has already been submitted.' },
          { status: 409 },
        );
      }

      const serverElapsedMs = Date.now() - existing.startedAt.getTime();
      const plausibility = validateRunPlausibility({
        trackDistanceMeter,
        distanceMeter: data.distanceMeter,
        durationMs: data.durationMs,
        status: data.status,
        serverElapsedMs,
        nearMisses: computed.nearMisses,
        runLogLength: data.runLog.length,
        runLog: data.runLog,
      });

      if (!plausibility.valid) {
        const rejected = await prisma.trackScore.update({
          where: { id: existing.id },
          data: {
            status: 'INVALIDATED',
            verified: false,
            invalidReason: plausibility.reason ?? 'Failed server plausibility check',
            distanceMeter: data.distanceMeter,
            durationMs: data.durationMs,
            endedAt: new Date(),
          },
        });
        return NextResponse.json(
          {
            error: plausibility.reason ?? 'Run failed verification.',
            run: rejected,
          },
          { status: 400 },
        );
      }

      const updated = await prisma.trackScore.update({
        where: { id: existing.id },
        data: {
          status: data.status,
          score: computed.score,
          distanceMeter: data.distanceMeter,
          maxSpeedKmh: data.maxSpeedKmh,
          nearMisses: computed.nearMisses,
          crashCount: computed.crashCount,
          safeKm: computed.safeKm,
          durationMs: data.durationMs,
          runLog: data.runLog,
          cameraUsed: data.cameraUsed ?? existing.cameraUsed,
          inputUsed: data.inputUsed ?? existing.inputUsed,
          source: 'live',
          verified: true,
          endedAt: new Date(),
        },
      });

      return NextResponse.json({ run: updated, verified: true });
    }

    // Fallback: if /api/runs/start failed earlier, keep in personal history unranked
    const saved = await prisma.trackScore.create({
      data: {
        clientRunId: data.clientRunId,
        userId: authResult.user.id,
        trackId: data.trackId,
        mode: 'JOURNEY',
        character: data.character,
        status: data.status,
        score: computed.score,
        distanceMeter: data.distanceMeter,
        maxSpeedKmh: data.maxSpeedKmh,
        nearMisses: computed.nearMisses,
        crashCount: computed.crashCount,
        safeKm: computed.safeKm,
        durationMs: data.durationMs,
        runLog: data.runLog,
        cameraUsed: data.cameraUsed ?? null,
        inputUsed: data.inputUsed ?? null,
        source: 'guest_sync',
        verified: false,
        endedAt: new Date(),
      },
    });

    return NextResponse.json({ run: saved, verified: false });
  } catch (err) {
    console.error('Run submit error:', err);
    return NextResponse.json(
      { error: 'Failed to save run.' },
      { status: 500 },
    );
  }
}
