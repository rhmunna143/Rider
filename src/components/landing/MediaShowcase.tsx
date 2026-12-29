'use client';

import { useRef, useState } from 'react';
import { Expand, Pause, Play, X } from 'lucide-react';

export interface GameScreenshot {
  src: string;
  alt: string;
  title: string;
  caption: string;
  tag: string;
}

const SCREENSHOTS: GameScreenshot[] = [
  {
    src: '/media/kushtia-gate.png',
    alt: 'Chase camera approaching the Kushtia overhead highway gate on R745',
    title: 'Kushtia Highway Gate',
    caption:
      'Chase cam approaching the Kushtia gantry with 8-frond palms, golden-hour haze, and overhead power lines.',
    tag: 'Chase Cam',
  },
  {
    src: '/media/helmet-cam.png',
    alt: 'Helmet camera view at 133 km/h showing live digital speedometer, gear G5, and RPM bar',
    title: 'Live Cockpit View',
    caption:
      'Helmet cam with animated handlebars, mirrors, and a live digital KM/H + RPM instrument cluster.',
    tag: 'Helmet Cam',
  },
  {
    src: '/media/highway-cruise.png',
    alt: 'Motorcycle cruising on the left lane of Kushtia to Meherpur highway passing traffic',
    title: 'R745 Open Highway',
    caption:
      'Weathered asphalt, sandy dirt shoulders, rural Bengal greenery, and left-hand traffic.',
    tag: 'Keep Left',
  },
];

export function HeroVideoPreview() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(true);
  const [videoError, setVideoError] = useState(false);

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
      setPlaying(true);
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  return (
    <div className="group relative overflow-hidden rounded-2xl border border-emerald-500/35 bg-[#0c141d] shadow-2xl shadow-black/60">
      <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
        {!videoError ? (
          <video
            ref={videoRef}
            src="/media/gameplay-preview.mp4"
            poster="/media/kushtia-gate.png"
            autoPlay
            loop
            muted
            playsInline
            preload="metadata"
            onError={() => setVideoError(true)}
            aria-label="Live gameplay preview of Ride from Kushtia to Meherpur"
            className="h-full w-full object-cover"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src="/media/kushtia-gate.png"
            alt="Ride gameplay screenshot at Kushtia Gate"
            className="h-full w-full object-cover"
          />
        )}

        {/* Subtle dark vignette for HUD pill legibility */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#090d12]/85 to-transparent"
        />

        <div className="absolute left-3 top-3 flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/90 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-950 shadow">
            <span className="h-2 w-2 animate-pulse rounded-full bg-slate-950" />
            Live Gameplay
          </span>
          <span className="rounded-full bg-slate-950/75 px-2.5 py-1 font-[family-name:var(--font-jetbrains-mono)] text-[11px] font-semibold text-slate-100 backdrop-blur-sm">
            R745 · 10 KM
          </span>
        </div>

        {!videoError && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? 'Pause gameplay preview' : 'Play gameplay preview'}
            className="absolute bottom-3 right-3 inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-600/80 bg-slate-950/80 text-white backdrop-blur-md transition hover:border-emerald-400 hover:bg-slate-900"
          >
            {playing ? (
              <Pause className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 pl-0.5" aria-hidden="true" />
            )}
          </button>
        )}

        <div className="pointer-events-none absolute bottom-3 left-3 pr-14">
          <p className="font-[family-name:var(--font-space-grotesk)] text-base font-bold text-white drop-shadow">
            Kushtia → Meherpur Highway
          </p>
          <p className="text-xs text-slate-200/90 drop-shadow">
            Captured in-engine in WebGL · Chase &amp; Helmet cams
          </p>
        </div>
      </div>
    </div>
  );
}

export function ScreenshotGallery() {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [selected, setSelected] = useState<GameScreenshot | null>(null);

  const openShot = (shot: GameScreenshot) => {
    setSelected(shot);
    dialogRef.current?.showModal();
  };

  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-400">
            In-Game Screenshots
          </p>
          <h2 className="mt-1 font-[family-name:var(--font-space-grotesk)] text-3xl font-bold text-white">
            Real highway visuals straight from the browser
          </h2>
        </div>
        <p className="text-xs text-slate-400">
          Click any screenshot to inspect full size
        </p>
      </div>

      <div className="mt-7 grid gap-5 md:grid-cols-3">
        {SCREENSHOTS.map((shot) => (
          <button
            key={shot.src}
            type="button"
            onClick={() => openShot(shot)}
            className="group flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60 text-left transition hover:-translate-y-0.5 hover:border-emerald-500/50"
          >
            <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={shot.src}
                alt={shot.alt}
                loading="lazy"
                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
              />
              <span className="absolute left-2.5 top-2.5 rounded-full bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300 backdrop-blur-sm">
                {shot.tag}
              </span>
              <span className="absolute bottom-2.5 right-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950/75 text-slate-200 opacity-0 backdrop-blur-sm transition group-hover:opacity-100">
                <Expand className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <div className="p-4">
              <h3 className="font-[family-name:var(--font-space-grotesk)] text-base font-bold text-white">
                {shot.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                {shot.caption}
              </p>
            </div>
          </button>
        ))}
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby="screenshot-lightbox-title"
        className="max-w-5xl"
      >
        {selected && (
          <div className="p-4 sm:p-5">
            <div className="mb-3 flex items-start justify-between gap-4">
              <div>
                <h2
                  id="screenshot-lightbox-title"
                  className="font-[family-name:var(--font-space-grotesk)] text-lg font-bold text-white"
                >
                  {selected.title}
                </h2>
                <p className="text-xs text-slate-400">{selected.caption}</p>
              </div>
              <button
                type="button"
                aria-label="Close screenshot preview"
                onClick={() => dialogRef.current?.close()}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selected.src}
              alt={selected.alt}
              className="w-full rounded-xl border border-slate-800"
            />
          </div>
        )}
      </dialog>
    </section>
  );
}
