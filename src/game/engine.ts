import * as THREE from 'three';
import { GameAudio } from './audio';
import { BikeCameraController } from './camera';
import { createBikeRig, type BikeRig } from './characters';
import { GameInputController } from './input';
import { ROAD_HALF_WIDTH, RoadStreamer, type RoadSample } from './road';
import {
  MAX_SPEED_KMH,
  SCORING,
  getActiveComboState,
  scoreRun,
} from './scoring';
import { TrafficManager } from './traffic';
import { createGoldenHourEnvironment } from './textures';
import type {
  BikeCustomization,
  CameraMode,
  ControlMode,
  FpsBucket,
  GamePhase,
  GameSnapshot,
  GraphicsPreset,
  RiderCharacter,
  RunLogEntry,
  TrackManifest,
} from './types';

export interface EngineCallbacks {
  onSnapshot: (snapshot: GameSnapshot) => void;
  onCrash?: (atMeter: number, atMs: number) => void;
  onFinish?: (summary: {
    score: number;
    distanceMeter: number;
    durationMs: number;
    maxSpeedKmh: number;
    nearMisses: number;
    crashCount: number;
    safeKm: number;
    runLog: RunLogEntry[];
    cameraUsed: 'helmet' | 'chase' | 'mixed';
    inputUsed: ControlMode;
  }) => void;
  onGameOver?: (summary: {
    score: number;
    distanceMeter: number;
    durationMs: number;
    maxSpeedKmh: number;
    nearMisses: number;
    crashCount: number;
    safeKm: number;
    runLog: RunLogEntry[];
    cameraUsed: 'helmet' | 'chase' | 'mixed';
    inputUsed: ControlMode;
  }) => void;
  onCameraChange?: (camera: CameraMode) => void;
}

export interface EngineOptions {
  container: HTMLElement;
  manifest: TrackManifest;
  character: RiderCharacter;
  customization?: BikeCustomization;
  cameraMode: CameraMode;
  graphicsPreset: GraphicsPreset;
  controlMode: ControlMode;
  muted: boolean;
  tiltCalibrationDeg?: number;
  callbacks: EngineCallbacks;
}

const FIXED_DT = 1 / 60;
const MAX_FRAME_DT = 0.05;
const HUD_INTERVAL_MS = 80; // ~12.5 Hz updates outside React frame loop

function computeFpsBucket(fps: number): FpsBucket {
  if (fps < 25) return '<25';
  if (fps < 45) return '25-44';
  if (fps < 60) return '45-59';
  return '60+';
}

function isWebGLAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl')),
    );
  } catch {
    return false;
  }
}

function isMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.innerWidth < 820 ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0
  );
}

/**
 * Core Ride 3D engine. Strictly owns requestAnimationFrame, fixed-timestep
 * physics, collision detection, and Three.js disposal outside React renders.
 */
export class RideEngine {
  private readonly container: HTMLElement;
  private readonly manifest: TrackManifest;
  private readonly callbacks: EngineCallbacks;
  private readonly totalDistanceMeter: number;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  private skyDome: THREE.Mesh;
  private envHandle: { envMap: THREE.Texture; dispose: () => void } | null = null;
  private mirrorTarget: THREE.WebGLRenderTarget | null = null;
  private mirrorCam: THREE.PerspectiveCamera;
  private mirrorFrameTick = 0;
  private speedStreaks: THREE.LineSegments;
  private speedStreaksMat: THREE.LineBasicMaterial;
  private streakOffsets: Array<{ x: number; y: number; z: number; len: number }> = [];
  private camera: THREE.PerspectiveCamera;
  private road: RoadStreamer;
  private traffic: TrafficManager;
  private bike: BikeRig;
  private cameraCtrl: BikeCameraController;
  private input: GameInputController;
  private audio: GameAudio;

  private rafId: number | null = null;
  private lastFrameTime = 0;
  private accumulator = 0;
  private lastHudPush = 0;
  private disposed = false;

  // Game state
  private phase: GamePhase = 'idle';
  private graphicsPreset: GraphicsPreset;
  private character: RiderCharacter;
  private distanceMeter = 0;
  private laneX = -2.4; // start cleanly in LEFT lane (keep left!)
  private speedMps = 0;
  private maxSpeedKmh = 0;
  private prevSpeedMps = 0;
  private leanRad = 0;
  private suspY = 0;
  private suspVelY = 0;
  private pitchRad = 0;
  private wheelAngle = 0;
  private elapsedMs = 0;
  private invulnerableUntilMs = 0;
  private crashFallTimer = 0;
  private readonly crashFallDuration = 1.25;
  private crashFallSide: 1 | -1 = 1;
  private crashLeanRad = 0;
  private preGameOverCameraMode: CameraMode | null = null;
  private combo = 0;
  private lastNearMissMs = -Infinity;
  private runLog: RunLogEntry[] = [];
  private cameraUsage = new Set<CameraMode>();
  private lastInputMode: ControlMode;
  private lastCheckpointLabel: string | null = null;
  private checkpointBannerUntilMs = 0;
  private seenCheckpoints = new Set<string>();
  private bannerSeq = 0;
  private recentBanner: GameSnapshot['recentBanner'] = null;
  private bannerUntilMs = 0;

