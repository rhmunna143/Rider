import type {
  BikeCustomization,
  BikePaintId,
  BodyKitId,
  CameraMode,
  GraphicsPreset,
  LocalRun,
  RiderCharacter,
  UnderglowColorId,
} from '@/game/types';

const KEYS = {
  anonId: 'ride:anonId',
  runs: 'ride:guestRuns',
  character: 'ride:character',
  camera: 'ride:camera',
  graphics: 'ride:graphics',
  muted: 'ride:muted',
  controlMode: 'ride:controlMode',
  tiltCalibration: 'ride:tiltCalibration',
  syncedIds: 'ride:syncedRunIds',
  bodyKit: 'ride:bodyKit',
  paint: 'ride:paint',
  underglow: 'ride:underglow',
} as const;

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function safeGet(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

export function getOrCreateAnonId(): string {
  const existing = safeGet(KEYS.anonId);
  if (existing && existing.length >= 16) return existing;
  const fresh = generateUuid();
  safeSet(KEYS.anonId, fresh);
  return fresh;
}

export function getSavedCharacter(): RiderCharacter {
  const val = safeGet(KEYS.character);
  return val === 'FEMALE' ? 'FEMALE' : 'MALE';
}

export function saveCharacter(character: RiderCharacter): void {
  safeSet(KEYS.character, character);
}

export function getSavedCamera(): CameraMode {
  const val = safeGet(KEYS.camera);
  return val === 'helmet' ? 'helmet' : 'chase';
}

export function saveCamera(camera: CameraMode): void {
  safeSet(KEYS.camera, camera);
}

export function getSavedGraphics(): GraphicsPreset {
  const val = safeGet(KEYS.graphics);
  if (val === 'low' || val === 'high' || val === 'balanced') return val;
  if (typeof window !== 'undefined' && window.innerWidth < 768) {
    return 'balanced';
  }
  return 'high';
}

export function saveGraphics(preset: GraphicsPreset): void {
  safeSet(KEYS.graphics, preset);
}

export function getSavedMuted(): boolean {
  return safeGet(KEYS.muted) === '1';
}

export function saveMuted(muted: boolean): void {
  safeSet(KEYS.muted, muted ? '1' : '0');
}

export function getSavedControlMode(): 'keyboard' | 'tilt' | 'touch' {
  const val = safeGet(KEYS.controlMode);
  if (val === 'tilt' || val === 'touch' || val === 'keyboard') return val;
  if (
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0)
  ) {
    return 'touch';
  }
  return 'keyboard';
}

export function saveControlMode(mode: 'keyboard' | 'tilt' | 'touch'): void {
  safeSet(KEYS.controlMode, mode);
}

export function getSavedTiltCalibration(): number {
  const raw = safeGet(KEYS.tiltCalibration);
  const parsed = raw ? Number(raw) : 0;
  return Number.isFinite(parsed) ? parsed : 0;
}

export function saveTiltCalibration(offsetDeg: number): void {
  safeSet(KEYS.tiltCalibration, String(offsetDeg));
}

export function getSavedBikeCustomization(): BikeCustomization {
  const kitRaw = safeGet(KEYS.bodyKit);
  const paintRaw = safeGet(KEYS.paint);
  const glowRaw = safeGet(KEYS.underglow);

  const bodyKit: BodyKitId =
    kitRaw === 'gp' || kitRaw === 'cafe' ? kitRaw : 'street';
  const paint: BikePaintId =
    paintRaw === 'emerald' || paintRaw === 'sapphire' || paintRaw === 'gold'
      ? paintRaw
      : 'crimson';
  const underglow: UnderglowColorId =
    glowRaw === 'emerald' ||
    glowRaw === 'cyan' ||
    glowRaw === 'amber' ||
    glowRaw === 'crimson' ||
    glowRaw === 'violet'
      ? glowRaw
      : 'emerald';

  return { bodyKit, paint, underglow };
}

export function saveBikeCustomization(custom: BikeCustomization): void {
  safeSet(KEYS.bodyKit, custom.bodyKit);
  safeSet(KEYS.paint, custom.paint);
  safeSet(KEYS.underglow, custom.underglow);
}

export function getGuestRuns(): LocalRun[] {
  const raw = safeGet(KEYS.runs);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as LocalRun[];
  } catch {
    return [];
  }
}

export function saveGuestRun(run: LocalRun): LocalRun[] {
  const runs = getGuestRuns().filter((r) => r.clientRunId !== run.clientRunId);
  const updated = [run, ...runs].slice(0, 50);
  safeSet(KEYS.runs, JSON.stringify(updated));
  return updated;
}

export function getBestGuestRun(trackId: string): LocalRun | null {
  const finished = getGuestRuns().filter(
    (r) => r.trackId === trackId && r.status === 'FINISHED',
  );
  if (finished.length === 0) return null;
  finished.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.durationMs - b.durationMs;
  });
  return finished[0] ?? null;
}

export function getUnsyncedGuestRuns(): LocalRun[] {
  const syncedRaw = safeGet(KEYS.syncedIds);
  let syncedSet = new Set<string>();
  if (syncedRaw) {
    try {
      const parsed = JSON.parse(syncedRaw);
      if (Array.isArray(parsed)) syncedSet = new Set(parsed.map(String));
    } catch {
      syncedSet = new Set();
    }
  }
  return getGuestRuns().filter((r) => !syncedSet.has(r.clientRunId));
}

export function markGuestRunsSynced(clientRunIds: string[]): void {
  const syncedRaw = safeGet(KEYS.syncedIds);
  const existing = new Set<string>();
  if (syncedRaw) {
    try {
      const parsed = JSON.parse(syncedRaw);
      if (Array.isArray(parsed)) {
        for (const id of parsed) existing.add(String(id));
      }
    } catch {
      // ignore
    }
  }
  for (const id of clientRunIds) existing.add(id);
  safeSet(KEYS.syncedIds, JSON.stringify(Array.from(existing).slice(-200)));
}
