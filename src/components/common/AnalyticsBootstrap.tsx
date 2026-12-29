'use client';

import { useEffect } from 'react';
import { trackSessionStartOnce } from '@/lib/analytics-client';

export function AnalyticsBootstrap() {
  useEffect(() => {
    trackSessionStartOnce();
  }, []);
  return null;
}