  // FPS tracking
  private fpsSamples: number[] = [];
  private currentFps = 60;

  private readonly tmpSample: RoadSample = {
    position: new THREE.Vector3(),
    forward: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    bank: 0,
  };
  private readonly resizeObserver: ResizeObserver | null = null;

  constructor(options: EngineOptions) {
    this.container = options.container;
    this.manifest = options.manifest;
    this.callbacks = options.callbacks;
    this.graphicsPreset = options.graphicsPreset;
    this.character = options.character;
    this.lastInputMode = options.controlMode;
    this.totalDistanceMeter = options.manifest.distanceKm * 1000;

    this.scene = new THREE.Scene();
    // Golden-hour hazy Kushtia–Meherpur sky & atmospheric mist (matched to Street View ref)
    this.scene.background = new THREE.Color(0xebd9c1);
    this.scene.fog = new THREE.FogExp2(0xe6dac9, 0.0020);

    // Custom sky dome gradient with low golden afternoon sun haze
    const skyGeo = new THREE.SphereGeometry(620, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0xb6c7d8) },
        midColor: { value: new THREE.Color(0xeae3d7) },
        horizonColor: { value: new THREE.Color(0xf6dfbe) },
        sunDir: { value: new THREE.Vector3(-0.08, 0.14, -1.0).normalize() },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        varying vec3 vWorldDir;
        void main() {
          float h = clamp(vWorldDir.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
          col = mix(col, topColor, smoothstep(0.24, 0.85, h));
          float sunDot = max(dot(normalize(vWorldDir), sunDir), 0.0);
          col += vec3(1.0, 0.94, 0.82) * pow(sunDot, 22.0) * 0.52;
          col += vec3(1.0, 0.98, 0.92) * pow(sunDot, 160.0) * 0.9;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    const width = Math.max(320, this.container.clientWidth || window.innerWidth);
    const height = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.15, 720);
    // Dedicated rear-facing camera for real live looking-glass mirrors in Helmet Cam
    this.mirrorCam = new THREE.PerspectiveCamera(64, 2.0, 0.25, 360);

    this.cameraCtrl = new BikeCameraController(options.cameraMode);
    this.cameraUsage.add(options.cameraMode);

    this.input = new GameInputController(
      options.controlMode,
      options.tiltCalibrationDeg ?? 0,
      () => {
        if (this.phase === 'playing') this.pause();
        else if (this.phase === 'paused') this.resume();
      },
    );

    this.audio = new GameAudio(options.muted);

    // Lighting — soft golden-hour sunlight + warm rear fill so trees & gates never render as flat black silhouettes
    const hemi = new THREE.HemisphereLight(0xfff5e4, 0x5c6b3d, 1.45);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffedd0, 1.4);
    sun.position.set(-40, 62, -160);
    sun.castShadow = options.graphicsPreset === 'high';
    if (sun.castShadow) {
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 260;
    }
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0xfff3dc, 0.9);
    fill.position.set(35, 55, 110);
    this.scene.add(fill);

    this.road = new RoadStreamer(this.scene, this.manifest, this.graphicsPreset);
    this.traffic = new TrafficManager(
      this.scene,
      this.road.spline,
      this.totalDistanceMeter,
      this.manifest.trafficDensity,
    );
    this.bike = createBikeRig(this.character, options.customization);
    this.bike.setCharacterVisibility(options.cameraMode === 'helmet');
    this.scene.add(this.bike.root);

    // 3D Speed Motion Blur Streaks (lightweight GPU-friendly radial velocity lines around camera)
    const streakCount = 44;
    const positions = new Float32Array(streakCount * 2 * 3);
    for (let i = 0; i < streakCount; i += 1) {
      const angle = (i / streakCount) * Math.PI * 2 + (i % 3) * 0.25;
      const radius = 2.6 + (i % 5) * 0.85;
      const x = Math.cos(angle) * radius;
      const y = 0.8 + Math.abs(Math.sin(angle)) * 2.8;
      const z = -((i * 1.9) % 28);
      const len = 3.2 + (i % 4) * 1.1;
      this.streakOffsets.push({ x, y, z, len });
    }
    const streakGeo = new THREE.BufferGeometry();
    streakGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.speedStreaksMat = new THREE.LineBasicMaterial({
      color: 0xfff5e0,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.speedStreaks = new THREE.LineSegments(streakGeo, this.speedStreaksMat);
    this.speedStreaks.frustumCulled = false;
    this.scene.add(this.speedStreaks);

    // Position initial frame nicely
    this.road.update(0);
    this.syncBikeTransform();

    if (!isWebGLAvailable()) {
      this.phase = 'error';
      this.pushSnapshot('WebGL is unavailable on this browser/device.');
      return;
    }

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: this.graphicsPreset !== 'low',
        powerPreference: 'high-performance',
      });
      this.applyRendererPreset();
      this.renderer.setSize(width, height);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.05;
      // Compile procedural golden-hour HDRI environment map for real PBR reflections!
      this.envHandle = createGoldenHourEnvironment(this.renderer);
      this.scene.environment =
        this.graphicsPreset === 'low' ? null : this.envHandle.envMap;
      // Live rear-view mirror render target (256x128 for blazing mobile & desktop speed!)
      this.mirrorTarget = new THREE.WebGLRenderTarget(256, 128, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      });
      this.bike.setMirrorTexture(
        this.graphicsPreset === 'low' ? null : this.mirrorTarget.texture,
      );
      this.renderer.domElement.style.display = 'block';
      this.renderer.domElement.style.width = '100%';
      this.renderer.domElement.style.height = '100%';
      this.renderer.domElement.setAttribute(
        'aria-label',
        '3D motorcycle highway canvas from Kushtia to Meherpur',
      );
      this.container.appendChild(this.renderer.domElement);
    } catch {
      this.phase = 'error';
      this.pushSnapshot('Failed to create WebGL rendering context.');
      return;
    }

    this.input.attach();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
    window.addEventListener('resize', this.handleResize);

    // Render initial preview scene right away
    this.cameraCtrl.update(this.camera, {
      dt: FIXED_DT,
      elapsedSec: 0,
      bikePos: this.bike.root.position,
      roadForward: this.tmpSample.forward,
      roadRight: this.tmpSample.right,
      speedRatio: 0,
      leanRad: 0,
      steer: 0,
    });
    this.renderer.render(this.scene, this.camera);
    this.pushSnapshot();
  }

  private applyRendererPreset(): void {
    if (!this.renderer) return;
    const rawDpr = window.devicePixelRatio || 1;
    // Mobile pixel ratio strictly capped at 1.5 (PRD & DETAILS_PPLAN)
    const maxDpr = isMobileDevice()
      ? 1.5
      : this.graphicsPreset === 'low'
        ? 1.0
        : this.graphicsPreset === 'balanced'
          ? 1.5
          : 2.0;
    this.renderer.setPixelRatio(Math.min(rawDpr, maxDpr));
    this.renderer.shadowMap.enabled = this.graphicsPreset === 'high';

    const fogDensity =
      this.graphicsPreset === 'low'
        ? 0.0038
        : this.graphicsPreset === 'balanced'
          ? 0.0024
          : 0.0018;
    this.scene.fog = new THREE.FogExp2(0xe8dac6, fogDensity);
    this.scene.environment =
      this.graphicsPreset === 'low' ? null : (this.envHandle?.envMap ?? null);
    this.bike.setMirrorTexture(
      this.graphicsPreset === 'low' ? null : (this.mirrorTarget?.texture ?? null),
    );
    this.road.setPreset(this.graphicsPreset);
  }

  private handleResize = (): void => {
    if (!this.renderer || this.disposed) return;
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.applyRendererPreset();
  };

  public start(): void {
    if (this.phase === 'error' || this.disposed) return;
    this.audio.unlock();
    this.resetRunState();
    this.phase = 'playing';
    this.lastFrameTime = performance.now();
    this.lastHudPush = 0;
    this.showBanner('Keep left! Ride to Meherpur', 'info', 2800);
    this.pushSnapshot();
    this.loop(this.lastFrameTime);
  }

  public restart(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.start();
  }

  public pause(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.audio.update(FIXED_DT, 0, 0, false);
    this.pushSnapshot();
  }

  public resume(): void {
    if (this.phase !== 'paused') return;
    this.audio.unlock();
    this.phase = 'playing';
    this.lastFrameTime = performance.now();
    this.pushSnapshot();
    if (this.rafId === null) {
      this.loop(this.lastFrameTime);
    }
  }

  public setCharacter(character: RiderCharacter): void {
    this.character = character;
    this.bike.setCharacter(character);
    this.bike.setCharacterVisibility(this.cameraCtrl.getMode() === 'helmet');
  }

  public setCustomization(custom: BikeCustomization): void {
    this.bike.setCustomization(custom);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraCtrl.setMode(mode);
    this.cameraUsage.add(mode);
    this.bike.setCharacterVisibility(mode === 'helmet');
    this.callbacks.onCameraChange?.(mode);
    this.pushSnapshot();
  }

  public toggleCamera(): void {
    const next = this.cameraCtrl.toggleMode();
    this.cameraUsage.add(next);
    this.bike.setCharacterVisibility(next === 'helmet');
    this.callbacks.onCameraChange?.(next);
    this.pushSnapshot();
  }

  public setGraphicsPreset(preset: GraphicsPreset): void {
    this.graphicsPreset = preset;
    this.applyRendererPreset();
    this.road.update(this.distanceMeter);
    this.pushSnapshot();
  }

  public setControlMode(mode: ControlMode): void {
    this.input.setMode(mode);
    this.lastInputMode = mode;
    this.pushSnapshot();
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
    this.pushSnapshot();
  }

  public calibrateTilt(): number {
    const offset = this.input.calibrateTilt();
    this.showBanner('Tilt calibrated', 'info', 1400);
    return offset;
  }

  public setTouchInput(partial: {
    steer?: number;
    throttle?: number;
    brake?: number;
    horn?: boolean;
  }): void {
    this.input.setTouchState(partial);
  }

  public getCurrentRunLog(): RunLogEntry[] {
    return [...this.runLog];
  }

  private resetRunState(): void {
    this.distanceMeter = 0;
    this.laneX = -2.4;
    this.speedMps = 6; // slight rolling start
    this.prevSpeedMps = 6;
    this.maxSpeedKmh = 0;
    this.leanRad = 0;
    this.suspY = 0;
    this.suspVelY = 0;
    this.pitchRad = 0;
    this.wheelAngle = 0;
    this.elapsedMs = 0;
    this.invulnerableUntilMs = 0;
    this.crashFallTimer = 0;
    this.crashFallSide = 1;
    this.crashLeanRad = 0;
    if (this.preGameOverCameraMode) {
      this.cameraCtrl.setMode(this.preGameOverCameraMode);
      this.bike.setCharacterVisibility(this.preGameOverCameraMode === 'helmet');
      this.preGameOverCameraMode = null;
    }
    this.bike.leanGroup.rotation.z = 0;
    this.bike.leanGroup.position.y = 0;
    this.combo = 0;
    this.lastNearMissMs = -Infinity;
    this.runLog = [];
    this.cameraUsage = new Set([this.cameraCtrl.getMode()]);
    this.seenCheckpoints.clear();
    this.lastCheckpointLabel = null;
    this.checkpointBannerUntilMs = 0;
    this.recentBanner = null;
    this.bannerUntilMs = 0;
    this.accumulator = 0;
    this.cameraCtrl.reset();
    this.traffic.reset();
    this.road.update(0);
    this.syncBikeTransform();
  }

  private showBanner(
    text: string,
    tone: 'good' | 'bad' | 'info',
    durationMs: number,
  ): void {
    this.bannerSeq += 1;
    this.recentBanner = { id: this.bannerSeq, text, tone };
    this.bannerUntilMs = this.elapsedMs + durationMs;
  }

  private loop = (now: number): void => {
    if (this.disposed || !this.renderer) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = Math.min(MAX_FRAME_DT, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    // Rolling FPS tracking
    const instFps = 1 / rawDt;
    this.fpsSamples.push(instFps);
    if (this.fpsSamples.length > 30) this.fpsSamples.shift();
    this.currentFps =
      this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;

    if (this.phase === 'playing') {
      this.accumulator += rawDt;
      while (this.accumulator >= FIXED_DT) {
        this.stepPhysics(FIXED_DT);
        this.accumulator -= FIXED_DT;
      }
    } else if (this.phase === 'gameover') {
      // Keep the crashed motorcycle tipped flat on the asphalt with a calm dramatic chase angle
      this.speedMps = Math.max(0, this.speedMps - 14 * rawDt);
      const targetFall = this.crashFallSide * 1.26;
      this.crashLeanRad += (targetFall - this.crashLeanRad) * Math.min(1, rawDt * 8.5);
      this.suspY += (0 - this.suspY) * Math.min(1, rawDt * 10);
      this.pitchRad += (0 - this.pitchRad) * Math.min(1, rawDt * 10);
      this.bike.updateSuspension(this.suspY, this.pitchRad, this.crashLeanRad);
      this.syncBikeTransform();
      this.cameraCtrl.update(this.camera, {
        dt: rawDt,
        elapsedSec: now / 1000,
        bikePos: this.bike.root.position,
        roadForward: this.tmpSample.forward,
        roadRight: this.tmpSample.right,
        speedRatio: 0,
        leanRad: 0,
        steer: 0,
      });
      this.updateSpeedStreaks(rawDt, 0);
      this.audio.update(rawDt, 0, 0, false);
    } else if (this.phase === 'finished') {
      // Gentle coast-down camera orbit after crossing finish
      this.speedMps = Math.max(0, this.speedMps - 8 * rawDt);
      this.distanceMeter = Math.min(
        this.totalDistanceMeter + 25,
        this.distanceMeter + this.speedMps * rawDt,
      );
      this.syncBikeTransform();
      this.cameraCtrl.update(this.camera, {
        dt: rawDt,
        elapsedSec: now / 1000,
        bikePos: this.bike.root.position,
        roadForward: this.tmpSample.forward,
        roadRight: this.tmpSample.right,
        speedRatio: this.speedMps / (MAX_SPEED_KMH / 3.6),
        leanRad: 0,
        steer: 0,
      });
      this.audio.update(rawDt, 0, 0, false);
    }

    // Render real-time rear-view looking-glass mirror reflection (every 2nd frame in Helmet Cam)
    this.mirrorFrameTick += 1;
    if (
      this.mirrorTarget &&
      this.graphicsPreset !== 'low' &&
      this.cameraCtrl.getMode() === 'helmet' &&
      this.mirrorFrameTick % 2 === 0
    ) {
      const s = this.tmpSample;
      const bp = this.bike.root.position;
      this.mirrorCam.position.set(
        bp.x + s.forward.x * 0.12,
        bp.y + 1.38,
        bp.z + s.forward.z * 0.12,
      );
      this.mirrorCam.lookAt(
        bp.x - s.forward.x * 32,
        bp.y + 1.24,
        bp.z - s.forward.z * 32,
      );
      const prevStreaksVis = this.speedStreaks.visible;
      this.bike.root.visible = false;
      this.speedStreaks.visible = false;
      this.renderer.setRenderTarget(this.mirrorTarget);
      this.renderer.render(this.scene, this.mirrorCam);
      this.renderer.setRenderTarget(null);
      this.bike.root.visible = true;
      this.speedStreaks.visible = prevStreaksVis;
    }

    this.renderer.render(this.scene, this.camera);

    if (now - this.lastHudPush >= HUD_INTERVAL_MS) {
      this.lastHudPush = now;
      this.pushSnapshot();
    }
  };

  private stepPhysics(dt: number): void {
    const inp = this.input.read();
    this.lastInputMode = inp.mode;

    if (inp.cameraToggle) {
      this.toggleCamera();
    }

    if (inp.horn) {
      this.audio.playHorn();
    }

    this.elapsedMs += dt * 1000;

    // Progressive cruise acceleration + player throttle/brake
    const progressRatio = Math.min(1, this.distanceMeter / this.totalDistanceMeter);
    const maxMps = (MAX_SPEED_KMH - 18 + progressRatio * 18) / 3.6;

    const onShoulder = Math.abs(this.laneX) > ROAD_HALF_WIDTH - 0.15;
    const baseAccel = onShoulder ? 5.2 : 11.8;
    const drag = onShoulder ? 0.96 : 0.992;

    // Crash-fall animation state machine: tip onto side, slide briefly, then pick back up
    const isFalling = this.crashFallTimer > 0;
    let effectiveSteer = inp.steer;
    if (isFalling) {
      this.crashFallTimer = Math.max(0, this.crashFallTimer - dt);
      const p = 1 - this.crashFallTimer / this.crashFallDuration;
      const targetCrashLean =
        p < 0.68 ? this.crashFallSide * 1.24 : 0;
      const lerpRate = p < 0.68 ? 11.5 : 7.5;
      this.crashLeanRad += (targetCrashLean - this.crashLeanRad) * Math.min(1, dt * lerpRate);
      if (p < 0.68) {
        effectiveSteer = 0;
        this.speedMps *= Math.pow(0.9, dt * 60);
        this.speedMps = Math.max(0, this.speedMps - 7.5 * dt);
      }
    } else if (Math.abs(this.crashLeanRad) > 0.001) {
      this.crashLeanRad += (0 - this.crashLeanRad) * Math.min(1, dt * 10);
    } else {
      this.crashLeanRad = 0;
    }

    if (isFalling && 1 - this.crashFallTimer / this.crashFallDuration < 0.68) {
      // No throttle acceleration while bike is lying down on the asphalt
    } else if (inp.throttle > 0.05) {
      this.speedMps += baseAccel * inp.throttle * dt;
    } else if (inp.brake > 0.05) {
      this.speedMps -= 21 * inp.brake * dt;
    } else {
      // Gentle coasting slowdown
      this.speedMps *= Math.pow(drag, dt * 60);
      this.speedMps -= 1.4 * dt;
    }

    this.speedMps = Math.max(0, Math.min(maxMps, this.speedMps));
    const speedKmh = this.speedMps * 3.6;
    if (speedKmh > this.maxSpeedKmh) this.maxSpeedKmh = speedKmh;

    // Steering responsiveness scales nicely with speed
    const steerAuthority = 4.2 + Math.min(5.2, this.speedMps * 0.22);
    this.laneX += effectiveSteer * steerAuthority * dt;
    const maxLane = ROAD_HALF_WIDTH + 1.35;
    this.laneX = Math.max(-maxLane, Math.min(maxLane, this.laneX));

    // Advance along road spline
    this.distanceMeter += this.speedMps * dt;
    this.wheelAngle += (this.speedMps / 0.32) * dt;

    // Smooth motorcycle lean & spring-damper suspension physics!
    const targetLean = -effectiveSteer * (0.28 + Math.min(0.24, this.speedMps * 0.008));
    this.leanRad += (targetLean - this.leanRad) * Math.min(1, dt * 10);

    // Longitudinal acceleration drives realistic brake-dive & throttle-squat pitch
    const accelMps2 = (this.speedMps - this.prevSpeedMps) / Math.max(0.001, dt);
    this.prevSpeedMps = this.speedMps;
    const targetPitch = Math.max(-0.085, Math.min(0.065, accelMps2 * 0.0045));
    this.pitchRad += (targetPitch - this.pitchRad) * Math.min(1, dt * 9);

    // Road texture bumps feed vertical impulses into chassis spring-damper
    const chunkIdx = Math.floor(this.distanceMeter / 250);
    const roughFactor = onShoulder ? 1.0 : chunkIdx % 6 === 4 ? 0.55 : 0.14;
    if (this.speedMps > 6) {
      const bump =
        Math.sin(this.distanceMeter * 1.4) * 0.25 +
        Math.sin(this.distanceMeter * 3.1) * 0.18;
      this.suspVelY += bump * roughFactor * (this.speedMps / 22) * dt * 16;
    }
    // Spring-damper integration (k=145, c=15)
    const springForce = -145 * this.suspY - 15 * this.suspVelY;
    this.suspVelY += springForce * dt;
    this.suspY = Math.max(-0.075, Math.min(0.075, this.suspY + this.suspVelY * dt));
    this.bike.updateSuspension(this.suspY, this.pitchRad, this.leanRad);

    // Update road chunks & traffic
    this.road.update(this.distanceMeter);
    const invulnerable = this.elapsedMs < this.invulnerableUntilMs;

    const trafficEvents = this.traffic.update(
      dt,
      this.distanceMeter,
      this.laneX,
      this.speedMps,
      invulnerable,
    );

    // Update combo expiry
    const comboState = getActiveComboState(
      this.lastNearMissMs,
      this.combo,
      this.elapsedMs,
    );
    this.combo = comboState.combo;

    if (trafficEvents.crashed) {
      this.handleCrash();
    } else if (trafficEvents.nearMissed) {
      this.handleNearMiss();
    }

    // Checkpoints
    for (const cp of this.manifest.checkpoints) {
      if (
        !this.seenCheckpoints.has(cp.id) &&
        this.distanceMeter >= cp.atMeter
      ) {
        this.seenCheckpoints.add(cp.id);
        this.lastCheckpointLabel = cp.label;
        this.checkpointBannerUntilMs = this.elapsedMs + 3200;
      }
    }

    // Visual bike updates
    this.bike.tailLightMat.emissiveIntensity = inp.brake > 0.1 ? 3.2 : 0.7;
    const blinkVisible = !invulnerable || Math.floor(this.elapsedMs / 95) % 2 === 0;
    for (const mat of this.bike.blinkMaterials) {
      mat.opacity = blinkVisible ? 1 : 0.45;
      mat.transparent = !blinkVisible;
    }

    this.syncBikeTransform();

    // Update camera
    const speedRatio = Math.min(1, this.speedMps / (MAX_SPEED_KMH / 3.6));
    const visualLean =
      this.crashFallTimer > 0 ? this.crashLeanRad : this.leanRad + this.crashLeanRad;
    this.cameraCtrl.update(this.camera, {
      dt,
      elapsedSec: this.elapsedMs / 1000,
      bikePos: this.bike.root.position,
      roadForward: this.tmpSample.forward,
      roadRight: this.tmpSample.right,
      speedRatio,
      leanRad: visualLean,
      steer: effectiveSteer,
    });

    // Update procedural audio, neon underglow, motion blur streaks & live helmet-cam speedometer
    const rpmRatio = Math.min(1, ((speedKmh % 36) / 36) * 0.45 + speedRatio * 0.55);
    this.bike.updateDash(speedKmh, rpmRatio);
    this.bike.updateUnderglow(this.elapsedMs / 1000, speedRatio, inp.throttle);
    this.updateSpeedStreaks(dt, speedRatio);
    this.audio.update(dt, rpmRatio, speedRatio, this.phase === 'playing');

    // Finish line check
    if (this.phase === 'playing' && this.distanceMeter >= this.totalDistanceMeter) {
      this.finishRun();
    }
  }

  private handleCrash(): void {
    this.runLog.push({
      type: 'crash',
      atMeter: Math.round(this.distanceMeter),
      atMs: Math.round(this.elapsedMs),
    });
    this.combo = 0;
    this.lastNearMissMs = -Infinity;
    this.invulnerableUntilMs = this.elapsedMs + SCORING.INVULNERABILITY_MS;
    this.crashFallSide = this.laneX >= 0 ? -1 : 1;
    this.suspVelY -= 1.35; // heavy suspension compression jolt on impact
    this.cameraCtrl.addShake(0.85);
    this.audio.playCrash();
    this.callbacks.onCrash?.(Math.round(this.distanceMeter), Math.round(this.elapsedMs));

    // Check whether deducting crash penalties dropped the score to 0 -> Game Over
    const after = scoreRun(
      this.runLog,
      Math.min(this.totalDistanceMeter, Math.round(this.distanceMeter)),
      false,
    );
    if (after.score <= 0) {
      this.triggerGameOver();
      return;
    }

    // Recover from same place after showing the bike fallen onto the asphalt
    this.crashFallTimer = this.crashFallDuration;
    this.speedMps = Math.max(0.8, this.speedMps * 0.16);
    this.showBanner('Crash! −500 medical, −300 repair', 'bad', 2400);
  }

  private triggerGameOver(): void {
    this.phase = 'gameover';
    this.speedMps = 0;
    this.crashFallTimer = this.crashFallDuration;
    this.recentBanner = null;
    this.bannerUntilMs = 0;

    // Temporarily switch to Chase Cam so the fallen bike on the asphalt is clearly visible
    if (this.cameraCtrl.getMode() === 'helmet') {
      this.preGameOverCameraMode = 'helmet';
      this.cameraCtrl.setMode('chase');
      this.bike.setCharacterVisibility(false);
    }

    const result = scoreRun(
      this.runLog,
      Math.min(this.totalDistanceMeter, Math.round(this.distanceMeter)),
      false,
    );
    const cameraUsed: 'helmet' | 'chase' | 'mixed' =
      this.cameraUsage.size > 1
        ? 'mixed'
        : this.cameraUsage.has('helmet')
          ? 'helmet'
          : 'chase';

    this.pushSnapshot();
    this.callbacks.onGameOver?.({
      score: result.score,
      distanceMeter: Math.min(this.totalDistanceMeter, Math.round(this.distanceMeter)),
      durationMs: Math.round(this.elapsedMs),
      maxSpeedKmh: Math.round(this.maxSpeedKmh),
      nearMisses: result.nearMisses,
      crashCount: result.crashCount,
      safeKm: result.safeKm,
      runLog: [...this.runLog],
      cameraUsed,
      inputUsed: this.lastInputMode,
    });
  }

  private handleNearMiss(): void {
    if (this.elapsedMs - this.lastNearMissMs <= SCORING.COMBO_WINDOW_MS) {
      this.combo = Math.min(SCORING.MAX_COMBO, this.combo + 1);
    } else {
      this.combo = 1;
    }
    this.lastNearMissMs = this.elapsedMs;
    this.runLog.push({
      type: 'near_miss',
      atMeter: Math.round(this.distanceMeter),
      atMs: Math.round(this.elapsedMs),
    });
    const pts = SCORING.NEAR_MISS_BASE * this.combo;
    this.audio.playNearMiss(this.combo);
    this.showBanner(
      this.combo > 1
        ? `Near Miss! +${pts} (${this.combo}× combo)`
        : `Near Miss! +${pts}`,
      'good',
      1500,
    );
  }

  private finishRun(): void {
    this.distanceMeter = this.totalDistanceMeter;
    this.phase = 'finished';
    this.audio.playFinish();
    const result = scoreRun(this.runLog, this.totalDistanceMeter, true);
    const cameraUsed: 'helmet' | 'chase' | 'mixed' =
      this.cameraUsage.size > 1
        ? 'mixed'
        : this.cameraUsage.has('helmet')
          ? 'helmet'
          : 'chase';

    this.pushSnapshot();
    this.callbacks.onFinish?.({
      score: result.score,
      distanceMeter: this.totalDistanceMeter,
      durationMs: Math.round(this.elapsedMs),
      maxSpeedKmh: Math.round(this.maxSpeedKmh),
      nearMisses: result.nearMisses,
      crashCount: result.crashCount,
      safeKm: result.safeKm,
      runLog: [...this.runLog],
      cameraUsed,
      inputUsed: this.lastInputMode,
    });
  }

  private syncBikeTransform(): void {
    const s = this.road.spline.sampleInto(this.distanceMeter, this.tmpSample);
    this.bike.root.position
      .copy(s.position)
      .addScaledVector(s.right, this.laneX);
    // Keep sky dome centered on rider so horizon haze & sun glow stay consistent
    this.skyDome.position.copy(s.position);
    // Motorcycle mesh faces -Z locally, so align -Z with forward tangent
    const yaw = Math.atan2(-s.forward.x, -s.forward.z);
    this.bike.root.rotation.set(0, yaw, 0);
    const totalLean =
      this.crashFallTimer > 0 || this.phase === 'gameover'
        ? this.crashLeanRad
        : this.leanRad + this.crashLeanRad;
    this.bike.leanGroup.rotation.z = totalLean;
    // Slightly lift pivot when tipped flat so handlebars & exhaust rest cleanly on asphalt
    const fallLift =
      Math.abs(this.crashLeanRad) > 0.05
        ? Math.abs(Math.sin(totalLean)) * 0.14
        : 0;
    this.bike.leanGroup.position.y = fallLift;
    this.bike.frontWheel.rotation.x = -this.wheelAngle;
    this.bike.rearWheel.rotation.x = -this.wheelAngle;
    this.bike.handlebarGroup.rotation.y =
      this.phase === 'gameover' ? this.crashFallSide * 0.38 : this.leanRad * 0.45;
  }

  private pushSnapshot(errorMessage?: string): void {
    const scored = scoreRun(
      this.runLog,
      Math.min(this.totalDistanceMeter, Math.round(this.distanceMeter)),
      this.phase === 'finished',
    );
    const comboState = getActiveComboState(
      this.lastNearMissMs,
      this.combo,
      this.elapsedMs,
    );
    const speedKmh = Math.round(this.speedMps * 3.6);
    const speedRatio = Math.min(1, this.speedMps / (MAX_SPEED_KMH / 3.6));
    const rpmRatio =
      this.phase === 'playing'
        ? Math.min(1, ((speedKmh % 36) / 36) * 0.45 + speedRatio * 0.55)
        : 0;

    const nextLm = this.manifest.landmarks.find(
      (l) => l.atMeter > this.distanceMeter + 20,
    );

    const activeBanner =
      this.recentBanner && this.elapsedMs <= this.bannerUntilMs
        ? this.recentBanner
        : null;

    this.callbacks.onSnapshot({
      phase: this.phase,
      score: scored.score,
      speedKmh,
      rpmRatio,
      distanceMeter: Math.min(this.totalDistanceMeter, Math.round(this.distanceMeter)),
      totalDistanceMeter: this.totalDistanceMeter,
      remainingMeter: Math.max(0, Math.round(this.totalDistanceMeter - this.distanceMeter)),
      elapsedMs: Math.round(this.elapsedMs),
      nearMisses: scored.nearMisses,
      crashCount: scored.crashCount,
      safeKm: scored.safeKm,
      combo: comboState.combo,
      comboRemainingMs: comboState.remainingMs,
      invulnerable: this.elapsedMs < this.invulnerableUntilMs,
      cameraMode: this.cameraCtrl.getMode(),
      controlMode: this.input.getMode(),
      tiltAngleDeg: this.input.getTiltAngleDeg(),
      tiltSensorActive: this.input.isTiltSensorActive(),
      tiltSource: this.input.getTiltSource(),
      maxSpeedKmh: Math.round(this.maxSpeedKmh),
      nextLandmarkLabel: nextLm?.label ?? null,
      nextLandmarkDistance: nextLm ? Math.max(0, Math.round(nextLm.atMeter - this.distanceMeter)) : null,
      recentBanner: activeBanner,
      fpsBucket: computeFpsBucket(this.currentFps),
      fps: Math.round(this.currentFps),
      muted: this.audio.isMuted(),
      errorMessage,
      wrongWayWarning: this.laneX > 0.7 && speedKmh > 18,
      checkpointLabel:
        this.elapsedMs <= this.checkpointBannerUntilMs
          ? this.lastCheckpointLabel
          : null,
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.input.detach();
    this.traffic.dispose();
    this.road.dispose();
    this.audio.dispose();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    this.envHandle?.dispose();
    this.envHandle = null;
    this.mirrorTarget?.dispose();
    this.mirrorTarget = null;
    this.speedStreaks.geometry.dispose();
    this.speedStreaksMat.dispose();
    this.bike.dispose();
  }

  private updateSpeedStreaks(dt: number, speedRatio: number): void {
    // Enable crisp velocity streaks above ~72 km/h on Balanced/High presets
    const intensity =
      this.graphicsPreset === 'low'
        ? 0
        : Math.max(0, (speedRatio - 0.48) / 0.52);

    this.speedStreaksMat.opacity = intensity * 0.34;
    this.speedStreaks.visible = intensity > 0.01;
    if (!this.speedStreaks.visible) return;

    const attr = this.speedStreaks.geometry.getAttribute(
      'position',
    ) as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const speed = 18 + intensity * 48;
    const origin = this.bike.root.position;
    const yaw = this.bike.root.rotation.y;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    for (let i = 0; i < this.streakOffsets.length; i += 1) {
      const st = this.streakOffsets[i];
      st.z += speed * dt;
      if (st.z > 8) st.z -= 34;

      const lx = st.x;
      const ly = st.y;
      const lz0 = st.z;
      const lz1 = st.z - st.len * (0.6 + intensity * 1.1);

      const base = i * 6;
      arr[base] = origin.x + lx * cosY + lz0 * sinY;
      arr[base + 1] = origin.y + ly;
      arr[base + 2] = origin.z - lx * sinY + lz0 * cosY;

      arr[base + 3] = origin.x + lx * cosY + lz1 * sinY;
      arr[base + 4] = origin.y + ly;
      arr[base + 5] = origin.z - lx * sinY + lz1 * cosY;
    }
    attr.needsUpdate = true;
  }
}
