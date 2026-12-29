# Ride: Product Requirements Document

| | |
| --- | --- |
| **Product** | Ride, a browser-based 3D motorcycle riding game |
| **Owner** | Md Rabbi Haque Munna (`@rhmunna143`) |
| **Status** | Draft v1.2, 29 December 2026 |
| **Source** | `DETAILS_PPLAN.md` v1.1 (implementation plan) |

Items marked **†** are proposed details that have not been individually confirmed. Confirm or remove them.

## 1. Overview

Ride lets players ride a motorcycle through traffic from Kushtia to Meherpur and win by reaching Meherpur. Players choose a male or female rider and compete nationally and by district. It runs in desktop and mobile browsers, with no install and no account needed to play.

### Problem and opportunity †
Players rarely get to ride familiar local roads in a game. Ride offers a short, instantly playable experience grounded in real Bangladeshi routes.

### Target users †

| User | Need |
| --- | --- |
| Local player on a mid-range phone | Start quickly, steer comfortably, recognise the route |
| Desktop player | Responsive controls and a score worth beating |
| Competitive player | Fair leaderboards and saved progress |
| Admin | Moderate users, handle reports, see where players crash |

## 2. Goals and non-goals

**Goals**
1. A guest can start riding from the landing page without signing up.
2. Play is comfortable with keyboard, tilt or touch.
3. Signed-in players keep their runs and appear on national and district leaderboards.
4. The owner can moderate, support and analyse from one dashboard.
5. New corridors are added as data (a track manifest), without engine changes.

**Non-goals for v1**
- Time Trial and Race modes
- Corridors other than Kushtia → Meherpur
- Gamepad support, replay or photo mode
- Social clubs, seasonal badges
- † Bangla interface (planned later; v1 is English)
- Advanced replay-based anti-cheat
- Google Street View or Photorealistic 3D Tiles data

## 3. Success metrics †

Targets are starting points, to be revised after the first month of data.

| Metric | Target |
| --- | --- |
| Landing visitors who start a run | ≥ 50% |
| Guests who finish a first run and start a second | ≥ 40% |
| Guest to registered conversion | ≥ 5% |
| Frame rate, desktop | 60 fps |
| Frame rate, mid-range mobile | ≥ 30 fps |
| Time to playable on 4G | ≤ 8 s |
| Started journeys that reach Meherpur | 40–60% |
| Finished runs captured in analytics | ≥ 95% |
| Sessions ending in a crash-to-desktop or WebGL error | < 1% |

## 4. Core experience

1. The player opens `/`, taps **Play** and chooses a male or female rider.
2. On mobile, the game asks for motion permission where required, then offers calibration.
3. The player starts in Kushtia and rides towards Meherpur, keeping left. The score rises along the way.
4. A crash costs points for medical treatment and bike repair. The rider then recovers and continues from the same place. There is no crash limit.
5. Reaching Meherpur wins the run. The results screen shows score, time, crashes, near misses and safe kilometres.
6. The best run is saved on the device. The player can retry or sign up.

## 5. Functional requirements

Priority: **P0** required for launch, **P1** required for v1 but can follow the first playable, **P2** later.

### 5.1 Gameplay

| ID | Requirement | Priority |
| --- | --- | --- |
| G-1 | Journey mode from Kushtia to Meherpur through traffic, with progressive speed | P0 |
| G-2 | Show score, distance covered, distance remaining, speed, near misses and combo live | P0 |
| G-3 | A crash deducts points and is recorded with its location | P0 |
| G-4 | Traffic keeps **left** | P0 |
| G-5 | Reaching Meherpur wins the run | P0 |
| G-6 | Pause and resume | P0 |
| G-7 | Engine, wind, horn and crash audio | P1 |
| G-8 † | Mute control, with the choice remembered | P1 |
| G-9 | Male and female rider characters | P0 |
| G-10 † | Both riders have identical handling and scoring, and the choice is remembered | P0 |

### Scoring

The score updates continuously. These are the starting values, to be tuned by playtesting.

