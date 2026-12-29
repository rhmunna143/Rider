import type { Metadata } from 'next';
import { RideGameClient } from '@/components/game/RideGameClient';
import { isClerkConfigured } from '@/lib/auth';
import { isDatabaseConfigured } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Play Kushtia → Meherpur',
  description:
    'Ride through left-hand traffic from Kushtia to Meherpur in your browser.',
};

export default function PlayPage() {
  const authEnabled = isClerkConfigured() && isDatabaseConfigured();
  return <RideGameClient authEnabled={authEnabled} />;
}
