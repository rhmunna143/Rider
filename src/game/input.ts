import type { ControlMode, NormalizedInput } from './types';

export interface TiltSupportStatus {
  supported: boolean;
  needsPermission: boolean;
  secureContext: boolean;
}

const TILT_MAX_DEG = 22; // snappy responsive tilt steering range
const TILT_DEAD_ZONE_DEG = 2.0; // crisp center dead zone
const TILT_SMOOTHING = 0.34;
const GRAVITY = 9.81;

export function detectTiltSupport(): TiltSupportStatus {
  if (typeof window === 'undefined') {
    return { supported: false, needsPermission: false, secureContext: false };
  }
  const hasOrientation = 'DeviceOrientationEvent' in window;
  const hasMotion = 'DeviceMotionEvent' in window;
  const DOE = window.DeviceOrientationEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  return {
    supported: hasOrientation || hasMotion,
    needsPermission: typeof DOE?.requestPermission === 'function',
    secureContext: Boolean(window.isSecureContext),
  };
}

export async function requestTiltPermission(): Promise<
  'granted' | 'denied' | 'unsupported'
> {
  if (typeof window === 'undefined') return 'unsupported';
  const hasOrientation = 'DeviceOrientationEvent' in window;
  const hasMotion = 'DeviceMotionEvent' in window;
  if (!hasOrientation && !hasMotion) return 'unsupported';

  // Request iOS Safari DeviceOrientationEvent permission when required (must run in user gesture)
  const DOE = window.DeviceOrientationEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  if (typeof DOE?.requestPermission === 'function') {
    try {
      const res = await DOE.requestPermission();
      return res === 'granted' ? 'granted' : 'denied';
    } catch {
      return 'denied';
    }
  }

  // Some browsers gate DeviceMotionEvent separately
  const DME = window.DeviceMotionEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  if (typeof DME?.requestPermission === 'function') {
    try {
      const res = await DME.requestPermission();
      return res === 'granted' ? 'granted' : 'denied';
    } catch {
      return 'denied';
    }
  }

  // Android Chrome grants motion/orientation automatically on HTTPS origins
  return 'granted';
}

