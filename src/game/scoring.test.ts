import { describe, expect, it } from 'vitest';
import {
  GAME_TRACK_DISTANCE_METERS,
  SCORING,
  getActiveComboState,
  scoreRun,
} from './scoring';

describe('scoreRun', () => {
  it('scores a clean 10 km run with no near misses at exactly 17,000', () => {
    const result = scoreRun([], GAME_TRACK_DISTANCE_METERS, true);
    expect(result.score).toBe(17_000);
    expect(result.distancePoints).toBe(10_000);
    expect(result.safeKm).toBe(10);
    expect(result.safeKmPoints).toBe(5_000);
    expect(result.finishBonus).toBe(2_000);
    expect(result.crashCount).toBe(0);
    expect(result.nearMisses).toBe(0);
  });

  it('builds near-miss combos within 3 seconds capped at 5x', () => {
    const log = [
      { type: 'near_miss' as const, atMeter: 100, atMs: 5_000 },
      { type: 'near_miss' as const, atMeter: 160, atMs: 7_000 }, // 2x
      { type: 'near_miss' as const, atMeter: 220, atMs: 9_500 }, // 3x
      { type: 'near_miss' as const, atMeter: 280, atMs: 11_000 }, // 4x
      { type: 'near_miss' as const, atMeter: 340, atMs: 13_000 }, // 5x
      { type: 'near_miss' as const, atMeter: 400, atMs: 15_000 }, // capped 5x
    ];
    const result = scoreRun(log, 500, false);
    // 50*(1+2+3+4+5+5) = 1000
    expect(result.nearMisses).toBe(6);
    expect(result.maxCombo).toBe(5);
    expect(result.nearMissPoints).toBe(1000);
    expect(result.score).toBe(500 + 1000);
  });

  it('resets combo when gap between near misses exceeds 3 seconds', () => {
    const log = [
      { type: 'near_miss' as const, atMeter: 100, atMs: 5_000 }, // 50
      { type: 'near_miss' as const, atMeter: 200, atMs: 8_500 }, // > 3000ms -> resets to 1x = 50
    ];
    const result = scoreRun(log, 300, false);
    expect(result.nearMissPoints).toBe(100);
    expect(result.maxCombo).toBe(1);
  });

  it('deducts 800 per crash, resets combo, and forfeits that km safety bonus', () => {
    const log = [
      { type: 'near_miss' as const, atMeter: 1200, atMs: 25_000 }, // +50
      { type: 'crash' as const, atMeter: 1500, atMs: 30_000 }, // forfeits km index 1 (km 1->2), -800
      { type: 'near_miss' as const, atMeter: 1700, atMs: 31_000 }, // combo reset -> +50
    ];
    const result = scoreRun(log, 3000, false);
    // Km 0->1 safe (+500), km 1->2 crashed (0), km 2->3 safe (+500) => 2 safe km
    expect(result.safeKm).toBe(2);
    expect(result.crashCount).toBe(1);
    expect(result.crashPenalty).toBe(SCORING.CRASH_TOTAL_PENALTY);
    // 3000 + 1000 + 100 - 800 = 3300
    expect(result.score).toBe(3300);
  });

  it('never allows score to drop below zero even after repeated early crashes', () => {
    const log = [
      { type: 'crash' as const, atMeter: 20, atMs: 1_000 },
      { type: 'crash' as const, atMeter: 30, atMs: 4_000 },
      { type: 'crash' as const, atMeter: 40, atMs: 7_000 },
    ];
    const result = scoreRun(log, 50, false);
    expect(result.score).toBe(10); // floor at 0 after 40m crash, then +10m travelled to 50m
    expect(result.crashCount).toBe(3);

    const instantCrash = scoreRun(
      [{ type: 'crash' as const, atMeter: 50, atMs: 2_000 }],
      50,
      false,
    );
    expect(instantCrash.score).toBe(0);
  });

  it('awards zero points for sitting idle with no distance travelled', () => {
    const result = scoreRun([], 0, false);
    expect(result.score).toBe(0);
    expect(result.safeKm).toBe(0);
  });

  it('reports active combo countdown correctly', () => {
    expect(getActiveComboState(10_000, 3, 11_200)).toEqual({
      combo: 3,
      remainingMs: 1_800,
    });
    expect(getActiveComboState(10_000, 3, 13_500)).toEqual({
      combo: 0,
      remainingMs: 0,
    });
  });
});
