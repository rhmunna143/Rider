/**
 * Centralized UI strings for Ride (v1 English, structured for future Bangla i18n).
 */
export const strings = {
  app: {
    name: 'Ride',
    tagline: 'Kushtia to Meherpur — 3D Highway Journey',
    description:
      'Ride a motorcycle through left-hand traffic from Kushtia to Meherpur. Play instantly in your browser on desktop or mobile — no install and no account required.',
  },
  nav: {
    play: 'Play Now',
    leaderboard: 'Leaderboards',
    profile: 'Profile',
    admin: 'Admin',
    privacy: 'Privacy',
    feedback: 'Feedback',
    signIn: 'Sign In',
  },
  attribution: {
    osm: '© OpenStreetMap contributors',
    srtm: 'Elevation data: SRTM (NASA/USGS), smoothed',
    geoNotice: 'Roads built from OpenStreetMap centreline data. No Street View or proprietary 3D tiles used.',
  },
  scoring: {
    title: 'Scoring Rules',
    metre: '+1 per metre travelled',
    safeKm: '+500 per crash-free kilometre',
    nearMiss: '+50 × combo per near miss (max 5×)',
    finish: '+2,000 for reaching Meherpur',
    medical: '−500 medical cost per crash',
    repair: '−300 bike repair cost per crash',
    notes: [
      'Combo continues if the next near miss happens within 3 seconds.',
      'A crash resets the combo and forfeits that kilometre’s safety bonus.',
      'After a crash you get 2 seconds of collision protection. There is no crash limit.',
      'Score never drops below zero. Equal scores rank by faster finishing time.',
    ],
  },
  tracks: {
    playableBadge: 'Playable v1',
    comingSoonBadge: 'Coming Soon',
    leftHandTraffic: 'Keep Left',
  },
  game: {
    selectRider: 'Choose Your Rider',
    riderHint: 'Both riders share identical handling, physics, and scoring.',
    male: 'Male Rider',
    female: 'Female Rider',
    startRide: 'Start Journey',
    pause: 'Paused',
    resume: 'Resume',
    restart: 'Ride Again',
    quit: 'Exit to Menu',
    victoryTitle: 'Welcome to Meherpur!',
    victorySubtitle: 'Journey completed across 10 game kilometres.',
    cameraHelmet: 'Helmet Cam',
    cameraChase: 'Chase Cam',
    calibrateTilt: 'Recalibrate Tilt',
    webglMissingTitle: 'WebGL Not Available',
    webglMissingBody:
      'Your browser or device could not initialize a 3D WebGL context. Try enabling hardware acceleration or switching to a current version of Chrome, Edge, Firefox, or Safari.',
  },
  feedback: {
    title: 'Report a Bug or Share Feedback',
    diagnosticDisclosure:
      'To help diagnose issues, we attach your current track, camera mode, input mode, device type, browser, screen resolution, and approximate frame-rate band. No passwords or raw IP addresses are saved.',
    submit: 'Send Ticket',
  },
  developer: {
    name: 'Md Rabbi Haque Munna',
    handle: '@rhmunna143',
    role: 'Creator & Full-Stack Game Engineer',
    bio: 'Building fast, accessible browser experiences grounded in real Bangladeshi roads and everyday life.',
    links: {
      portfolio: 'https://munna-dev.web.app',
      site: 'https://rabbihaque.dev',
      github: 'https://github.com/rhmunna143',
    },
  },
} as const;
