import type { ControlMode, NormalizedInput } from './types';

export interface TiltSupportStatus {
  supported: boolean;
  needsPermission: boolean;
}

const TILT_MAX_DEG = 28; // ±25-30°
const TILT_DEAD_ZONE_DEG = 2.5; // 2-3°
const TILT_SMOOTHING = 0.22;

export function detectTiltSupport(): TiltSupportStatus {
  if (typeof window === 'undefined') {
    return { supported: false, needsPermission: false };
  }
  const hasEvent = 'DeviceOrientationEvent' in window;
  if (!hasEvent) return { supported: false, needsPermission: false };
  const DOE = window.DeviceOrientationEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  return {
    supported: true,
    needsPermission: typeof DOE?.requestPermission === 'function',
  };
}

export async function requestTiltPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
    return 'unsupported';
  }
  const DOE = window.DeviceOrientationEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  if (typeof DOE?.requestPermission !== 'function') {
    return 'granted';
  }
  try {
    const res = await DOE.requestPermission();
    return res === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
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

  private pendingCameraToggle = false;
  private pendingPauseToggle = false;
  private onPauseCallback: (() => void) | null = null;

  constructor(
    initialMode: ControlMode,
    initialCalibrationDeg = 0,
    onPause?: () => void,
  ) {
    this.mode = initialMode;
    this.calibrationOffsetDeg = initialCalibrationDeg;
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

  public getCalibrationOffsetDeg(): number {
    return this.calibrationOffsetDeg;
  }

  public calibrateTilt(): number {
    this.calibrationOffsetDeg = this.lastRawTiltDeg;
    this.smoothedTiltSteer = 0;
    return this.calibrationOffsetDeg;
  }

  public setCalibrationOffset(deg: number): void {
    this.calibrationOffsetDeg = deg;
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

    // Keyboard reading
    const kLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const kRight = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const kUp = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const kDown = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const kHorn = this.keys.has('KeyH');

    if (kHorn) horn = true;

    const keyboardActive = kLeft || kRight || kUp || kDown;

    if (this.mode === 'tilt' && !keyboardActive) {
      steer = this.smoothedTiltSteer;
      throttle = this.touchThrottle > 0 ? this.touchThrottle : 1; // auto-throttle unless braking on tilt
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
      // Allow simultaneous touch fallback if user taps buttons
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
      steer: Math.max(-1, Math.min(1, steer)),
      throttle: Math.max(0, Math.min(1, throttle)),
      brake: Math.max(0, Math.min(1, brake)),
      horn,
      cameraToggle,
      mode: effectiveMode,
    };
  }

  private startTiltListener(): void {
    if (this.tiltListening || typeof window === 'undefined') return;
    window.addEventListener('deviceorientation', this.handleOrientation);
    this.tiltListening = true;
  }

  private stopTiltListener(): void {
    if (!this.tiltListening || typeof window === 'undefined') return;
    window.removeEventListener('deviceorientation', this.handleOrientation);
    this.tiltListening = false;
  }

  private handleOrientation = (e: DeviceOrientationEvent): void => {
    const orientationAngle =
      (window.screen?.orientation?.angle ??
        (window as unknown as { orientation?: number }).orientation ??
        0) as number;

    let rawDeg = 0;
    if (orientationAngle === 90) {
      rawDeg = e.beta ?? 0;
    } else if (orientationAngle === -90 || orientationAngle === 270) {
      rawDeg = -(e.beta ?? 0);
    } else if (orientationAngle === 180) {
      rawDeg = -(e.gamma ?? 0);
    } else {
      rawDeg = e.gamma ?? 0;
    }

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
