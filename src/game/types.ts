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

export type GamePhase = 'idle' | 'playing' | 'paused' | 'finished' | 'error';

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
