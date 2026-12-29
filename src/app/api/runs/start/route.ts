import { NextResponse } from 'next/server';
import { requireActiveUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { checkRateLimit } from '@/lib/rate-limit';
import { extractEphemeralRateKey } from '@/lib/geo';
import { runStartSchema } from '@/lib/validation';
import { getTrackManifest } from '@/game/tracks';

export async function POST(req: Request) {
  const authResult = await requireActiveUser();
  if (!authResult.ok) {
    return NextResponse.json(
      { error: authResult.error },
      { status: authResult.status },
    );
  }

  const rlKey = `${extractEphemeralRateKey(req.headers)}:${authResult.user.id}`;
  const rl = await checkRateLimit('runs-start', rlKey, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many run starts. Please wait a moment.' },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = runStartSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid run start payload.', issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const manifest = getTrackManifest(parsed.data.trackId);
  if (!manifest || !manifest.playable) {
    return NextResponse.json(
      { error: 'This track is not yet playable.' },
      { status: 400 },
    );
  }

  try {
    const existing = await prisma.trackScore.findUnique({
      where: { clientRunId: parsed.data.clientRunId },
    });
    if (existing) {
      if (existing.userId !== authResult.user.id) {
        return NextResponse.json({ error: 'Run ID conflict.' }, { status: 409 });
      }
      return NextResponse.json({
        runId: existing.id,
        startedAt: existing.startedAt,
      });
    }

    const created = await prisma.trackScore.create({
      data: {
        clientRunId: parsed.data.clientRunId,
        userId: authResult.user.id,
        trackId: parsed.data.trackId,
        mode: 'JOURNEY',
        character: parsed.data.character,
        status: 'STARTED',
        cameraUsed: parsed.data.cameraUsed ?? null,
        inputUsed: parsed.data.inputUsed ?? null,
        source: 'live',
        verified: false,
      },
    });

    return NextResponse.json({
      runId: created.id,
      startedAt: created.startedAt,
    });
  } catch (err) {
    console.error('Run start error:', err);
    return NextResponse.json(
      { error: 'Could not start ranked run.' },
      { status: 500 },
    );
  }
}
