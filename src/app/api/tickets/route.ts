import { NextResponse } from 'next/server';
import { prisma, isDatabaseConfigured } from '@/lib/prisma';
import { getCurrentDbUser } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { extractEphemeralRateKey } from '@/lib/geo';
import { verifyTurnstileToken } from '@/lib/turnstile';
import { ticketCreateSchema } from '@/lib/validation';

async function generateTicketCode(): Promise<string> {
  const count = await prisma.ticket.count();
  const base = 1001 + count;
  const suffix = Math.floor(Math.random() * 90) + 10;
  const candidate = `TKT-${base}`;
  const exists = await prisma.ticket.findUnique({
    where: { ticketCode: candidate },
    select: { id: true },
  });
  return exists ? `TKT-${base}${suffix}` : candidate;
}

export async function POST(req: Request) {
  const rateKey = extractEphemeralRateKey(req.headers);
  const rl = await checkRateLimit('tickets', rateKey, 6, 10 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many submissions. Please wait a few minutes.' },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = ticketCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Please check the form fields.', issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const verification = await verifyTurnstileToken(
    parsed.data.turnstileToken,
    'feedback_submit',
  );
  if (!verification.ok) {
    return NextResponse.json(
      { error: verification.error },
      { status: verification.status },
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Database is not configured yet. Please configure DATABASE_URL to store tickets.' },
      { status: 503 },
    );
  }

  const session = await getCurrentDbUser();

  try {
    const ticketCode = await generateTicketCode();
    const ticket = await prisma.ticket.create({
      data: {
        ticketCode,
        userId: session?.user.id ?? null,
        senderName: parsed.data.senderName ?? session?.user.name ?? 'Guest Rider',
        senderEmail: parsed.data.senderEmail,
        category: parsed.data.category,
        subject: parsed.data.subject,
        message: parsed.data.message,
        metadata: parsed.data.metadata ?? undefined,
      },
      select: {
        id: true,
        ticketCode: true,
        status: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ ticket }, { status: 201 });
  } catch (err) {
    console.error('Create ticket error:', err);
    return NextResponse.json(
      { error: 'Failed to submit ticket.' },
      { status: 500 },
    );
  }
}