| Event | Points |
| --- | --- |
| Each metre travelled | +1 |
| Each kilometre completed without a crash | +500 |
| Near miss | +50 × combo (combo up to 5) |
| Reaching Meherpur | +2,000 |
| Crash: medical cost | −500 |
| Crash: bike repair cost | −300 |

- † A combo continues if the next near miss comes within 3 seconds.
- † After a crash, the rider has 2 seconds of collision protection.
- A crash resets the combo and forfeits that kilometre's safety bonus.
- † The score never drops below zero.
- † Travel points come from distance, not time, so waiting earns nothing.
- † Equal scores are ranked by the faster finishing time.

### Route length

The full road is too long for a short browser session. v1 compresses it to **10 game kilometres**, with landmarks in their real order. "Kilometre" in scoring means a game kilometre.

### 5.2 Track and world

| ID | Requirement | Priority |
| --- | --- | --- |
| T-1 | Road based on OpenStreetMap centreline data, with elevation, † scaled to game length and stored as a `TrackManifest` | P0 |
| T-2 | Visible "© OpenStreetMap contributors" attribution | P0 |
| T-3 | Landmarks: gates, tea stalls, bridges, bus stops, markets | P1 |
| T-4 | "Coming Soon" cards for IU, Jhenaidah, Pabna and Rajbari | P1 |

### 5.3 Controls and camera

| ID | Requirement | Priority |
| --- | --- | --- |
| C-1 | Keyboard: W/↑ throttle, S/↓ brake, A/D or ←/→ steer, C camera, H horn, P/Esc pause | P0 |
| C-2 | Tilt steering with ±25–30° range, 2–3° dead zone, smoothing and one-tap recalibration | P0 |
| C-3 | Touch steering, throttle and brake when tilt is unsupported, denied or turned off | P0 |
| C-4 | Switch between helmet and chase cameras during play | P0 |
| C-5 | Remember camera choice on the device, and in the profile when signed in | P1 |
| C-6 | Low, Balanced and High graphics presets | P1 |

### 5.4 Accounts and progress

| ID | Requirement | Priority |
| --- | --- | --- |
| A-1 | Guest play with best runs and preferences saved locally | P0 |
| A-2 | Sign-up and sign-in through Clerk | P1 |
| A-3 | Merge guest runs into the account after sign-up | P1 |
| A-4 † | Merging the same runs twice creates no duplicates | P1 |
| A-5 | National leaderboard by track | P1 |
| A-6 | Synced guest runs stay off national and district boards and show in personal history only | P1 |
| A-7 | District leaderboards, such as top players of Kushtia, Meherpur or Dhaka | P1 |
| A-8 | Signed-in players choose their home district. IP location is not used for ranking, as it can be wrong | P1 |
| A-9 † | A player can change district once every 30 days | P1 |
| A-10 † | Boards rank each player's best verified, live run that reached Meherpur | P1 |

### 5.5 Landing page

| ID | Requirement | Priority |
| --- | --- | --- |
| L-1 | Hero with Play call to action and track cards | P1 |
| L-2 | Feedback entry point and developer bio | P1 |

### 5.6 Bug reports and feedback

| ID | Requirement | Priority |
| --- | --- | --- |
| F-1 | Guests and users can submit a bug, feedback or feature request | P1 |
| F-2 | Attach track, camera, input, device, browser, screen size and frame-rate band | P1 |
| F-3 † | Tell the player what diagnostic data is attached | P1 |
| F-4 | Each ticket gets a readable code such as `TKT-1042` | P1 |
| F-5 | Admins reply by email from the dashboard | P1 |
| F-6 | Failed emails are flagged and can be retried without retyping | P1 |

### 5.7 Analytics

| ID | Requirement | Priority |
| --- | --- | --- |
| N-1 | Analytics are reliable | P1 |
| N-2 † | The server records session start, run start, crash, finish, quit and sign-up events, for guests and signed-in players | P1 |
| N-3 † | Guests are counted using a random anonymous ID | P1 |
| N-4 † | Failed sends are retried, and unique event IDs prevent double counting | P1 |
| N-5 † | Daily figures use Bangladesh time (UTC+6) | P1 |
| N-6 † | The event endpoint is validated and rate limited | P1 |

† Player counts remain estimates: clearing browser data or changing device can count one guest twice.

