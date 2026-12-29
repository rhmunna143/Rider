'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  Bike,
  Camera,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Gauge,
  Home,
  LogIn,
  Megaphone,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  Smartphone,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { RideEngine } from '@/game/engine';
import { PlayerBadge } from '@/components/game/PlayerBadge';
import { detectTiltSupport, requestTiltPermission } from '@/game/input';
import { KUSHTIA_MEHERPUR_MANIFEST } from '@/game/tracks';
import {
  BIKE_PAINTS,
  UNDERGLOW_COLORS,
  type BikeCustomization,
  type BikePaintId,
  type BodyKitId,
  type CameraMode,
  type ControlMode,
  type GameSnapshot,
  type GraphicsPreset,
  type LocalRun,
  type RiderCharacter,
  type RunLogEntry,
  type UnderglowColorId,
} from '@/game/types';
import { FeedbackDialog } from '@/components/feedback/FeedbackDialog';
import { trackEvent } from '@/lib/analytics-client';
import {
  generateUuid,
  getBestGuestRun,
  getSavedBikeCustomization,
  getSavedCamera,
  getSavedCharacter,
  getSavedControlMode,
  getSavedGraphics,
  getSavedMuted,
  getSavedTiltCalibration,
  saveBikeCustomization,
  saveCamera,
  saveCharacter,
  saveControlMode,
  saveGraphics,
  saveGuestRun,
  saveMuted,
  saveTiltCalibration,
} from '@/lib/guest-storage';
import { strings } from '@/lib/strings';
import { cn, formatDuration, formatNumber } from '@/lib/utils';

const INITIAL_SNAPSHOT: GameSnapshot = {
  phase: 'idle',
  score: 0,
  speedKmh: 0,
  rpmRatio: 0,
  distanceMeter: 0,
  totalDistanceMeter: KUSHTIA_MEHERPUR_MANIFEST.distanceKm * 1000,
  remainingMeter: KUSHTIA_MEHERPUR_MANIFEST.distanceKm * 1000,
  elapsedMs: 0,
  nearMisses: 0,
  crashCount: 0,
  safeKm: 0,
  combo: 0,
  comboRemainingMs: 0,
  invulnerable: false,
  cameraMode: 'chase',
  controlMode: 'keyboard',
  tiltAngleDeg: 0,
  tiltSensorActive: false,
  tiltSource: 'none',
  maxSpeedKmh: 0,
  nextLandmarkLabel: null,
  nextLandmarkDistance: null,
  recentBanner: null,
  fpsBucket: '60+',
  fps: 60,
  muted: false,
};

function RiderAvatar({ gender }: { gender: RiderCharacter }) {
  const isFemale = gender === 'FEMALE';
  return (
    <svg
      viewBox="0 0 80 80"
      className="h-14 w-14"
      aria-hidden="true"
    >
      <circle
        cx="40"
        cy="40"
        r="36"
        fill={isFemale ? '#0f766e' : '#1e293b'}
        fillOpacity="0.45"
        stroke={isFemale ? '#2dd4bf' : '#10b981'}
        strokeWidth="2"
      />
      {/* Ponytail accent */}
      {isFemale && (
        <path
          d="M54 34 C64 38, 66 50, 58 58 C54 52, 54 44, 51 38 Z"
          fill="#1c1917"
        />
      )}
      {/* Shoulders / jacket */}
      <path
        d="M20 66 C22 50, 58 50, 60 66 Z"
        fill={isFemale ? '#0f766e' : '#334155'}
      />
      {/* Reflective stripe */}
      <rect
        x="24"
        y="55"
        width="32"
        height="4"
        rx="2"
        fill={isFemale ? '#fbbf24' : '#f97316'}
      />
      {/* Helmet */}
      <circle cx="40" cy="34" r="15" fill={isFemale ? '#fef3c7' : '#f8fafc'} />
      {/* Visor */}
      <path
        d="M27 31 Q40 26 53 31 L51 39 Q40 36 29 39 Z"
        fill="#0f172a"
      />
    </svg>
  );
}

