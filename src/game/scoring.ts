import type { RunLogEntry } from './types';

/**
 * Shared scoring constants (PRD v1.2 / DETAILS_PPLAN.md v1.1).
 * Keep all tuning values in this single module so client and server stay identical.
 */
export const SCORING = {
  METRE_POINTS: 1,
  SAFE_KM_BONUS: 500,
  NEAR_MISS_BASE: 50,
  MAX_COMBO: 5,
  COMBO_WINDOW_MS: 3000,
  FINISH_BONUS: 2000,
  CRASH_MEDICAL_COST: 500,
  CRASH_REPAIR_COST: 300,
  CRASH_TOTAL_PENALTY: 800,
  INVULNERABILITY_MS: 2000,
  KM_METERS: 1000,
} as const;

export const MAX_SPEED_KMH = 148;
export const GAME_TRACK_DISTANCE_METERS = 10_000;

export interface ScoreResult {
  score: number;
  safeKm: number;
  crashCount: number;
  nearMisses: number;
  maxCombo: number;
  finishBonus: number;
  distancePoints: number;
  safeKmPoints: number;
  nearMissPoints: number;
  crashPenalty: number;
}

/**
 * Pure scoring function over an ordered run log. Shared directly between the
 * browser game engine and the server verification route so both compute the
 * exact same score.
 *
 * Clean run with no near misses across 10 km:
 *   10,000 * 1 + 10 * 500 + 2,000 = 17,000
 */
export function scoreRun(
  log: RunLogEntry[],
  distanceMeter: number,
  finished: boolean,
): ScoreResult {
  const safeDistance = Math.max(0, Math.floor(distanceMeter));

  // Ensure deterministic chronological order without mutating input array.
  const ordered = [...log].sort((a, b) => a.atMs - b.atMs);

  let score = 0;
  let crashCount = 0;
  let nearMisses = 0;
  let nearMissPoints = 0;
  let crashPenalty = 0;
  let combo = 0;
  let maxCombo = 0;
  let lastNearMissMs = -Infinity;
  let lastAwardedKm = 0;
  let safeKm = 0;
  const crashedKms = new Set<number>();

  // Track distance incrementally so the score floor at 0 behaves faithfully.
  const awardDistanceUpTo = (targetMeter: number) => {
    const clamped = Math.min(safeDistance, Math.max(0, Math.floor(targetMeter)));
    const prevMeter = awardDistanceUpTo.lastMeter;
    if (clamped > prevMeter) {
      score += (clamped - prevMeter) * SCORING.METRE_POINTS;
      awardDistanceUpTo.lastMeter = clamped;
    }

    const reachedKm = Math.floor(clamped / SCORING.KM_METERS);
    for (let km = lastAwardedKm + 1; km <= reachedKm; km += 1) {
      if (!crashedKms.has(km - 1)) {
        safeKm += 1;
        score += SCORING.SAFE_KM_BONUS;
      }
    }
    if (reachedKm > lastAwardedKm) {
      lastAwardedKm = reachedKm;
    }
  };
  awardDistanceUpTo.lastMeter = 0;

  for (const entry of ordered) {
    if (entry.atMeter > safeDistance && !finished) {
      continue;
    }
    awardDistanceUpTo(entry.atMeter);

    if (entry.type === 'near_miss') {
      if (entry.atMs - lastNearMissMs <= SCORING.COMBO_WINDOW_MS) {
        combo = Math.min(SCORING.MAX_COMBO, combo + 1);
      } else {
        combo = 1;
      }
      lastNearMissMs = entry.atMs;
      if (combo > maxCombo) maxCombo = combo;
      const pts = SCORING.NEAR_MISS_BASE * combo;
      nearMisses += 1;
      nearMissPoints += pts;
      score += pts;
    } else if (entry.type === 'crash') {
      crashCount += 1;
      combo = 0;
      lastNearMissMs = -Infinity;
      const kmIndex = Math.max(0, Math.floor(entry.atMeter / SCORING.KM_METERS));
      crashedKms.add(kmIndex);
      crashPenalty += SCORING.CRASH_TOTAL_PENALTY;
      score = Math.max(0, score - SCORING.CRASH_TOTAL_PENALTY);
    }
  }

  awardDistanceUpTo(safeDistance);

  // Double-check safeKm bound
  const safeKmPoints = safeKm * SCORING.SAFE_KM_BONUS;
  const finishBonus = finished ? SCORING.FINISH_BONUS : 0;
  score += finishBonus;

  return {
    score: Math.max(0, Math.round(score)),
    safeKm,
    crashCount,
    nearMisses,
    maxCombo,
    finishBonus,
    distancePoints: safeDistance * SCORING.METRE_POINTS,
    safeKmPoints,
    nearMissPoints,
    crashPenalty,
  };
}

/**
 * Helper to compute live HUD combo state given current elapsed run time.
 */
export function getActiveComboState(
  lastNearMissMs: number,
  currentCombo: number,
  elapsedMs: number,
): { combo: number; remainingMs: number } {
  if (currentCombo <= 0 || !Number.isFinite(lastNearMissMs)) {
    return { combo: 0, remainingMs: 0 };
  }
  const elapsedSince = elapsedMs - lastNearMissMs;
  if (elapsedSince > SCORING.COMBO_WINDOW_MS) {
    return { combo: 0, remainingMs: 0 };
  }
  return {
    combo: currentCombo,
    remainingMs: Math.max(0, SCORING.COMBO_WINDOW_MS - elapsedSince),
  };
}
