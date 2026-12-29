import { generateUuid, getOrCreateAnonId } from './guest-storage';

export type ClientEventType =
  | 'SESSION_START'
  | 'RUN_START'
  | 'CRASH'
  | 'RUN_FINISH'
  | 'RUN_QUIT'
  | 'SIGN_UP';

export interface QueuedEvent {
  eventId: string;
  type: ClientEventType;
  anonId: string;
  runId?: string;
  trackId?: string;
  atMeter?: number;
  props?: Record<string, string | number | boolean | null>;
  occurredAt: string;
}

const QUEUE_KEY = 'ride:eventQueue';
const MAX_QUEUE_SIZE = 100;
const BATCH_SIZE = 20;

let flushTimer: ReturnType<typeof setTimeout> | null = null;
let flushing = false;
let listenersAttached = false;

function readQueue(): QueuedEvent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedEvent[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(events: QueuedEvent[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      QUEUE_KEY,
      JSON.stringify(events.slice(-MAX_QUEUE_SIZE)),
    );
  } catch {
    // Ignore storage issues
  }
}

export function trackEvent(
  type: ClientEventType,
  details?: Omit<QueuedEvent, 'eventId' | 'type' | 'anonId' | 'occurredAt'>,
): void {
  if (typeof window === 'undefined') return;
  attachLifecycleListeners();

  const event: QueuedEvent = {
    eventId: generateUuid(),
    type,
    anonId: getOrCreateAnonId(),
    runId: details?.runId,
    trackId: details?.trackId,
    atMeter:
      typeof details?.atMeter === 'number'
        ? Math.max(0, Math.round(details.atMeter))
        : undefined,
    props: details?.props,
    occurredAt: new Date().toISOString(),
  };

  const queue = readQueue();
  queue.push(event);
  writeQueue(queue);

  if (queue.length >= BATCH_SIZE || type === 'RUN_FINISH' || type === 'SIGN_UP') {
    void flushEvents();
  } else {
    scheduleFlush(2500);
  }
}

function scheduleFlush(delayMs: number): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushEvents();
  }, delayMs);
}

export async function flushEvents(): Promise<void> {
  if (typeof window === 'undefined' || flushing) return;
  const queue = readQueue();
  if (queue.length === 0) return;

  flushing = true;
  const batch = queue.slice(0, BATCH_SIZE);

  try {
    const res = await fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ events: batch }),
      keepalive: true,
    });

    if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429)) {
      const sentIds = new Set(batch.map((e) => e.eventId));
      writeQueue(readQueue().filter((e) => !sentIds.has(e.eventId)));
    } else {
      scheduleFlush(10000);
    }
  } catch {
    scheduleFlush(10000);
  } finally {
    flushing = false;
  }
}

function flushViaBeacon(): void {
  if (typeof window === 'undefined' || !navigator.sendBeacon) return;
  const queue = readQueue();
  if (queue.length === 0) return;

  const batch = queue.slice(0, BATCH_SIZE);
  const blob = new Blob([JSON.stringify({ events: batch })], {
    type: 'application/json',
  });

  const sent = navigator.sendBeacon('/api/events', blob);
  if (sent) {
    const sentIds = new Set(batch.map((e) => e.eventId));
    writeQueue(readQueue().filter((e) => !sentIds.has(e.eventId)));
  }
}

function attachLifecycleListeners(): void {
  if (listenersAttached || typeof window === 'undefined') return;
  listenersAttached = true;

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushViaBeacon();
    }
  });
  window.addEventListener('pagehide', flushViaBeacon);
  window.addEventListener('online', () => {
    void flushEvents();
  });
}

let sessionTracked = false;
export function trackSessionStartOnce(): void {
  if (typeof window === 'undefined' || sessionTracked) return;
  sessionTracked = true;
  trackEvent('SESSION_START', {
    props: {
      viewportW: window.innerWidth,
      viewportH: window.innerHeight,
    },
  });
}
