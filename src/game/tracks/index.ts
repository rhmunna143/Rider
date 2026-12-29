import type { TrackCardSummary, TrackId, TrackManifest } from '../types';
import kushtiaMeherpurRaw from './kushtia-meherpur.json';

export const KUSHTIA_MEHERPUR_MANIFEST = kushtiaMeherpurRaw as TrackManifest;

const TRACK_MANIFESTS: Partial<Record<TrackId, TrackManifest>> = {
  'kushtia-meherpur': KUSHTIA_MEHERPUR_MANIFEST,
};

export const TRACK_CARDS: TrackCardSummary[] = [
  {
    id: 'kushtia-meherpur',
    name: 'Kushtia → Meherpur',
    regionLabel: 'Khulna Division',
    distanceKm: 10,
    realDistanceKm: 58,
    difficulty: 'medium',
    playable: true,
    description:
      'Ride through Mazampur Gate, Mirpur Bazaar, Gangni Highway, and Amjhupi Mango Grove into Meherpur town.',
    highlights: ['Left-hand traffic', 'Real landmark order', 'Bridges & bazaars'],
  },
  {
    id: 'kushtia-iu',
    name: 'Kushtia → Islamic University',
    regionLabel: 'Khulna Division',
    distanceKm: 10,
    realDistanceKm: 24,
    difficulty: 'easy',
    playable: false,
    description:
      'Straight campus corridor from Kushtia Bottola past Shantidanga to the main Islamic University gate.',
    highlights: ['Fast highway run', 'Campus gate finish', 'Light traffic'],
  },
  {
    id: 'kushtia-jhenaidah',
    name: 'Kushtia → Jhenaidah',
    regionLabel: 'Khulna Division',
    distanceKm: 10,
    realDistanceKm: 45,
    difficulty: 'medium',
    playable: false,
    description:
      'Southbound national highway weaving past Sheikhpara, Shailkupa turn, and busy bus stands.',
    highlights: ['Heavy intercity buses', 'Wide sweeping bends', 'Market sprints'],
  },
  {
    id: 'kushtia-pabna',
    name: 'Kushtia → Pabna',
    regionLabel: 'Khulna → Rajshahi',
    distanceKm: 10,
    realDistanceKm: 52,
    difficulty: 'hard',
    playable: false,
    description:
      'Iconic river crossing corridor via Lalon Shah Bridge into Ishwardi and Pabna town.',
    highlights: ['Bridge elevation', 'Crosswind curves', 'Dense truck lanes'],
  },
  {
    id: 'kushtia-rajbari',
    name: 'Kushtia → Rajbari',
    regionLabel: 'Khulna → Dhaka',
    distanceKm: 10,
    realDistanceKm: 67,
    difficulty: 'hard',
    playable: false,
    description:
      'Eastern highway stretch crossing Kumarkhali, Khoksa, and Pangsha towards Rajbari.',
    highlights: ['Historic towns', 'Technical S-curves', 'Bridge chicanes'],
  },
];

export function getTrackManifest(trackId: string): TrackManifest | null {
  return TRACK_MANIFESTS[trackId as TrackId] ?? null;
}

export function getAllPlayableTracks(): TrackManifest[] {
  return Object.values(TRACK_MANIFESTS).filter(
    (t): t is TrackManifest => Boolean(t && t.playable),
  );
}
