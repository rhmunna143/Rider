import { z } from 'zod';
import { MAX_SPEED_KMH } from '@/game/scoring';

export const runLogEntrySchema = z.object({
  type: z.enum(['near_miss', 'crash']),
  atMeter: z.number().finite().min(0).max(12000),
  atMs: z.number().finite().min(0).max(3_600_000),
});

export const runStartSchema = z.object({
  clientRunId: z.string().min(8).max(100),
  trackId: z.enum([
    'kushtia-meherpur',
    'kushtia-iu',
    'kushtia-jhenaidah',
    'kushtia-pabna',
    'kushtia-rajbari',
  ]),
  character: z.enum(['MALE', 'FEMALE']),
  cameraUsed: z.enum(['helmet', 'chase', 'mixed']).optional(),
  inputUsed: z.enum(['keyboard', 'tilt', 'touch']).optional(),
});

export const runSubmitSchema = z.object({
  runId: z.string().min(4).max(100).optional(),
  clientRunId: z.string().min(8).max(100),
  trackId: z.enum([
    'kushtia-meherpur',
    'kushtia-iu',
    'kushtia-jhenaidah',
    'kushtia-pabna',
    'kushtia-rajbari',
  ]),
  character: z.enum(['MALE', 'FEMALE']),
  status: z.enum(['FINISHED', 'QUIT']),
  distanceMeter: z.number().int().min(0).max(10500),
  maxSpeedKmh: z.number().int().min(0).max(MAX_SPEED_KMH + 15),
  durationMs: z.number().int().min(1000).max(3_600_000),
  runLog: z.array(runLogEntrySchema).max(500),
  cameraUsed: z.enum(['helmet', 'chase', 'mixed']).optional(),
  inputUsed: z.enum(['keyboard', 'tilt', 'touch']).optional(),
});

export const guestSyncSchema = z.object({
  turnstileToken: z.string().optional(),
  anonId: z.string().min(8).max(100).optional(),
  runs: z.array(runSubmitSchema).min(1).max(50),
});

export const analyticsEventSchema = z.object({
  eventId: z.string().min(8).max(100),
  type: z.enum([
    'SESSION_START',
    'RUN_START',
    'CRASH',
    'RUN_FINISH',
    'RUN_QUIT',
    'SIGN_UP',
  ]),
  anonId: z.string().min(8).max(100),
  runId: z.string().max(100).optional(),
  trackId: z.string().max(64).optional(),
  atMeter: z.number().int().min(0).max(15000).optional(),
  props: z
    .record(z.union([z.string(), z.number(), z.boolean(), z.null()]))
    .optional(),
  occurredAt: z.string().datetime(),
});

export const analyticsBatchSchema = z.object({
  events: z.array(analyticsEventSchema).min(1).max(50),
});

export const ticketCreateSchema = z.object({
  senderName: z.string().trim().min(1).max(80).optional(),
  senderEmail: z.string().trim().email().max(160),
  category: z.enum(['BUG', 'FEEDBACK', 'FEATURE_REQUEST']),
  subject: z.string().trim().min(3).max(120),
  message: z.string().trim().min(10).max(3000),
  turnstileToken: z.string().optional(),
  metadata: z
    .object({
      trackId: z.string().max(64).optional(),
      cameraMode: z.string().max(32).optional(),
      inputMode: z.string().max(32).optional(),
      deviceType: z.string().max(32).optional(),
      browser: z.string().max(64).optional(),
      screenResolution: z.string().max(32).optional(),
      fpsBucket: z.string().max(32).optional(),
    })
    .optional(),
});

export const profileUpdateSchema = z.object({
  homeDistrict: z.string().trim().min(2).max(40).optional(),
  character: z.enum(['MALE', 'FEMALE']).optional(),
  cameraPref: z.enum(['helmet', 'chase']).optional(),
  turnstileToken: z.string().optional(),
});

export interface PlausibilityCheckResult {
  valid: boolean;
  reason?: string;
}

/**
 * Validates submitted run telemetry against track distance, elapsed server
 * time, maximum achievable motorcycle speed, and plausible near-miss rate.
 */
export function validateRunPlausibility(params: {
  trackDistanceMeter: number;
  distanceMeter: number;
  durationMs: number;
  status: 'FINISHED' | 'QUIT';
  serverElapsedMs?: number;
  nearMisses: number;
  runLogLength: number;
  runLog: Array<{ atMeter: number; atMs: number; type: 'near_miss' | 'crash' }>;
}): PlausibilityCheckResult {
  const {
    trackDistanceMeter,
    distanceMeter,
    durationMs,
    status,
    serverElapsedMs,
    nearMisses,
    runLog,
  } = params;

  if (distanceMeter < 0 || durationMs <= 0) {
    return { valid: false, reason: 'Negative distance or non-positive duration.' };
  }

  if (status === 'FINISHED' && distanceMeter < trackDistanceMeter) {
    return {
      valid: false,
      reason: 'Finished run is shorter than the track distance.',
    };
  }

  // Allow up to 12% margin + 5s for network jitter / clock skew.
  if (
    typeof serverElapsedMs === 'number' &&
    durationMs > serverElapsedMs * 1.12 + 5000
  ) {
    return {
      valid: false,
      reason: 'Reported duration exceeds server elapsed time.',
    };
  }

  // Maximum physical distance possible at top speed (+10% buffer).
  const maxMps = (MAX_SPEED_KMH / 3.6) * 1.1;
  const maxPossibleMeters = (durationMs / 1000) * maxMps + 50;
  if (distanceMeter > maxPossibleMeters) {
    return {
      valid: false,
      reason: 'Distance is physically impossible for the elapsed duration.',
    };
  }

  // Plausibility cap: max 1 near miss per ~1.1 seconds on average (plus small burst buffer).
  const maxPlausibleNearMisses = Math.max(8, Math.ceil(durationMs / 1100));
  if (nearMisses > maxPlausibleNearMisses) {
    return {
      valid: false,
      reason: 'Near-miss rate is implausibly high.',
    };
  }

  // Verify run log timestamps and distances are monotonic/in-bounds.
  let prevMs = -1;
  for (const entry of runLog) {
    if (entry.atMs < 0 || entry.atMs > durationMs + 1500) {
      return { valid: false, reason: 'Run log timestamp out of range.' };
    }
    if (entry.atMeter < 0 || entry.atMeter > distanceMeter + 100) {
      return { valid: false, reason: 'Run log distance out of range.' };
    }
    if (entry.atMs < prevMs) {
      return { valid: false, reason: 'Run log entries must be ordered by time.' };
    }
    prevMs = entry.atMs;
  }

  return { valid: true };
}