### 5.8 Administration

| ID | Requirement | Priority |
| --- | --- | --- |
| D-1 | Overview of daily and monthly active players, conversion and open tickets | P1 |
| D-2 | User list with filters, suspend, ban, unban and role changes | P1 |
| D-3 | Invalidate suspicious runs | P1 |
| D-4 | Area breakdown, crash hotspots, and input and camera split | P1 |
| D-5 | Audit log of moderation actions, role changes and ticket replies | P1 |

**Permissions**

| Action | Admin | Superadmin |
| --- | --- | --- |
| View analytics and users | Yes | Yes |
| Suspend, ban, unban, invalidate runs | Yes | Yes |
| View and reply to tickets | Yes | Yes |
| Promote or demote admins | No | Yes |
| Delete accounts | No | Yes |
| † Purge audit logs | No | No |

† An admin cannot suspend, ban or demote a superadmin, and the last superadmin cannot be removed.

## 6. Non-functional requirements

**Performance**
- Physics runs on a fixed timestep, outside React rendering.
- HUD updates at about 10–15 Hz.
- Mobile pixel ratio is capped at 1.5.
- Road chunks are loaded ahead and disposed behind, so memory stays flat.

**Security**
- Turnstile is verified on the server for feedback, guest sync and custom registration steps.
- Redis rate limits apply to write endpoints.
- † The server issues an ID when a run starts and checks the finishing time and score against it.
- Suspended and banned users cannot submit or sync runs.
- The server rejects impossible run data.
- † Clerk webhooks are signature-verified.

**Privacy**
- Store location only at country, region and city level.
- † Tell players that their chosen district appears publicly on leaderboards.
- Do not keep raw IP addresses long term.
- † Publish a privacy notice covering location, anonymous analytics ID, diagnostics and ticket email.
- † Set retention periods for tickets and analytics, and offer account deletion.

**Compatibility †**
- Current Chrome, Edge, Firefox and Safari, including Android Chrome and iOS Safari.
- Show a clear message when WebGL is unavailable.

## 7. Technical constraints

Next.js (App Router), TypeScript, Tailwind CSS, Three.js, PostgreSQL with Prisma, Clerk, Cloudflare Turnstile, Redis and Nodemailer. See the implementation plan for architecture, folder structure and schema.

## 8. Release plan

| Phase | Scope | Exit criteria |
| --- | --- | --- |
| 0: Core spike | Engine, road, cameras, keyboard, left-hand traffic | Smooth on desktop, camera toggle works, handling feels responsive |
| 1: Mobile and loop | Tilt, touch, traffic, scoring, finish line, both riders, audio | A full journey is playable on desktop and mobile |
| 2: Landing and guest | Landing page, HUD, local saves, † analytics events | Best scores survive a reload, runs are recorded |
| 3: Accounts and security | Clerk, sync, run validation, rate limits, national and district boards | Guest runs stay off boards, invalid requests are blocked |
| 4: Admin and tickets | Dashboard, moderation, analytics views, email replies | Permissions enforced, figures match recorded events |

† Public launch follows Phase 4. An earlier guest-only preview is possible after Phase 2.

## 9. Risks

| Risk | Mitigation † |
| --- | --- |
| Poor frame rate on phones | Test on real mid-range devices from Phase 0 |
| Tilt steering feels unstable | Tune with several players, keep touch available |
| A district board is topped by one weak run † | Show the number of ranked players on each district board |
| Faked scores | Server checks, rank only verified runs, admin invalidation |
| Sparse map or elevation data | Hand-correct the centreline and place landmarks manually |
| Scope too large for one developer | Ship the guest game before the dashboard |

## 10. Further decisions †

| Topic | Decision |
| --- | --- |
| Verification | The server recalculates the score from the run log and checks timing. It cannot prove a run was really played, which is accepted for v1 |
| Invalid runs | Marked as invalidated, with a reason |
| Ticket emails | Start as pending, then sent or failed |
| Account deletion | Personal details are erased and an anonymous record is kept for the audit log |
| Elevation | SRTM data, smoothed, credited to NASA/USGS |
| Language | English first, with text kept ready for Bangla |
