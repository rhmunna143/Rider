export type TrackId =
  | 'kushtia-meherpur'
  | 'kushtia-iu'
  | 'kushtia-jhenaidah'
  | 'kushtia-pabna'
  | 'kushtia-rajbari';

export interface TrackManifest {
  id: TrackId;
  name: string;
  regionLabel: string;
  distanceKm: number; // game length, 10 for v1
  trafficSide: 'left';
  difficulty: 'easy' | 'medium' | 'hard';
  playable: boolean;
  description?: string;
  surfaceMix: { asphalt: number; rough: number; bridge: number };
  splinePoints: Array<{ x: number; y: number; z: number; bank?: number }>;
  checkpoints: Array<{ id: string; label: string; atMeter: number }>;
  landmarks: Array<{
    type:
      | 'gate'
      | 'tea_stall'
      | 'bridge'
      | 'bus_stop'
      | 'market'
      | 'shop'
      | 'school'
      | 'hospital'
      | 'mosque';
    atMeter: number;
    side: 'left' | 'right';
    label?: string;
    subtitle?: string;
    signColor?: string;
  }>;
  trafficDensity: number;
}

export type RiderCharacter = 'MALE' | 'FEMALE';
export type CameraMode = 'helmet' | 'chase';
export type GraphicsPreset = 'low' | 'balanced' | 'high';
export type ControlMode = 'keyboard' | 'tilt' | 'touch';
export type BodyKitId = 'street' | 'gp' | 'cafe';
export type BikePaintId = 'crimson' | 'emerald' | 'sapphire' | 'gold';
export type UnderglowColorId = 'off' | 'emerald' | 'cyan' | 'amber' | 'crimson' | 'violet';

export interface BikeCustomization {
  bodyKit: BodyKitId;
  paint: BikePaintId;
  underglow: UnderglowColorId;
}

export const BIKE_PAINTS: Record<BikePaintId, { label: string; hex: number; css: string }> = {
  crimson: { label: 'Crimson', hex: 0xdc2626, css: '#dc2626' },
  emerald: { label: 'Bengal Green', hex: 0x059669, css: '#059669' },
  sapphire: { label: 'Sapphire', hex: 0x2563eb, css: '#2563eb' },
  gold: { label: 'Solar Gold', hex: 0xd97706, css: '#d97706' },
};

export const UNDERGLOW_COLORS: Record<
  UnderglowColorId,
  { label: string; hex: number; css: string }
> = {
  off: { label: 'Off', hex: 0x000000, css: '#334155' },
  emerald: { label: 'Emerald', hex: 0x10b981, css: '#10b981' },
  cyan: { label: 'Cyan', hex: 0x06b6d4, css: '#06b6d4' },
  amber: { label: 'Amber', hex: 0xf59e0b, css: '#f59e0b' },
  crimson: { label: 'Crimson', hex: 0xef4444, css: '#ef4444' },
  violet: { label: 'Violet', hex: 0xa855f7, css: '#a855f7' },
};

export interface NormalizedInput {
  steer: number; // -1 (left) to +1 (right)
  throttle: number; // 0 to 1
  brake: number; // 0 to 1
  horn: boolean;
  cameraToggle: boolean;
  mode: ControlMode;
}

export type RunLogEntry = {
  type: 'near_miss' | 'crash';
  atMeter: number;
  atMs: number;
};

export type GamePhase =
  | 'idle'
  | 'playing'
  | 'paused'
  | 'finished'
  | 'gameover'
  | 'error';

export type FpsBucket = '<25' | '25-44' | '45-59' | '60+';

export interface GameSnapshot {
  phase: GamePhase;
  score: number;
  speedKmh: number;
  rpmRatio: number; // 0..1
  distanceMeter: number;
  totalDistanceMeter: number;
  remainingMeter: number;
  elapsedMs: number;
  nearMisses: number;
  crashCount: number;
  safeKm: number;
  combo: number;
  comboRemainingMs: number;
  invulnerable: boolean;
  cameraMode: CameraMode;
  controlMode: ControlMode;
  tiltAngleDeg: number;
  tiltSensorActive: boolean;
  tiltSource: 'orientation' | 'motion' | 'none';
  maxSpeedKmh: number;
  nextLandmarkLabel: string | null;
  nextLandmarkDistance: number | null;
  recentBanner: {
    id: number;
    text: string;
    tone: 'good' | 'bad' | 'info';
  } | null;
  fpsBucket: FpsBucket;
  fps: number;
  muted: boolean;
  errorMessage?: string;
  wrongWayWarning?: boolean;
  checkpointLabel?: string | null;
}

export interface LocalRun {
  clientRunId: string;
  serverRunId?: string;
  trackId: TrackId;
  character: RiderCharacter;
  status: 'FINISHED' | 'QUIT';
  score: number;
  distanceMeter: number;
  maxSpeedKmh: number;
  nearMisses: number;
  crashCount: number;
  safeKm: number;
  durationMs: number;
  runLog: RunLogEntry[];
  cameraUsed: 'helmet' | 'chase' | 'mixed';
  inputUsed: ControlMode;
  source: 'live' | 'guest_sync' | 'guest_local';
  completedAt: string;
}

export interface TrackCardSummary {
  id: TrackId;
  name: string;
  regionLabel: string;
  distanceKm: number;
  realDistanceKm: number;
  difficulty: 'easy' | 'medium' | 'hard';
  playable: boolean;
  description: string;
  highlights: string[];
}