export function RideGameClient({ authEnabled = false }: { authEnabled?: boolean }) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RideEngine | null>(null);
  const activeClientRunIdRef = useRef<string>('');
  const activeServerRunIdRef = useRef<string | undefined>(undefined);

  const [character, setCharacter] = useState<RiderCharacter>('MALE');
  const [bikeCustom, setBikeCustom] = useState<BikeCustomization>({
    bodyKit: 'street',
    paint: 'crimson',
    underglow: 'emerald',
  });
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [graphicsPreset, setGraphicsPreset] = useState<GraphicsPreset>('balanced');
  const [controlMode, setControlMode] = useState<ControlMode>('keyboard');
  const [muted, setMuted] = useState(false);
  const [snapshot, setSnapshot] = useState<GameSnapshot>(INITIAL_SNAPSHOT);
  const [showSettings, setShowSettings] = useState(false);
  const [tiltSupported, setTiltSupported] = useState(false);
  const [tiltNotice, setTiltNotice] = useState<string | null>(null);
  const [tiltNoSensorData, setTiltNoSensorData] = useState(false);
  const [bestRun, setBestRun] = useState<LocalRun | null>(null);
  const [lastResult, setLastResult] = useState<LocalRun | null>(null);
  const [serverSyncMessage, setServerSyncMessage] = useState<string | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [isSignedInUser, setIsSignedInUser] = useState(false);
  const [showGuestSavePrompt, setShowGuestSavePrompt] = useState(false);
  const guestPromptShownRef = useRef(false);

  const handleAuthState = useCallback(
    (state: { loaded: boolean; signedIn: boolean }) => {
      setAuthLoaded(state.loaded);
      setIsSignedInUser(state.signedIn);
      if (state.signedIn) {
        setShowGuestSavePrompt(false);
      }
    },
    [],
  );

  // Show "Login/signup to save score." ONLY after auth is loaded and confirmed signed-out (guest)
  useEffect(() => {
    if (
      authLoaded &&
      !isSignedInUser &&
      snapshot.phase === 'playing' &&
      !guestPromptShownRef.current &&
      snapshot.distanceMeter >= 1200
    ) {
      guestPromptShownRef.current = true;
      setShowGuestSavePrompt(true);
    }
  }, [authLoaded, isSignedInUser, snapshot.phase, snapshot.distanceMeter]);

  // Load saved preferences once on client mount
  useEffect(() => {
    setCharacter(getSavedCharacter());
    setBikeCustom(getSavedBikeCustomization());
    setCameraMode(getSavedCamera());
    setGraphicsPreset(getSavedGraphics());
    setControlMode(getSavedControlMode());
    setMuted(getSavedMuted());
    setTiltSupported(detectTiltSupport().supported);
    setBestRun(getBestGuestRun(KUSHTIA_MEHERPUR_MANIFEST.id));
  }, []);

  const persistPreferenceRemote = useCallback(
    (payload: { character?: RiderCharacter; cameraPref?: CameraMode }) => {
      if (!authEnabled) return;
      void fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).catch(() => {
        // Guest or offline: localStorage remains source of truth.
      });
    },
    [authEnabled],
  );

  // Initialize Three.js engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initChar = getSavedCharacter();
    const initCustom = getSavedBikeCustomization();
    const initCam = getSavedCamera();
    const initGfx = getSavedGraphics();
    const initCtrl = getSavedControlMode();
    const initMuted = getSavedMuted();
    const initCal = getSavedTiltCalibration();

    const engine = new RideEngine({
      container,
      manifest: KUSHTIA_MEHERPUR_MANIFEST,
      character: initChar,
      customization: initCustom,
      cameraMode: initCam,
      graphicsPreset: initGfx,
      controlMode: initCtrl,
      muted: initMuted,
      tiltCalibrationDeg: initCal,
      callbacks: {
        onSnapshot: (next) => setSnapshot(next),
        onCameraChange: (nextCam) => {
          setCameraMode(nextCam);
          saveCamera(nextCam);
          persistPreferenceRemote({ cameraPref: nextCam });
        },
        onCrash: (atMeter) => {
          trackEvent('CRASH', {
            runId: activeClientRunIdRef.current || undefined,
            trackId: KUSHTIA_MEHERPUR_MANIFEST.id,
            atMeter,
            props: { character: getSavedCharacter() },
          });
        },
        onFinish: (summary) => {
          const clientRunId = activeClientRunIdRef.current || generateUuid();
          const localRun: LocalRun = {
            clientRunId,
            serverRunId: activeServerRunIdRef.current,
            trackId: KUSHTIA_MEHERPUR_MANIFEST.id,
            character: getSavedCharacter(),
            status: 'FINISHED',
            score: summary.score,
            distanceMeter: summary.distanceMeter,
            maxSpeedKmh: summary.maxSpeedKmh,
            nearMisses: summary.nearMisses,
            crashCount: summary.crashCount,
            safeKm: summary.safeKm,
            durationMs: summary.durationMs,
            runLog: summary.runLog,
            cameraUsed: summary.cameraUsed,
            inputUsed: summary.inputUsed,
            source: activeServerRunIdRef.current ? 'live' : 'guest_local',
            completedAt: new Date().toISOString(),
          };
          saveGuestRun(localRun);
          setLastResult(localRun);
          setBestRun(getBestGuestRun(KUSHTIA_MEHERPUR_MANIFEST.id));

          trackEvent('RUN_FINISH', {
            runId: clientRunId,
            trackId: KUSHTIA_MEHERPUR_MANIFEST.id,
            atMeter: summary.distanceMeter,
            props: {
              score: summary.score,
              durationMs: summary.durationMs,
              crashCount: summary.crashCount,
              nearMisses: summary.nearMisses,
              camera: summary.cameraUsed,
              input: summary.inputUsed,
              character: localRun.character,
            },
          });

          // Attempt ranked run submission if server issued a run ID
          void submitRunIfSignedIn(localRun, summary.runLog);
        },
        onGameOver: (summary) => {
          const clientRunId = activeClientRunIdRef.current || generateUuid();
          const localRun: LocalRun = {
            clientRunId,
            serverRunId: activeServerRunIdRef.current,
            trackId: KUSHTIA_MEHERPUR_MANIFEST.id,
            character: getSavedCharacter(),
            status: 'QUIT',
            score: summary.score,
            distanceMeter: summary.distanceMeter,
            maxSpeedKmh: summary.maxSpeedKmh,
            nearMisses: summary.nearMisses,
            crashCount: summary.crashCount,
            safeKm: summary.safeKm,
            durationMs: summary.durationMs,
            runLog: summary.runLog,
            cameraUsed: summary.cameraUsed,
            inputUsed: summary.inputUsed,
            source: activeServerRunIdRef.current ? 'live' : 'guest_local',
            completedAt: new Date().toISOString(),
          };
          saveGuestRun(localRun);
          setLastResult(localRun);
          trackEvent('RUN_QUIT', {
            runId: clientRunId,
            trackId: KUSHTIA_MEHERPUR_MANIFEST.id,
            atMeter: summary.distanceMeter,
            props: {
              reason: 'score_zero_crash',
              durationMs: summary.durationMs,
              crashCount: summary.crashCount,
              nearMisses: summary.nearMisses,
              camera: summary.cameraUsed,
              input: summary.inputUsed,
              character: localRun.character,
            },
          });
        },
      },
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitRunIfSignedIn = async (localRun: LocalRun, runLog: RunLogEntry[]) => {
    setServerSyncMessage(null);
    if (!localRun.serverRunId) {
      setServerSyncMessage(
        isSignedInUser
          ? 'Saved locally on this device.'
          : 'Saved locally on this device. Sign in to submit ranked runs.',
      );
      return;
    }
    try {
      const res = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          runId: localRun.serverRunId,
          clientRunId: localRun.clientRunId,
          trackId: localRun.trackId,
          character: localRun.character,
          status: 'FINISHED',
          distanceMeter: localRun.distanceMeter,
          maxSpeedKmh: localRun.maxSpeedKmh,
          durationMs: localRun.durationMs,
          runLog,
          cameraUsed: localRun.cameraUsed,
          inputUsed: localRun.inputUsed,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setServerSyncMessage(
          data.verified
            ? 'Run verified and posted to the leaderboard!'
            : 'Saved to personal history (unranked).',
        );
      } else {
        setServerSyncMessage('Saved locally. Could not verify ranked run.');
      }
    } catch {
      setServerSyncMessage('Saved locally on this device.');
    }
  };

  const handleStartRide = async () => {
    setTiltNotice(null);
    setServerSyncMessage(null);
    setLastResult(null);
    setShowGuestSavePrompt(false);
    guestPromptShownRef.current = false;

    // If user chose tilt on iOS Safari, request motion permission inside click gesture
    let chosenMode = controlMode;
    if (chosenMode === 'tilt') {
      const perm = await requestTiltPermission();
      if (perm !== 'granted') {
        chosenMode = 'touch';
        setControlMode('touch');
        saveControlMode('touch');
        engineRef.current?.setControlMode('touch');
        setTiltNotice('Motion permission denied or unsupported — switched to touch controls.');
      }
    }

    const clientRunId = generateUuid();
    activeClientRunIdRef.current = clientRunId;
    activeServerRunIdRef.current = undefined;

    engineRef.current?.setCharacter(character);
    engineRef.current?.setCustomization(bikeCustom);
    engineRef.current?.setCameraMode(cameraMode);
    engineRef.current?.setGraphicsPreset(graphicsPreset);
    engineRef.current?.setControlMode(chosenMode);
    engineRef.current?.setMuted(muted);
    engineRef.current?.start();

    trackEvent('RUN_START', {
      runId: clientRunId,
      trackId: KUSHTIA_MEHERPUR_MANIFEST.id,
      props: {
        character,
        camera: cameraMode,
        input: chosenMode,
        graphics: graphicsPreset,
      },
    });

    // Try issuing a server-side run ID when auth + DB are configured
    if (!authEnabled) return;
    try {
      const res = await fetch('/api/runs/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientRunId,
          trackId: KUSHTIA_MEHERPUR_MANIFEST.id,
          character,
          cameraUsed: cameraMode,
          inputUsed: chosenMode,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        activeServerRunIdRef.current = data.runId;
      }
    } catch {
      // Guest play proceeds uninterrupted
    }
  };

  const handleQuitToMenu = () => {
    if (snapshot.phase === 'playing' || snapshot.phase === 'paused') {
      trackEvent('RUN_QUIT', {
        runId: activeClientRunIdRef.current || undefined,
        trackId: KUSHTIA_MEHERPUR_MANIFEST.id,
        atMeter: snapshot.distanceMeter,
      });
    }
    engineRef.current?.pause();
    window.location.href = '/';
  };

  const handleCharacterChange = (next: RiderCharacter) => {
    setCharacter(next);
    saveCharacter(next);
    engineRef.current?.setCharacter(next);
    persistPreferenceRemote({ character: next });
  };

  const handleBikeCustomChange = (partial: Partial<BikeCustomization>) => {
    setBikeCustom((prev) => {
      const next = { ...prev, ...partial };
      saveBikeCustomization(next);
      engineRef.current?.setCustomization(next);
      return next;
    });
  };

  const handleCameraToggle = () => {
    engineRef.current?.toggleCamera();
  };

  const handleGraphicsChange = (preset: GraphicsPreset) => {
    setGraphicsPreset(preset);
    saveGraphics(preset);
    engineRef.current?.setGraphicsPreset(preset);
  };

  const handleControlModeChange = async (next: ControlMode) => {
    setTiltNotice(null);
    setTiltNoSensorData(false);
    if (next === 'tilt') {
      const support = detectTiltSupport();
      if (!support.secureContext) {
        setTiltNotice('Tilt steering requires HTTPS. Open the site over HTTPS or use Touch controls.');
        return;
      }
      const perm = await requestTiltPermission();
      if (perm !== 'granted') {
        setTiltNotice('Tilt is unavailable or denied on this device. Touch pads remain ready.');
        return;
      }
      // Clear any stale saved calibration offset when freshly enabling tilt
      saveTiltCalibration(0);
    }
    setControlMode(next);
    saveControlMode(next);
    engineRef.current?.setControlMode(next);
  };

  // Detect devices/browsers where tilt API exists but emits no sensor events (e.g. blocked by Chrome settings)
  useEffect(() => {
    if (controlMode !== 'tilt' || snapshot.phase !== 'playing') {
      setTiltNoSensorData(false);
      return;
    }
    if (snapshot.tiltSensorActive) {
      setTiltNoSensorData(false);
      return;
    }
    const timer = setTimeout(() => {
      if (!snapshot.tiltSensorActive) {
        setTiltNoSensorData(true);
      }
    }, 1800);
    return () => clearTimeout(timer);
  }, [controlMode, snapshot.phase, snapshot.tiltSensorActive]);

  const handleMuteToggle = () => {
    const next = !muted;
    setMuted(next);
    saveMuted(next);
    engineRef.current?.setMuted(next);
  };

  const handleCalibrateTilt = () => {
    const offset = engineRef.current?.calibrateTilt() ?? 0;
    saveTiltCalibration(offset);
  };

  const progressPct = Math.min(
    100,
    Math.max(0, (snapshot.distanceMeter / snapshot.totalDistanceMeter) * 100),
  );

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#090d12] select-none">
      {/* Dedicated Three.js mount node (never re-rendered per frame) */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Subtle peripheral radial speed motion-blur vignette at high speed */}
      {snapshot.phase === 'playing' &&
        graphicsPreset !== 'low' &&
        snapshot.speedKmh > 82 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-150"
            style={{
              opacity: Math.min(0.55, ((snapshot.speedKmh - 82) / 66) * 0.55),
              background:
                'radial-gradient(ellipse 68% 68% at 50% 50%, transparent 56%, rgba(9,13,18,0.68) 100%)',
              boxShadow: 'inset 0 0 80px rgba(255,244,214,0.14)',
            }}
          />
        )}

      {/* WebGL Error Fallback */}
      {snapshot.phase === 'error' && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#090d12]/95 p-6">
          <div className="max-w-md rounded-2xl border border-rose-500/40 bg-slate-900 p-6 text-center">
            <AlertTriangle className="mx-auto h-10 w-10 text-rose-400" />
            <h1 className="mt-4 font-[family-name:var(--font-space-grotesk)] text-2xl font-bold text-white">
              {strings.game.webglMissingTitle}
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              {snapshot.errorMessage || strings.game.webglMissingBody}
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Home
            </Link>
          </div>
        </div>
      )}

      {/* Active HUD (~12.5 Hz) */}
      {(snapshot.phase === 'playing' || snapshot.phase === 'paused') && (
        <>
          <div className="safe-pad-top safe-pad-x pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-col gap-2">
            {/* Top progress & controls bar */}
            <div className="flex items-start justify-between gap-2">
              <div className="pointer-events-auto flex flex-col gap-1.5">
                {/* Clickable player DP + username badge (links to /profile) */}
                <PlayerBadge compact onAuthState={handleAuthState} />

                <div className="flex flex-col gap-1.5 rounded-2xl border border-slate-700/70 bg-slate-950/75 px-3.5 py-2 backdrop-blur-md">
                  <div className="flex items-baseline gap-3">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Score
                      </span>
                      <span className="font-[family-name:var(--font-jetbrains-mono)] text-xl font-bold text-emerald-400 sm:text-2xl">
                        {formatNumber(snapshot.score)}
                      </span>
                    </div>
                    <div className="border-l border-slate-800 pl-3">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Speed
                      </span>
                      <span className="font-[family-name:var(--font-jetbrains-mono)] text-xl font-bold text-white sm:text-2xl">
                        {snapshot.speedKmh}
                        <span className="ml-0.5 text-xs font-normal text-slate-400">
                          km/h
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* RPM strip */}
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={cn(
                        'h-full transition-all duration-75',
                        snapshot.rpmRatio > 0.8
                          ? 'bg-rose-500'
                          : snapshot.rpmRatio > 0.55
                            ? 'bg-amber-400'
                            : 'bg-emerald-400',
                      )}
                      style={{ width: `${Math.round(snapshot.rpmRatio * 100)}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Center distance bar */}
              <div className="hidden max-w-md flex-1 flex-col items-center rounded-2xl border border-slate-700/70 bg-slate-950/75 px-4 py-2 backdrop-blur-md sm:flex">
                <div className="flex w-full items-center justify-between text-[11px] font-medium text-slate-300">
                  <span>{(snapshot.distanceMeter / 1000).toFixed(2)} km done</span>
                  <span className="font-[family-name:var(--font-jetbrains-mono)] text-emerald-400">
                    {(snapshot.remainingMeter / 1000).toFixed(2)} km to Meherpur
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all duration-100"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="mt-1 flex w-full items-center justify-between text-[10px] text-slate-400">
                  <span>Near Misses: {snapshot.nearMisses}</span>
                  <span>Crashes: {snapshot.crashCount}</span>
                  <span>Safe KM: {snapshot.safeKm}</span>
                  <span>{formatDuration(snapshot.elapsedMs)}</span>
                </div>
              </div>

              {/* Right quick action buttons */}
              <div className="pointer-events-auto flex items-center gap-1.5">
                {controlMode === 'tilt' && (
                  <button
                    type="button"
                    onClick={handleCalibrateTilt}
                    aria-label="Recalibrate tilt"
                    title="Recalibrate tilt"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-950/75 text-amber-300 backdrop-blur-md hover:bg-slate-800"
                  >
                    <Crosshair className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCameraToggle}
                  aria-label={`Switch camera (current: ${snapshot.cameraMode})`}
                  title={`Camera: ${snapshot.cameraMode} (C)`}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-950/75 px-3 text-xs font-semibold text-slate-100 backdrop-blur-md hover:bg-slate-800"
                >
                  <Camera className="h-4 w-4 text-emerald-400" />
                  <span className="hidden sm:inline capitalize">{snapshot.cameraMode}</span>
                </button>
                <button
                  type="button"
                  onClick={handleMuteToggle}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-950/75 text-slate-100 backdrop-blur-md hover:bg-slate-800"
                >
                  {muted ? (
                    <VolumeX className="h-4 w-4 text-rose-400" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-emerald-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.pause()}
                  aria-label="Pause game"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-950/75 text-slate-100 backdrop-blur-md hover:bg-slate-800"
                >
                  <Pause className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Mobile compact distance bar */}
            <div className="flex flex-col rounded-xl border border-slate-700/70 bg-slate-950/70 px-3 py-1.5 backdrop-blur-md sm:hidden">
              <div className="flex justify-between text-[10px] font-medium text-slate-300">
                <span>{(snapshot.distanceMeter / 1000).toFixed(2)} km</span>
                <span className="text-emerald-400">
                  {(snapshot.remainingMeter / 1000).toFixed(2)} km left
                </span>
                <span>Crashes: {snapshot.crashCount}</span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-400"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Combo / Guest Save Prompt / Checkpoint / Event Banner */}
            <div className="flex flex-col items-center gap-1.5 pt-1">
              {showGuestSavePrompt && authLoaded && !isSignedInUser && (
                <div className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-amber-400/60 bg-slate-950/90 px-4 py-1.5 text-xs font-semibold text-amber-200 shadow-lg backdrop-blur-md">
                  <LogIn className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Login/signup to save score.</span>
                  <Link
                    href="/sign-in"
                    className="rounded-full bg-emerald-500 px-2.5 py-0.5 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
                  >
                    Sign In
                  </Link>
                  <button
                    type="button"
                    aria-label="Dismiss login reminder"
                    onClick={() => setShowGuestSavePrompt(false)}
                    className="text-slate-400 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {snapshot.combo > 0 && (
                <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/60 bg-amber-500/20 px-3.5 py-1 text-xs font-bold text-amber-200 backdrop-blur-md">
                  <span>{snapshot.combo}× COMBO</span>
                  <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-900/70">
                    <div
                      className="h-full bg-amber-400"
                      style={{
                        width: `${Math.min(100, (snapshot.comboRemainingMs / 3000) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {snapshot.wrongWayWarning && (
                <div className="rounded-full border border-rose-500/60 bg-rose-950/85 px-4 py-1 text-xs font-bold text-rose-200">
                  Keep Left! Oncoming traffic lane
                </div>
              )}

              {snapshot.checkpointLabel && (
                <div className="rounded-full border border-teal-400/50 bg-slate-950/80 px-4 py-1 text-xs font-semibold text-teal-200 backdrop-blur-md">
                  {snapshot.checkpointLabel}
                </div>
              )}

              {snapshot.recentBanner && (
                <div
                  className={cn(
                    'rounded-xl border px-4 py-1.5 text-sm font-bold shadow-lg backdrop-blur-md',
                    snapshot.recentBanner.tone === 'good' &&
                      'border-emerald-400/50 bg-emerald-950/80 text-emerald-200',
                    snapshot.recentBanner.tone === 'bad' &&
                      'border-rose-500/60 bg-rose-950/85 text-rose-200',
                    snapshot.recentBanner.tone === 'info' &&
                      'border-slate-600/70 bg-slate-950/80 text-slate-100',
                  )}
                >
                  {snapshot.recentBanner.text}
                </div>
              )}
            </div>
          </div>

          {/* Touch Controls & OSM Attribution Footer */}
          <div className="safe-pad-bottom safe-pad-x pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col gap-2">
            {(controlMode === 'touch' || controlMode === 'tilt') &&
              snapshot.phase === 'playing' && (
                <div className="flex items-end justify-between gap-3">
                  {/* Left Steering Pads (shown in touch mode) */}
                  <div className="pointer-events-auto flex items-center gap-2">
                    {controlMode === 'touch' ? (
                      <>
                        <button
                          type="button"
                          aria-label="Steer left"
                          onPointerDown={() =>
                            engineRef.current?.setTouchInput({ steer: -1 })
                          }
                          onPointerUp={() =>
                            engineRef.current?.setTouchInput({ steer: 0 })
                          }
                          onPointerLeave={() =>
                            engineRef.current?.setTouchInput({ steer: 0 })
                          }
                          onPointerCancel={() =>
                            engineRef.current?.setTouchInput({ steer: 0 })
                          }
                          className="flex h-16 w-16 touch-none items-center justify-center rounded-2xl border border-slate-500/60 bg-slate-950/70 text-white backdrop-blur-md active:bg-emerald-500 active:text-slate-950"
                        >
                          <ChevronLeft className="h-8 w-8" />
                        </button>
                        <button
                          type="button"
                          aria-label="Steer right"
                          onPointerDown={() =>
                            engineRef.current?.setTouchInput({ steer: 1 })
                          }
                          onPointerUp={() =>
                            engineRef.current?.setTouchInput({ steer: 0 })
                          }
                          onPointerLeave={() =>
                            engineRef.current?.setTouchInput({ steer: 0 })
                          }
                          onPointerCancel={() =>
                            engineRef.current?.setTouchInput({ steer: 0 })
                          }
                          className="flex h-16 w-16 touch-none items-center justify-center rounded-2xl border border-slate-500/60 bg-slate-950/70 text-white backdrop-blur-md active:bg-emerald-500 active:text-slate-950"
                        >
                          <ChevronRight className="h-8 w-8" />
                        </button>
                      </>
                    ) : (
                      <div className="flex flex-col gap-1.5 rounded-xl border border-amber-400/45 bg-slate-950/80 px-3 py-2 text-xs text-amber-200 backdrop-blur-md">
                        <div className="flex items-center gap-2">
                          {/* Live tilt balance bar (no numeric degree readout) */}
                          <div className="relative h-2 w-28 overflow-hidden rounded-full bg-slate-800">
                            <div className="absolute left-1/2 top-0 h-full w-px bg-slate-500" />
                            <div
                              className="absolute top-0 h-full w-2.5 -translate-x-1/2 rounded-full bg-emerald-400 transition-transform duration-75"
                              style={{
                                left: `${Math.max(8, Math.min(92, 50 + (snapshot.tiltAngleDeg / 22) * 42))}%`,
                              }}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={handleCalibrateTilt}
                            aria-label="Zero tilt calibration"
                            className="rounded border border-amber-400/40 px-1.5 py-0.5 text-[10px] font-semibold text-amber-100 active:bg-amber-400 active:text-slate-950"
                          >
                            Zero
                          </button>
                        </div>

                        {tiltNoSensorData && (
                          <button
                            type="button"
                            onClick={() => void handleControlModeChange('touch')}
                            className="rounded-md bg-emerald-500/20 px-2 py-1 text-left text-[10px] font-semibold text-emerald-300"
                          >
                            No sensor data — tap for Touch
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Right Horn / Brake / Throttle Pads */}
                  <div className="pointer-events-auto flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Horn"
                      onPointerDown={() =>
                        engineRef.current?.setTouchInput({ horn: true })
                      }
                      onPointerUp={() =>
                        engineRef.current?.setTouchInput({ horn: false })
                      }
                      onPointerLeave={() =>
                        engineRef.current?.setTouchInput({ horn: false })
                      }
                      className="flex h-12 w-12 touch-none items-center justify-center rounded-xl border border-amber-400/50 bg-slate-950/70 text-amber-300 backdrop-blur-md active:bg-amber-400 active:text-slate-950"
                    >
                      <Megaphone className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Brake"
                      onPointerDown={() =>
                        engineRef.current?.setTouchInput({ brake: 1, throttle: 0 })
                      }
                      onPointerUp={() =>
                        engineRef.current?.setTouchInput({ brake: 0 })
                      }
                      onPointerLeave={() =>
                        engineRef.current?.setTouchInput({ brake: 0 })
                      }
                      className="flex h-16 w-16 touch-none items-center justify-center rounded-2xl border border-rose-500/60 bg-rose-950/65 text-xs font-bold text-rose-100 backdrop-blur-md active:bg-rose-500 active:text-white"
                    >
                      BRAKE
                    </button>
                    {controlMode === 'touch' && (
                      <button
                        type="button"
                        aria-label="Throttle"
                        onPointerDown={() =>
                          engineRef.current?.setTouchInput({ throttle: 1, brake: 0 })
                        }
                        onPointerUp={() =>
                          engineRef.current?.setTouchInput({ throttle: 0 })
                        }
                        onPointerLeave={() =>
                          engineRef.current?.setTouchInput({ throttle: 0 })
                        }
                        className="flex h-16 w-20 touch-none items-center justify-center rounded-2xl border border-emerald-400/70 bg-emerald-600/80 text-xs font-bold text-slate-950 backdrop-blur-md active:bg-emerald-400"
                      >
                        GAS
                      </button>
                    )}
                  </div>
                </div>
              )}

            <div className="flex items-center justify-between text-[10px] text-slate-300/80 drop-shadow">
              <span>{strings.attribution.osm} · SRTM</span>
              <span className="hidden sm:inline">
                W/↑ Gas · S/↓ Brake · A/D Steer · C Cam · H Horn · P Pause
              </span>
              <span className="font-[family-name:var(--font-jetbrains-mono)]">
                {snapshot.fps} FPS
              </span>
            </div>
          </div>
        </>
      )}

      {/* Pre-Ride Character Select & Controls Overlay */}
      {snapshot.phase === 'idle' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-gradient-to-t from-[#090d12]/95 via-[#090d12]/70 to-[#090d12]/60 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-xl rounded-3xl border border-slate-700/80 bg-[#0d141e]/95 p-6 shadow-2xl sm:p-8">
            <div className="flex items-center justify-between gap-4">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </Link>
              <div className="flex items-center gap-2">
                <PlayerBadge compact onAuthState={handleAuthState} />
                <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                  10 km · Keep Left
                </span>
              </div>
            </div>

            <h1 className="mt-4 font-[family-name:var(--font-space-grotesk)] text-3xl font-bold text-white">
              Kushtia → Meherpur
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              {strings.game.riderHint}
            </p>

            {/* Male / Female Rider Picker */}
            <div className="mt-5 grid grid-cols-2 gap-3">
              {(['MALE', 'FEMALE'] as RiderCharacter[]).map((g) => {
                const selected = character === g;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => handleCharacterChange(g)}
                    aria-pressed={selected}
                    className={cn(
                      'flex flex-col items-center gap-2 rounded-2xl border p-4 transition',
                      selected
                        ? 'border-emerald-400 bg-emerald-500/15 shadow-lg shadow-emerald-950/40'
                        : 'border-slate-700/80 bg-slate-900/60 hover:border-slate-500',
                    )}
                  >
                    <RiderAvatar gender={g} />
                    <span className="text-sm font-bold text-white">
                      {g === 'MALE' ? strings.game.male : strings.game.female}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Bike Garage: Custom Body Kit, Paint & Neon Underglow */}
            <div className="mt-4 space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/65 p-3">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Body Kit
                </p>
                <div className="flex gap-1.5">
                  {(
                    [
                      { id: 'street', label: 'Street' },
                      { id: 'gp', label: 'GP Aero' },
                      { id: 'cafe', label: 'Café' },
                    ] as Array<{ id: BodyKitId; label: string }>
                  ).map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => handleBikeCustomChange({ bodyKit: k.id })}
                      className={cn(
                        'whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-semibold transition',
                        bikeCustom.bodyKit === k.id
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700',
                      )}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Paint
                </p>
                <div className="flex items-center gap-2">
                  {(Object.keys(BIKE_PAINTS) as BikePaintId[]).map((pid) => {
                    const p = BIKE_PAINTS[pid];
                    const active = bikeCustom.paint === pid;
                    return (
                      <button
                        key={pid}
                        type="button"
                        title={p.label}
                        aria-label={`Paint ${p.label}`}
                        onClick={() => handleBikeCustomChange({ paint: pid })}
                        className={cn(
                          'h-6 w-6 rounded-full border-2 transition',
                          active ? 'scale-110 border-white' : 'border-slate-700',
                        )}
                        style={{ backgroundColor: p.css }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Neon Underglow
                </p>
                <div className="flex items-center gap-1.5">
                  {(Object.keys(UNDERGLOW_COLORS) as UnderglowColorId[]).map(
                    (uid) => {
                      const u = UNDERGLOW_COLORS[uid];
                      const active = bikeCustom.underglow === uid;
                      return (
                        <button
                          key={uid}
                          type="button"
                          title={u.label}
                          aria-label={`Underglow ${u.label}`}
                          onClick={() =>
                            handleBikeCustomChange({ underglow: uid })
                          }
                          className={cn(
                            'h-5 w-5 rounded-full border-2 transition',
                            active
                              ? 'scale-110 border-white shadow-[0_0_8px_currentColor]'
                              : 'border-slate-700',
                          )}
                          style={{
                            backgroundColor: u.css,
                            color: uid === 'off' ? 'transparent' : u.css,
                          }}
                        />
                      );
                    },
                  )}
                </div>
              </div>
            </div>

            {/* Quick Preferences */}
            <div className="mt-5 grid gap-3">
              <div className="rounded-xl border border-slate-800 bg-slate-900/65 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Smartphone className="h-3.5 w-3.5" />
                  Controls
                </p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(['keyboard', 'touch', 'tilt'] as ControlMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => void handleControlModeChange(m)}
                      disabled={m === 'tilt' && !tiltSupported}
                      className={cn(
                        'whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold capitalize transition',
                        controlMode === m
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40',
                      )}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/65 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Settings2 className="h-3.5 w-3.5" />
                  Graphics
                </p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(['low', 'balanced', 'high'] as GraphicsPreset[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => handleGraphicsChange(p)}
                      className={cn(
                        'whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold capitalize transition',
                        graphicsPreset === p
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700',
                      )}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {tiltNotice && (
              <p className="mt-3 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                {tiltNotice}
              </p>
            )}

            {bestRun && (
              <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-2.5 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Trophy className="h-3.5 w-3.5 text-amber-400" />
                  Device Best
                </span>
                <span className="font-[family-name:var(--font-jetbrains-mono)] font-bold text-emerald-400">
                  {formatNumber(bestRun.score)} pts · {formatDuration(bestRun.durationMs)}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleStartRide()}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-6 py-4 text-base font-bold text-slate-950 shadow-xl shadow-emerald-500/25 transition hover:bg-emerald-400"
            >
              <Bike className="h-5 w-5" />
              {strings.game.startRide}
            </button>

            <p className="mt-4 text-center text-[11px] text-slate-500">
              {strings.attribution.osm} · {strings.attribution.srtm}
            </p>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {snapshot.phase === 'paused' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-slate-700 bg-[#0f1723] p-6 text-center shadow-2xl">
            <h2 className="font-[family-name:var(--font-space-grotesk)] text-2xl font-bold text-white">
              {strings.game.pause}
            </h2>
            <p className="mt-1 font-[family-name:var(--font-jetbrains-mono)] text-xs text-slate-400">
              {formatNumber(snapshot.score)} pts · {(snapshot.remainingMeter / 1000).toFixed(2)} km remaining
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.resume()}
                className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400"
              >
                <Play className="h-4 w-4" />
                {strings.game.resume}
              </button>

              <button
                type="button"
                onClick={() => setShowSettings((v) => !v)}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm text-slate-200 hover:bg-slate-800"
              >
                <Gauge className="h-4 w-4" />
                Graphics: <span className="capitalize">{graphicsPreset}</span>
              </button>

              {showSettings && (
                <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800 bg-slate-950 p-2">
                  {(['low', 'balanced', 'high'] as GraphicsPreset[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => handleGraphicsChange(p)}
                      className={cn(
                        'rounded-lg py-1.5 text-xs font-semibold capitalize',
                        graphicsPreset === p
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-300',
                      )}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleStartRide()}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 px-4 py-2.5 text-sm text-slate-200 hover:bg-slate-800"
              >
                <RotateCcw className="h-4 w-4" />
                {strings.game.restart}
              </button>

              <div className="pt-1">
                <FeedbackDialog
                  triggerLabel="Report Issue From This Run"
                  triggerClassName="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
                  diagnostics={{
                    trackId: KUSHTIA_MEHERPUR_MANIFEST.id,
                    cameraMode: snapshot.cameraMode,
                    inputMode: snapshot.controlMode,
                    fpsBucket: snapshot.fpsBucket,
                  }}
                />
              </div>

              <button
                type="button"
                onClick={handleQuitToMenu}
                className="flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs text-slate-400 hover:text-white"
              >
                <Home className="h-3.5 w-3.5" />
                {strings.game.quit}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Overlay (score reached 0 after crash penalty) */}
      {snapshot.phase === 'gameover' && (
        <div className="fixed inset-0 z-40 flex items-end justify-center overflow-y-auto bg-slate-950/35 p-4 backdrop-blur-[1px] sm:items-center">
          <div className="w-full max-w-md rounded-3xl border border-rose-500/50 bg-[#140d12]/95 p-6 text-center shadow-2xl sm:p-7">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-400">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <h2 className="mt-4 font-[family-name:var(--font-space-grotesk)] text-3xl font-bold text-white">
              Game Over
            </h2>
            <p className="mt-1 text-sm text-rose-200/90">
              Crash penalty reduced your score to 0
            </p>

            <dl className="mt-5 grid grid-cols-2 gap-3 text-left">
              <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
                <dt className="text-[11px] text-slate-400">Distance</dt>
                <dd className="font-[family-name:var(--font-jetbrains-mono)] text-lg font-bold text-white">
                  {((lastResult?.distanceMeter ?? snapshot.distanceMeter) / 1000).toFixed(2)} km
                </dd>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
                <dt className="text-[11px] text-slate-400">Time</dt>
                <dd className="font-[family-name:var(--font-jetbrains-mono)] text-lg font-bold text-white">
                  {formatDuration(lastResult?.durationMs ?? snapshot.elapsedMs)}
                </dd>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
                <dt className="text-[11px] text-slate-400">Near Misses</dt>
                <dd className="font-[family-name:var(--font-jetbrains-mono)] text-lg font-bold text-amber-300">
                  {lastResult?.nearMisses ?? snapshot.nearMisses}
                </dd>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
                <dt className="text-[11px] text-slate-400">Crashes</dt>
                <dd className="font-[family-name:var(--font-jetbrains-mono)] text-lg font-bold text-rose-400">
                  {lastResult?.crashCount ?? snapshot.crashCount}
                </dd>
              </div>
            </dl>

            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void handleStartRide()}
                className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400"
              >
                <RotateCcw className="h-4 w-4" />
                Try Again
              </button>
              <Link
                href="/leaderboard"
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800"
              >
                <Trophy className="h-4 w-4 text-amber-400" />
                Boards
              </Link>
            </div>

            <div className="mt-3 flex items-center justify-center">
              <Link href="/" className="text-xs text-slate-400 hover:text-white">
                Home
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Results Overlay */}
      {snapshot.phase === 'finished' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-emerald-500/40 bg-[#0d1520] p-6 text-center shadow-2xl sm:p-8">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400">
              <Trophy className="h-7 w-7" />
            </div>
            <h2 className="mt-4 font-[family-name:var(--font-space-grotesk)] text-3xl font-bold text-white">
              {strings.game.victoryTitle}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              {strings.game.victorySubtitle}
            </p>

            <p className="mt-5 font-[family-name:var(--font-jetbrains-mono)] text-5xl font-bold text-emerald-400">
              {formatNumber(lastResult?.score ?? snapshot.score)}
            </p>
            <p className="text-xs uppercase tracking-widest text-slate-400">
              Final Score
            </p>

            <dl className="mt-6 grid grid-cols-2 gap-3 text-left">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <dt className="text-[11px] text-slate-400">Time</dt>
                <dd className="font-[family-name:var(--font-jetbrains-mono)] text-lg font-bold text-white">
                  {formatDuration(lastResult?.durationMs ?? snapshot.elapsedMs)}
                </dd>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <dt className="text-[11px] text-slate-400">Safe KM</dt>
                <dd className="font-[family-name:var(--font-jetbrains-mono)] text-lg font-bold text-emerald-400">
                  {lastResult?.safeKm ?? snapshot.safeKm} / 10
                </dd>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <dt className="text-[11px] text-slate-400">Near Misses</dt>
                <dd className="font-[family-name:var(--font-jetbrains-mono)] text-lg font-bold text-amber-300">
                  {lastResult?.nearMisses ?? snapshot.nearMisses}
                </dd>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <dt className="text-[11px] text-slate-400">Crashes</dt>
                <dd className="font-[family-name:var(--font-jetbrains-mono)] text-lg font-bold text-rose-400">
                  {lastResult?.crashCount ?? snapshot.crashCount}
                </dd>
              </div>
            </dl>

            {serverSyncMessage && (
              <p className="mt-4 rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-2 text-xs text-slate-300">
                {serverSyncMessage}
              </p>
            )}

            {authLoaded && !isSignedInUser && (
              <Link
                href="/sign-in"
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
              >
                <LogIn className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                Login/signup to save score to the cloud
              </Link>
            )}

            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void handleStartRide()}
                className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400"
              >
                <RotateCcw className="h-4 w-4" />
                {strings.game.restart}
              </button>
              <Link
                href="/leaderboard"
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800"
              >
                <Trophy className="h-4 w-4 text-amber-400" />
                Boards
              </Link>
            </div>

            <div className="mt-3 flex items-center justify-center gap-4 text-xs">
              <Link href="/profile" className="text-emerald-400 hover:underline">
                Profile & Sync
              </Link>
              <Link href="/" className="text-slate-400 hover:text-white">
                Home
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