function getScreenAngle(): number {
  if (typeof window === 'undefined') return 0;
  const sAngle = window.screen?.orientation?.angle;
  if (typeof sAngle === 'number') return ((sAngle % 360) + 360) % 360;
  const legacy = (window as unknown as { orientation?: number }).orientation;
  if (typeof legacy === 'number') return ((legacy % 360) + 360) % 360;
  return 0;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export class GameInputController {
  private keys = new Set<string>();
  private touchSteer = 0;
  private touchThrottle = 0;
  private touchBrake = 0;
  private touchHorn = false;

  private mode: ControlMode = 'keyboard';
  private calibrationOffsetDeg = 0;
  private lastRawTiltDeg = 0;
  private smoothedTiltSteer = 0;
  private tiltListening = false;
  private orientationActive = false;
  private motionActive = false;
  private activeTiltSource: 'orientation' | 'motion' | 'none' = 'none';

  private pendingCameraToggle = false;
  private pendingPauseToggle = false;
  private onPauseCallback: (() => void) | null = null;

  constructor(
    initialMode: ControlMode,
    initialCalibrationDeg = 0,
    onPause?: () => void,
  ) {
    this.mode = initialMode;
    this.calibrationOffsetDeg = Number.isFinite(initialCalibrationDeg)
      ? clamp(initialCalibrationDeg, -25, 25)
      : 0;
    this.onPauseCallback = onPause ?? null;
  }

  public attach(): void {
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    if (this.mode === 'tilt') {
      this.startTiltListener();
    }
  }

  public detach(): void {
    if (typeof window === 'undefined') return;
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.stopTiltListener();
  }

  public setMode(mode: ControlMode): void {
    this.mode = mode;
    if (mode === 'tilt') {
      this.orientationActive = false;
      this.motionActive = false;
      this.activeTiltSource = 'none';
      this.smoothedTiltSteer = 0;
      this.startTiltListener();
    } else {
      this.stopTiltListener();
    }
  }

  public getMode(): ControlMode {
    return this.mode;
  }

  public getTiltAngleDeg(): number {
    return this.lastRawTiltDeg - this.calibrationOffsetDeg;
  }

  public getTiltSource(): 'orientation' | 'motion' | 'none' {
    return this.activeTiltSource;
  }

  public isTiltSensorActive(): boolean {
    return this.orientationActive || this.motionActive;
  }

  public getCalibrationOffsetDeg(): number {
    return this.calibrationOffsetDeg;
  }

  public calibrateTilt(): number {
    this.calibrationOffsetDeg = clamp(this.lastRawTiltDeg, -35, 35);
    this.smoothedTiltSteer = 0;
    return this.calibrationOffsetDeg;
  }

  public setCalibrationOffset(deg: number): void {
    this.calibrationOffsetDeg = Number.isFinite(deg) ? clamp(deg, -35, 35) : 0;
  }

  public setTouchState(partial: {
    steer?: number;
    throttle?: number;
    brake?: number;
    horn?: boolean;
  }): void {
    if (partial.steer !== undefined) this.touchSteer = partial.steer;
    if (partial.throttle !== undefined) this.touchThrottle = partial.throttle;
    if (partial.brake !== undefined) this.touchBrake = partial.brake;
    if (partial.horn !== undefined) this.touchHorn = partial.horn;
  }

  public triggerCameraToggle(): void {
    this.pendingCameraToggle = true;
  }

  public consumePauseToggle(): boolean {
    const val = this.pendingPauseToggle;
    this.pendingPauseToggle = false;
    return val;
  }

  public read(): NormalizedInput {
    let steer = 0;
    let throttle = 0;
    let brake = 0;
    let horn = this.touchHorn;

    const kLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const kRight = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const kUp = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const kDown = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const kHorn = this.keys.has('KeyH');

    if (kHorn) horn = true;

    const keyboardActive = kLeft || kRight || kUp || kDown;

    if (this.mode === 'tilt' && !keyboardActive) {
      steer = this.smoothedTiltSteer;
      // Auto-throttle in tilt mode unless player presses Brake; touch steer acts as backup
      if (steer === 0 && this.touchSteer !== 0) steer = this.touchSteer;
      throttle = this.touchThrottle > 0 ? this.touchThrottle : 1;
      brake = this.touchBrake;
      if (brake > 0.1) throttle = 0;
    } else if (this.mode === 'touch' && !keyboardActive) {
      steer = this.touchSteer;
      throttle = this.touchThrottle;
      brake = this.touchBrake;
    } else {
      if (kLeft) steer -= 1;
      if (kRight) steer += 1;
      if (kUp) throttle = 1;
      if (kDown) brake = 1;
      if (steer === 0 && this.touchSteer !== 0) steer = this.touchSteer;
      if (throttle === 0 && this.touchThrottle > 0) throttle = this.touchThrottle;
      if (brake === 0 && this.touchBrake > 0) brake = this.touchBrake;
    }

    const cameraToggle = this.pendingCameraToggle;
    this.pendingCameraToggle = false;

    const effectiveMode: ControlMode = keyboardActive
      ? 'keyboard'
      : this.mode;

    return {
      steer: clamp(steer, -1, 1),
      throttle: clamp(throttle, 0, 1),
      brake: clamp(brake, 0, 1),
      horn,
      cameraToggle,
      mode: effectiveMode,
    };
  }

  private applyTiltDeg(rawDeg: number): void {
    this.lastRawTiltDeg = rawDeg;
    const adjusted = rawDeg - this.calibrationOffsetDeg;

    let target = 0;
    if (Math.abs(adjusted) > TILT_DEAD_ZONE_DEG) {
      const sign = Math.sign(adjusted);
      const effective = Math.min(
        TILT_MAX_DEG - TILT_DEAD_ZONE_DEG,
        Math.abs(adjusted) - TILT_DEAD_ZONE_DEG,
      );
      target = (sign * effective) / (TILT_MAX_DEG - TILT_DEAD_ZONE_DEG);
    }

    this.smoothedTiltSteer +=
      (target - this.smoothedTiltSteer) * TILT_SMOOTHING;
  }

  private startTiltListener(): void {
    if (this.tiltListening || typeof window === 'undefined') return;
    // Attach ALL three motion/orientation APIs for maximum Android Chrome compatibility:
    // many budget/mid-range Android phones only report accelerometer (devicemotion) or
    // deviceorientationabsolute when gyroscope gamma/beta are null.
    window.addEventListener('deviceorientation', this.handleOrientation, true);
    window.addEventListener(
      'deviceorientationabsolute',
      this.handleOrientation,
      true,
    );
    window.addEventListener('devicemotion', this.handleDeviceMotion, true);
    this.tiltListening = true;
  }

  private stopTiltListener(): void {
    if (!this.tiltListening || typeof window === 'undefined') return;
    window.removeEventListener('deviceorientation', this.handleOrientation, true);
    window.removeEventListener(
      'deviceorientationabsolute',
      this.handleOrientation,
      true,
    );
    window.removeEventListener('devicemotion', this.handleDeviceMotion, true);
    this.tiltListening = false;
  }

  private handleOrientation = (e: Event): void => {
    const oe = e as DeviceOrientationEvent;
    const angle = getScreenAngle();

    let rawVal: number | null = null;
    if (angle === 90) {
      rawVal = typeof oe.beta === 'number' && Number.isFinite(oe.beta) ? oe.beta : null;
    } else if (angle === 270) {
      rawVal = typeof oe.beta === 'number' && Number.isFinite(oe.beta) ? -oe.beta : null;
    } else if (angle === 180) {
      rawVal = typeof oe.gamma === 'number' && Number.isFinite(oe.gamma) ? -oe.gamma : null;
    } else {
      rawVal = typeof oe.gamma === 'number' && Number.isFinite(oe.gamma) ? oe.gamma : null;
    }

    // Ignore null readings (common on accelerometer-only Android Chrome phones)
    if (rawVal === null) return;

    this.orientationActive = true;
    this.activeTiltSource = 'orientation';
    this.applyTiltDeg(rawVal);
  };

  private handleDeviceMotion = (e: DeviceMotionEvent): void => {
    // Prefer gyroscope-backed DeviceOrientation whenever valid readings are arriving
    if (this.orientationActive) return;

    const acc = e.accelerationIncludingGravity;
    if (!acc) return;
    const ax = typeof acc.x === 'number' && Number.isFinite(acc.x) ? acc.x : null;
    const ay = typeof acc.y === 'number' && Number.isFinite(acc.y) ? acc.y : null;
    if (ax === null || ay === null) return;

    const angle = getScreenAngle();
    let tiltRatio = 0;
    if (angle === 90) {
      tiltRatio = ay / GRAVITY;
    } else if (angle === 270) {
      tiltRatio = -ay / GRAVITY;
    } else if (angle === 180) {
      tiltRatio = ax / GRAVITY;
    } else {
      // Portrait: tilting right yields negative X gravity on Android/iOS
      tiltRatio = -ax / GRAVITY;
    }

    const rawDeg = (Math.asin(clamp(tiltRatio, -1, 1)) * 180) / Math.PI;
    this.motionActive = true;
    this.activeTiltSource = 'motion';
    this.applyTiltDeg(rawDeg);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }

    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Space'
    ) {
      e.preventDefault();
    }

    if (!e.repeat) {
      if (e.code === 'KeyC') {
        this.pendingCameraToggle = true;
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        this.pendingPauseToggle = true;
        this.onPauseCallback?.();
      }
    }

    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.touchSteer = 0;
    this.touchThrottle = 0;
    this.touchBrake = 0;
    this.touchHorn = false;
  };
}
