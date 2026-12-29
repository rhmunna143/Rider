import { NextResponse } from 'next/server';
import { Webhook } from 'svix';
import { prisma, isDatabaseConfigured } from '@/lib/prisma';

interface ClerkWebhookEmail {
  id: string;
  email_address: string;
}

interface ClerkWebhookEvent {
  type: 'user.created' | 'user.updated' | 'user.deleted';
  data: {
    id: string;
    email_addresses?: ClerkWebhookEmail[];
    primary_email_address_id?: string | null;
    first_name?: string | null;
    last_name?: string | null;
    username?: string | null;
  };
}

export async function POST(req: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: 'Database is not configured.' },
      { status: 503 },
    );
  }

  const secret = process.env.CLERK_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { error: 'Clerk webhook secret is not configured.' },
      { status: 503 },
    );
  }

  const svixId = req.headers.get('svix-id');
  const svixTimestamp = req.headers.get('svix-timestamp');
  const svixSignature = req.headers.get('svix-signature');

  if (!svixId || !svixTimestamp || !svixSignature) {
    return NextResponse.json(
      { error: 'Missing Svix signature headers.' },
      { status: 400 },
    );
  }

  const rawBody = await req.text();
  let event: ClerkWebhookEvent;

  try {
    const wh = new Webhook(secret);
    event = wh.verify(rawBody, {
      'svix-id': svixId,
      'svix-timestamp': svixTimestamp,
      'svix-signature': svixSignature,
    }) as ClerkWebhookEvent;
  } catch {
    return NextResponse.json(
      { error: 'Invalid webhook signature.' },
      { status: 400 },
    );
  }

  try {
    if (event.type === 'user.created' || event.type === 'user.updated') {
      const email =
        event.data.email_addresses?.find(
          (e) => e.id === event.data.primary_email_address_id,
        )?.email_address ??
        event.data.email_addresses?.[0]?.email_address ??
        null;
      const fullName = [event.data.first_name, event.data.last_name]
        .filter(Boolean)
        .join(' ')
        .trim();

      await prisma.user.upsert({
        where: { clerkId: event.data.id },
        update: {
          email,
          name: fullName || event.data.username || 'Rider',
        },
        create: {
          clerkId: event.data.id,
          email,
          name: fullName || event.data.username || 'Rider',
        },
      });
    } else if (event.type === 'user.deleted') {
      const existing = await prisma.user.findUnique({
        where: { clerkId: event.data.id },
      });
      if (existing) {
        await prisma.$transaction([
          prisma.user.update({
            where: { id: existing.id },
            data: {
              clerkId: null,
              email: null,
              name: 'Deleted Rider',
              country: null,
              region: null,
              city: null,
              homeDistrict: null,
              deletedAt: new Date(),
            },
          }),
          prisma.ticket.updateMany({
            where: { userId: existing.id },
            data: {
              senderName: 'Deleted Rider',
              senderEmail: 'redacted@deleted.local',
            },
          }),
          prisma.analyticsEvent.updateMany({
            where: { userId: existing.id },
            data: { userId: null },
          }),
        ]);
      }
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error('Clerk webhook error:', err);
    return NextResponse.json(
      { error: 'Failed to process webhook.' },
      { status: 500 },
    );
  }
}
