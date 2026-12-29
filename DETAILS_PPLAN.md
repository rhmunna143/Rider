# Ride: Detailed Implementation Plan (`DETAILS_PPLAN.md`)

**Version:** 1.1, 29 December 2026 (aligned with PRD v1.2)  
**Project:** Ride (Browser-Based 3D Motorcycle Riding Game)  
**Primary v1 Corridor:** Kushtia → Meherpur Highway  
**Planned Expansion Corridors:** Kushtia → Islamic University (IU), Kushtia → Jhenaidah, Kushtia → Pabna, Kushtia → Rajbari  
**Engineer / Developer:** Md Rabbi Haque Munna (`@rhmunna143`): [munna-dev.web.app](https://munna-dev.web.app) | [rhmunna143.me](https://rhmunna143.me) | [github.com/rhmunna143](https://github.com/rhmunna143)  
**IDE / Workflow:** Antigravity IDE  
**Stack:** Next.js (App Router), TypeScript, Tailwind CSS, Three.js, PostgreSQL, Prisma ORM, Clerk Auth, Cloudflare Turnstile, Redis, Nodemailer  

---

## 1. Core Design Decisions & Scope Lock

| Area | v1 Specification | Future Expansion |
| :--- | :--- | :--- |
| **Game Mode** | `JOURNEY`: ride from Kushtia to Meherpur through left-hand traffic; reaching Meherpur wins | `TIME_TRIAL`, `RACE`, endless mode |
| **Route Length** | 10 game km, landmarks in real order | Longer routes |
| **Characters** | Male and female riders with identical handling and scoring | Outfits, more bikes |
| **Road Pipeline** | OpenStreetMap centreline plus SRTM elevation, scaled to game length, exported to `TrackManifest` JSON and extruded in Three.js with `© OpenStreetMap contributors` attribution | JSON manifests for IU, Jhenaidah, Pabna, Rajbari |
| **Camera System** | Live toggle between helmet/handlebar cam and chase cam | Replay / photo mode |
| **Input System** | Keyboard, mobile tilt with calibration, touch fallback | Gamepad |
| **Auth & Storage** | Guest mode in `localStorage`; Clerk sign-up merges local runs into PostgreSQL | Social clubs, seasonal badges |
| **Leaderboards** | National and district boards; only verified live runs that finished | Seasonal boards |
| **Analytics** | First-party event log for guests and signed-in players | Anomaly alerts |
| **Security & Anti-Spam** | Turnstile on feedback, sync and registration; Redis rate limiting; server-issued run IDs | Replay verification |
| **Operations & RBAC** | `USER`, `ADMIN`, `SUPERADMIN`; moderation and tickets with Nodemailer replies | SLA metrics |
| **Language** | English, with UI strings in one file | Bangla |

> **Geo data note:** Do not scrape, cache or bake Google Street View or Photorealistic 3D Tiles into the game. Build roads from OpenStreetMap, which also gives cleaner colliders and steadier mobile performance. Credit the elevation source (SRTM, NASA/USGS) on the credits screen.

---

## 2. System Architecture & Request Pipeline

```text
Client (Keyboard / Tilt / Touch + Turnstile Widget + Event Queue)
  │
  ▼
Edge / Reverse Proxy (Cloudflare or Caddy/Nginx)
  ├── TLS termination, request body limits, health-checked load balancing
  └── Coarse geo headers (country, region, city)
  │
  ▼
Next.js Middleware (Clerk clerkMiddleware)
  ├── Public: /, /play, /leaderboard, /api/leaderboard, /api/events, /api/tickets
  └── Protected: /admin/*, /api/admin/*, /api/sync, /api/runs/*, /api/profile
  │
  ▼
API Route Handlers
  1. Redis sliding-window rate limit (IP + anonymous ID or Clerk userId)
  2. Turnstile siteverify (feedback, sync, register)
  3. Clerk auth() + RBAC + DB UserStatus check (protected routes)
  4. Zod validation + run replay check
  5. PostgreSQL write via Prisma + AuditLog where required
```

### React vs. Game Loop Boundary

The Three.js loop **must stay outside React re-renders**:

* `src/game/engine.ts` owns the fixed-timestep physics accumulator, collision detection and `requestAnimationFrame` loop.
* HUD values (speed, RPM, score, combo, distance covered and remaining, camera icon, tilt indicator) are pushed via refs or a throttled subscriber (~10–15 Hz), never `useState` per frame.

---

## 3. Folder Structure

```text
src/
├── app/
│   ├── page.tsx                         # Landing: hero CTAs, track cards, feedback, dev bio
│   ├── play/page.tsx                    # Character select, game canvas, HUD, pause, results
│   ├── leaderboard/page.tsx             # National and district tabs
│   ├── profile/page.tsx                 # Home district, character, history, account deletion
│   ├── privacy/page.tsx                 # Privacy notice
│   ├── admin/
│   │   ├── page.tsx                     # KPIs (DAU/MAU, conversion, open tickets)
│   │   ├── users/page.tsx               # User list, filters, moderation, run invalidation
│   │   ├── analytics/page.tsx           # Area breakdown, crash hotspots, input/cam split
│   │   └── tickets/page.tsx             # Queue + reply composer
│   └── api/
│       ├── webhooks/clerk/route.ts      # Signature-verified user sync
│       ├── runs/start/route.ts          # Issue run ID
│       ├── runs/route.ts                # Submit run, replay score, verify
│       ├── leaderboard/route.ts         # National or district ranking
│       ├── profile/route.ts             # District, character, camera preference
│       ├── events/route.ts              # Batched analytics ingestion
│       ├── sync/route.ts                # Guest history merge (Turnstile)
│       ├── tickets/route.ts             # Bug and feedback form (Turnstile)
│       └── admin/
│           ├── stats/route.ts
│           ├── users/[id]/route.ts      # Suspend, ban, role, delete (AuditLog)
│           ├── runs/[id]/route.ts       # Invalidate run (AuditLog)
│           └── tickets/[id]/reply/route.ts
├── game/
│   ├── engine.ts                        # Physics + renderer loop, crash recovery, finish
│   ├── scoring.ts                       # Pure scoring rules, shared with the server
│   ├── characters.ts                    # Male/female rider models
│   ├── input.ts
│   ├── camera.ts
│   ├── road.ts                          # Chunk streamer, instanced props, finish line
│   ├── traffic.ts                       # Left-hand traffic AI, near-miss detector
│   ├── audio.ts
│   ├── types.ts
│   └── tracks/kushtia-meherpur.json
├── components/
│   ├── game/                            # HUD, character select, calibration, touch pads, results
│   ├── landing/
│   ├── leaderboard/
│   ├── feedback/
│   └── admin/
├── lib/
│   ├── auth.ts
│   ├── turnstile.ts
│   ├── rate-limit.ts
│   ├── geo.ts                           # Coarse IP geo, for analytics only
│   ├── districts.ts                     # Fixed list of the 64 districts
│   ├── analytics-client.ts              # Event queue and retry
│   ├── mailer.ts
│   ├── guest-storage.ts                 # Guest runs, preferences, anonymous ID
│   ├── strings.ts                       # UI text
│   └── prisma.ts
└── prisma/schema.prisma
```

---

## 4. Track Manifest (`src/game/types.ts`)

```ts
export interface TrackManifest {
  id:
    | 'kushtia-meherpur'
    | 'kushtia-iu'
    | 'kushtia-jhenaidah'
    | 'kushtia-pabna'
    | 'kushtia-rajbari';
  name: string;
  regionLabel: string;
  distanceKm: number;           // game length, 10 for v1
  trafficSide: 'left';
  difficulty: 'easy' | 'medium' | 'hard';
  playable: boolean;
  surfaceMix: { asphalt: number; rough: number; bridge: number };
  splinePoints: Array<{ x: number; y: number; z: number; bank?: number }>;
  checkpoints: Array<{ id: string; label: string; atMeter: number }>;
  landmarks: Array<{
    type: 'gate' | 'tea_stall' | 'bridge' | 'bus_stop' | 'market';
    atMeter: number;
    side: 'left' | 'right';
    label?: string;
  }>;
  trafficDensity: number;
}
```

**Building the v1 track:** export the OSM centreline, sample SRTM elevation along it, smooth the heights (raw data is noisy on flat land), scale the length to 10 km, keep curves wide enough to ride, then place landmarks by hand.

**Rollout:** `kushtia-meherpur` is playable. The other four show "Coming Soon" cards.

---

## 5. Journey Rules & Scoring (`src/game/scoring.ts`)

| Event | Points |
| --- | --- |
| Each metre travelled | +1 |
| Each kilometre without a crash | +500 |
| Near miss | +50 × combo (max 5) |
| Reaching Meherpur | +2,000 |
| Crash: medical | −500 |
| Crash: bike repair | −300 |

* These are starting values. Keep them as constants in one place for tuning.
* Score never drops below zero.
* A combo continues if the next near miss comes within 3 seconds. A crash resets it.
* A crash forfeits that kilometre's safety bonus.
* There is no crash limit. The rider recovers at the same place, with 2 seconds of collision protection.
* Recovery time counts towards the finishing time.
* Ties are ranked by shorter time.
* A clean run with no near misses scores 17,000.

`scoring.ts` is a pure function over an ordered run log, so the client and server compute the same result:

```ts
export type RunLogEntry = {
  type: 'near_miss' | 'crash';
  atMeter: number;
  atMs: number;
};
export function scoreRun(
  log: RunLogEntry[],
  distanceMeter: number,
  finished: boolean
): { score: number; safeKm: number; crashCount: number; nearMisses: number };
```

---

## 6. Input, Performance & Camera

```ts
export interface NormalizedInput {
  steer: number;      // -1 (left) to +1 (right)
  throttle: number;   // 0 to 1
  brake: number;      // 0 to 1
  horn: boolean;
  cameraToggle: boolean;
  mode: 'keyboard' | 'tilt' | 'touch';
}
```

* **Keyboard:** `W`/`↑` throttle, `S`/`↓` brake, `A`/`D` or `←`/`→` steer, `C` camera, `H` horn, `P`/`Esc` pause.
* **Tilt:** use `beta` or `gamma` according to screen orientation; clamp to ±25–30°; 2–3° dead zone; low-pass smoothing; one-tap calibrate. On iOS Safari, call `DeviceOrientationEvent.requestPermission()` inside the Play tap handler.
* **Touch fallback:** steering pads with throttle and brake when tilt is unsupported, disabled or denied.
* **Mobile performance:** cap pixel ratio at 1.5; Low / Balanced / High presets; `THREE.InstancedMesh` for repeated props; stream and dispose road chunks.
* **Helmet cam:** rider eye height, lean roll, handlebar animation, light vibration.
* **Chase cam:** spring-damped, with wider field of view at speed; shows the chosen rider.
* Remember camera and character in `localStorage`, and in the profile when signed in.

---

## 7. Database Schema (`prisma/schema.prisma`)

```prisma
enum Role        { USER ADMIN SUPERADMIN }
enum UserStatus  { ACTIVE SUSPENDED BANNED }
enum GameMode    { JOURNEY TIME_TRIAL RACE }
enum Character   { MALE FEMALE }
enum RunStatus   { STARTED FINISHED QUIT INVALIDATED }
enum EventType   { SESSION_START RUN_START CRASH RUN_FINISH RUN_QUIT SIGN_UP }
enum TicketCategory { BUG FEEDBACK FEATURE_REQUEST }
enum TicketStatus   { OPEN IN_PROGRESS RESOLVED CLOSED }
enum EmailStatus    { PENDING SENT FAILED }

model User {
  id                String       @id @default(cuid())
  clerkId           String?      @unique   // cleared on deletion
  email             String?      @unique   // cleared on deletion
  name              String?
  role              Role         @default(USER)
  status            UserStatus   @default(ACTIVE)
  statusReason      String?
  country           String?
  region            String?
  city              String?
  homeDistrict      String?                // chosen by the player
  districtChangedAt DateTime?
  character         Character    @default(MALE)
  cameraPref        String?
  deletedAt         DateTime?
  runs              TrackScore[]
  tickets           Ticket[]
  auditLogs         AuditLog[]   @relation("ActorLogs")
  createdAt         DateTime     @default(now())
  updatedAt         DateTime     @updatedAt

  @@index([role, status])
  @@index([homeDistrict])
  @@index([country, region, city])
}

model TrackScore {
  id            String    @id @default(cuid())  // server-issued for live runs
  clientRunId   String    @unique               // prevents duplicate sync
  userId        String?
  guestId       String?
  trackId       String
  mode          GameMode  @default(JOURNEY)
  character     Character
  status        RunStatus @default(STARTED)
  score         Int       @default(0)
  distanceMeter Int       @default(0)
  maxSpeedKmh   Int       @default(0)
  nearMisses    Int       @default(0)
  crashCount    Int       @default(0)
  safeKm        Int       @default(0)
  durationMs    Int       @default(0)
  runLog        Json?
  cameraUsed    String?   // "helmet" | "chase" | "mixed"
  inputUsed     String?   // "keyboard" | "tilt" | "touch"
  source        String    @default("live")      // "live" | "guest_sync"
  verified      Boolean   @default(false)
  invalidReason String?
  startedAt     DateTime  @default(now())
  endedAt       DateTime?

  user          User?     @relation(fields: [userId], references: [id], onDelete: SetNull)

  @@index([trackId, mode, status, verified, score(sort: Desc), durationMs])
  @@index([userId, startedAt(sort: Desc)])
}

model AnalyticsEvent {
  eventId    String    @id            // client-generated UUID, deduplicates retries
  type       EventType
  anonId     String
  userId     String?
  runId      String?                  // clientRunId
  trackId    String?
  atMeter    Int?                     // crash hotspots
  props      Json?                    // input, camera, character, device
  country    String?
  region     String?
  city       String?
  occurredAt DateTime
  receivedAt DateTime  @default(now())

  @@index([type, occurredAt])
  @@index([trackId, type, atMeter])
  @@index([anonId, occurredAt])
}

model Ticket {
  id          String         @id @default(cuid())
  ticketCode  String         @unique // e.g. "TKT-1042"
  userId      String?
  senderName  String?
  senderEmail String
  category    TicketCategory
  status      TicketStatus   @default(OPEN)
  subject     String
  message     String
  metadata    Json?
  replies     TicketReply[]
  createdAt   DateTime       @default(now())
  updatedAt   DateTime       @updatedAt

  user        User?          @relation(fields: [userId], references: [id], onDelete: SetNull)

  @@index([status, category, createdAt(sort: Desc)])
}

model TicketReply {
  id          String      @id @default(cuid())
  ticketId    String
  adminId     String
  body        String
  emailStatus EmailStatus @default(PENDING)
  createdAt   DateTime    @default(now())

  ticket      Ticket      @relation(fields: [ticketId], references: [id], onDelete: Cascade)
}

model AuditLog {
  id        String   @id @default(cuid())
  actorId   String
  targetId  String?
  action    String   // "USER_SUSPENDED", "USER_BANNED", "ROLE_CHANGED", "RUN_INVALIDATED", "USER_DELETED", "TICKET_REPLIED"
  reason    String?
  createdAt DateTime @default(now())

  actor     User     @relation("ActorLogs", fields: [actorId], references: [id])

  @@index([actorId, createdAt(sort: Desc)])
}
```

---

## 8. Runs, Verification & Leaderboards

### Signed-in (ranked) runs
1. `POST /api/runs/start` creates a `TrackScore` with status `STARTED` and returns its ID.
2. `POST /api/runs` sends the ID and run log. It is accepted once, from the same user.
3. The server rejects the run if: the duration is longer than the time since start (with a small tolerance); the distance is impossible for the duration and the bike's top speed; a finished run is shorter than the track; values are negative; or the near-miss rate is implausible.
4. The server computes the score with `scoreRun()`, ignoring any client score, then sets `verified = true`.

If the start call fails, the run is kept in personal history and is not ranked.

### Guest runs
Saved in `localStorage`. `/api/sync` imports them as `guest_sync` with `verified = false`. Repeat imports are ignored by `clientRunId`. They never rank.

### Leaderboards (`GET /api/leaderboard?trackId=…&district=…`)
* Includes only `source = live`, `verified`, `status = FINISHED` runs by `ACTIVE` users.
* One best run per player; higher score first, then shorter time.
* District boards use the player's current home district, not IP location.
* A district can be changed once every 30 days.
* Show how many players are ranked on each district board.

These checks block obvious tampering. They cannot prove that a run was really played, which is accepted for v1.

---

## 9. Analytics

* The guest gets a random `anonId` stored in `localStorage`.
* Events are queued on the device and sent in batches to `POST /api/events`; unsent events are retried. Use `navigator.sendBeacon` when the page is hidden.
* `eventId` stops retries being counted twice. The endpoint validates and rate limits events.
* On sign-up, earlier events with that `anonId` are linked to the user.
* Active players are distinct `userId` (else `anonId`) per day in `Asia/Dhaka`.
* Conversion is players with `SIGN_UP` divided by players first seen as guests.
* Crash hotspots group `CRASH` events by `trackId` and `atMeter`.
* Counts are estimates: cleared storage or a second device can count one person twice.

---

## 10. Security, RBAC & Privacy

| Action | `ADMIN` | `SUPERADMIN` |
| --- | --- | --- |
| View analytics, users and play stats | Yes | Yes |
| Suspend / ban / unban, invalidate runs | Yes | Yes |
| View and reply to tickets | Yes | Yes |
| Promote / demote `USER` ↔ `ADMIN` | No | Yes |
| Delete user accounts | No | Yes |

* An admin cannot act against a superadmin. The last superadmin cannot be removed.
* Nobody can purge audit logs from the dashboard.
* Invalidating a run sets `status = INVALIDATED` with a reason.
* **Account deletion** (by the player or a superadmin) anonymises the `User` row: clear Clerk ID, email, name, location and district, set `deletedAt`, redact name and email on their tickets, and unlink their analytics events. The row remains so audit entries stay valid.
* **Turnstile:** required on tickets, sync and registration actions. Check `success`, `action` (`feedback_submit`, `guest_sync`, `register_profile`) and `hostname`, with a short timeout and clean `400`/`503` errors.
* **Clerk webhooks:** verify the signature.
* **Location:** store only country, region and city from proxy headers; do not keep raw IPs long term. Tell players their district appears on leaderboards.
* **Retention:** set periods for tickets and analytics before launch.

---

## 11. Bug Reports, Feedback & Nodemailer

* `POST /api/tickets` works for guests and users, with Turnstile and rate limiting.
* Attach `trackId`, `cameraMode`, `inputMode`, `deviceType`, `browser`, `screenResolution`, `fpsBucket`, and tell the sender.
* `POST /api/admin/tickets/[id]/reply` checks role and status, saves the reply as `PENDING`, updates the ticket, writes `AuditLog`, sends the email with subject `[Ride #TKT-XXXX] Re: <subject>`, then marks it `SENT` or `FAILED`. Failed replies can be retried.

---

## 12. Environment Variables (`.env.example`)

```env
# Database
DATABASE_URL="postgresql://user:pass@host:5432/ride?pgbouncer=true"
DIRECT_URL="postgresql://user:pass@host:5432/ride"

# Clerk Auth
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=""
CLERK_SECRET_KEY=""
CLERK_WEBHOOK_SECRET=""

# Cloudflare Turnstile
NEXT_PUBLIC_TURNSTILE_SITE_KEY=""
TURNSTILE_SECRET_KEY=""

# Redis
REDIS_URL=""

# Nodemailer SMTP
SMTP_HOST=""
SMTP_PORT="587"
SMTP_USER=""
SMTP_PASS=""
SMTP_FROM="Ride Support <support@rhmunna143.me>"

# App
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

---

## 13. Phased Roadmap

| Phase | Deliverable | Exit Criteria |
| --- | --- | --- |
| **0: Core Spike** | `engine.ts`, `road.ts`, `camera.ts`, `input.ts`, track JSON, left-hand lanes | Smooth desktop frame rate, camera toggle works, handling feels responsive |
| **1: Mobile & Journey** | Tilt and touch, traffic, `scoring.ts` with tests, crash recovery, finish line, both riders, audio | A full Kushtia → Meherpur run is playable on desktop and mobile |
| **2: Landing & Guest** | Landing page, HUD, results, guest saves, event queue and `/api/events` (database and rate limiter set up here) | Best scores survive a reload; events arrive without duplicates |
| **3: Accounts & Boards** | Clerk, profile, run start and submit, sync, national and district boards | Only verified finished live runs rank; guest runs do not |
| **4: Admin & Tickets** | KPIs, moderation, run invalidation, analytics views, tickets, deletion, privacy page | Permissions enforced; figures match recorded events |
