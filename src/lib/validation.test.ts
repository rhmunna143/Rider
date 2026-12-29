import { describe, expect, it } from 'vitest';
import { validateRunPlausibility } from '@/lib/validation';
import { isValidDistrict, BANGLADESH_DISTRICTS } from '@/lib/districts';

describe('validateRunPlausibility', () => {
  it('accepts a realistic 10 km finished journey', () => {
    const res = validateRunPlausibility({
      trackDistanceMeter: 10_000,
      distanceMeter: 10_000,
      durationMs: 310_000, // ~116 km/h average
      status: 'FINISHED',
      serverElapsedMs: 315_000,
      nearMisses: 18,
      runLogLength: 20,
      runLog: [
        { type: 'near_miss', atMeter: 500, atMs: 16_000 },
        { type: 'crash', atMeter: 2_400, atMs: 75_000 },
      ],
    });
    expect(res.valid).toBe(true);
  });

  it('rejects finished run shorter than track distance', () => {
    const res = validateRunPlausibility({
      trackDistanceMeter: 10_000,
      distanceMeter: 8_500,
      durationMs: 300_000,
      status: 'FINISHED',
      nearMisses: 0,
      runLogLength: 0,
      runLog: [],
    });
    expect(res.valid).toBe(false);
  });

  it('rejects impossible speed / duration', () => {
    const res = validateRunPlausibility({
      trackDistanceMeter: 10_000,
      distanceMeter: 10_000,
      durationMs: 60_000, // 600 km/h
      status: 'FINISHED',
      nearMisses: 0,
      runLogLength: 0,
      runLog: [],
    });
    expect(res.valid).toBe(false);
  });

  it('rejects duration longer than server elapsed time', () => {
    const res = validateRunPlausibility({
      trackDistanceMeter: 10_000,
      distanceMeter: 10_000,
      durationMs: 400_000,
      status: 'FINISHED',
      serverElapsedMs: 120_000,
      nearMisses: 0,
      runLogLength: 0,
      runLog: [],
    });
    expect(res.valid).toBe(false);
  });

  it('rejects implausibly high near-miss spam', () => {
    const res = validateRunPlausibility({
      trackDistanceMeter: 10_000,
      distanceMeter: 10_000,
      durationMs: 300_000,
      status: 'FINISHED',
      nearMisses: 450,
      runLogLength: 450,
      runLog: [],
    });
    expect(res.valid).toBe(false);
  });
});

describe('districts list', () => {
  it('contains all 64 districts of Bangladesh', () => {
    expect(BANGLADESH_DISTRICTS.length).toBe(64);
    expect(isValidDistrict('Kushtia')).toBe(true);
    expect(isValidDistrict('Meherpur')).toBe(true);
    expect(isValidDistrict('Dhaka')).toBe(true);
    expect(isValidDistrict('Atlantis')).toBe(false);
  });
});
