# Ride

> **Live:** [https://ride.rabbihaque.dev](https://ride.rabbihaque.dev)

Browser-based 3D motorcycle riding game along **Regional Highway R745 (Kushtia → Meherpur)** through left-hand Bangladeshi traffic. Runs on desktop and mobile browsers with no install and no account required to play.

![Ride — Kushtia Highway Gate (Chase Cam)](./public/media/kushtia-gate.png)

## Screenshots

| Chase Cam (`KUSHTIA` Gate) | Helmet Cam (Live `KM/H` + RPM Dash) | Open R745 Highway |
| :---: | :---: | :---: |
| ![Kushtia Gate](./public/media/kushtia-gate.png) | ![Helmet Cam](./public/media/helmet-cam.png) | ![Open Highway](./public/media/highway-cruise.png) |

## Features

- **3D Highway Engine (`src/game/`)**: Three.js fixed-timestep (`1/60s`) physics loop strictly outside React renders, with chunk streaming and GPU disposal across **10 game kilometres** of the Kushtia → Meherpur corridor.
- **Golden-Hour Bangladeshi Highway Visuals**:
  - Hazy golden-hour sky-dome shader with low afternoon sun glow and warm fill lighting.
  - Procedural weathered pale-grey asphalt texture (tire tracks, aggregate grain, patches, faded white edge & dashed center lines), compacted sandy shoulders, and rural olive greenery.
  - Double-sided concrete utility poles with stacked cross-arms, sagging catenary overhead power lines, cross-highway feeder wires, 8-frond drooping palm silhouettes, layered mango trees, and roadside shrubs.
- **8 Overhead Place Gates & Real R745 Landmarks** (`src/game/tracks/kushtia-meherpur.json`):
  - **Gates:** `KUSHTIA` (Trimohoni) → `MIRPUR` → `AMLA BAZAR` → `KHALISHAKUNDI` → `BAMUNDI` → `GANGNI` → `AMJHUPI` → `MEHERPUR` (Finish Gate).
  - **Real Roadside Places:** 40+ named shops, tea stalls, pharmacies, banks, schools, colleges, madrasas, clinics, bus stops, and filling stations sourced from OpenStreetMap within 250 m of R745 and public Bangladesh directories.
- **Left-Hand Traffic AI**: Motorcycles, CNG auto-rickshaws, easy-bikes, sedans, microbuses, buses (with tinted windows & roof caps), and trucks — with near-miss detection, 5× combo timer, crash recovery (no crash limit), and 2 s post-crash invulnerability.
- **Male & Female Riders**: Procedural motorcycle and swappable riders with identical physics, handling, and scoring.
- **Cameras & Controls**:
  - Live toggle (`C` or HUD button) between **Chase Cam** (spring-damped with dynamic speed FOV) and **Helmet Cam** (handlebars, mirrors, and live digital `KM/H` / gear / RPM canvas speedometer).
  - **Keyboard** (`W`/`↑` gas, `S`/`↓` brake, `A`/`D` or `←`/`→` steer, `C` camera, `H` horn, `P`/`Esc` pause), **calibrated mobile tilt** (`DeviceOrientationEvent` with iOS permission flow), and **on-screen touch pads**.
  - **Procedural Web Audio**: Synthesized engine RPM, wind noise, dual-tone horn, near-miss chime, crash SFX, and finish fanfare with remembered mute toggle.
- **Accounts, Cloud Save & Leaderboards**:
  - Instant guest play saved to `localStorage`; guests see a dismissible `"Login/signup to save score."` reminder after `1.2 km` (hidden automatically for signed-in Clerk users).
  - Signed-in players see their **avatar (DP) and username** in the top-left HUD (clickable → `/profile`).
  - Server-issued run IDs, pure shared scoring (`src/game/scoring.ts`), timing/distance/near-miss plausibility checks, and national + **64-district leaderboards** (30-day district change cooldown; guest-synced runs stay in personal history only).
- **Analytics, Turnstile & RBAC Admin**:
  - First-party batched analytics in `Asia/Dhaka` (UTC+6) with `eventId` deduplication and crash hotspot tracking.
  - Cloudflare Turnstile widget with single-use token reset lifecycle and strict server-side `siteverify` (`action`, `hostname`, length, timeout).
  - Redis sliding-window rate limits (with in-memory dev fallback) and Svix-verified Clerk webhooks.
  - Support & bug tickets (`TKT-XXXX`) **always persisted in PostgreSQL first**, even if SMTP fails, with `emailStatus` (`PENDING`/`SENT`/`FAILED`), search/filter, and one-click email retry in `/admin/tickets`.
  - Role-based admin dashboard (`USER` / `ADMIN` / `SUPERADMIN`) with KPIs, moderation, run invalidation, analytics splits, and immutable `AuditLog`.

## Scoring Rules

| Event | Points |
| :--- | :--- |
| Distance travelled | `+1` / metre |
| Crash-free kilometre | `+500` |
| Near miss (combo up to 5× within 3 s) | `+50 × combo` |
| Reaching Meherpur (10 km) | `+2,000` |
| Crash: medical cost | `−500` |
| Crash: bike repair cost | `−300` |

Score never drops below `0`. A clean 10 km run with no near misses scores **`17,000`**. Equal scores rank by shorter finishing time.

## Tech Stack

- **Frontend / Game:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Three.js, Lucide Icons
- **Backend / Data:** PostgreSQL (Neon), Prisma ORM, Redis (`ioredis`), Zod
- **Auth & Security:** Clerk (`@clerk/nextjs`, `svix`), Cloudflare Turnstile
- **Email & Testing:** Nodemailer SMTP, Vitest

## Quick Start

```bash
pnpm install
pnpm prisma generate
cp .env.example .env
# Fill in DATABASE_URL, DIRECT_URL, Clerk, Turnstile, Redis, and optional SMTP vars
pnpm db:push
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) to play immediately as a guest.

## Environment Variables

See [`.env.example`](./.env.example):

| Variable | Purpose |
| :--- | :--- |
| `DATABASE_URL` | Pooled PostgreSQL connection string |
| `DIRECT_URL` | Direct (non-pooled) PostgreSQL URL for `prisma db push` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SECRET` | Clerk auth & Svix webhook verification |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile widget & server `siteverify` |
| `TURNSTILE_HOSTNAMES` | Comma-separated allowed hostnames (e.g. `ride.rabbihaque.dev` in prod; `localhost` locally) |
| `REDIS_URL` | Sliding-window rate limiting |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_NOTIFY_TO` | Ticket alert & admin reply emails |
| `NEXT_PUBLIC_APP_URL` | Base app URL |

## Scripts

| Command | Description |
| :--- | :--- |
| `pnpm dev` | Start Next.js development server |
| `pnpm typecheck` | Run `tsc --noEmit` |
| `pnpm test` | Run Vitest unit tests (`scoring.ts`, `validation.ts`, `districts.ts`) |
| `pnpm build` | Build optimized production bundle |
| `pnpm start` | Serve production build |
| `pnpm db:generate` | Generate Prisma Client |
| `pnpm db:push` | Push Prisma schema to PostgreSQL |

## Production Notes

- Switch Clerk from development keys (`pk_test_` / `sk_test_`) to production keys (`pk_live_` / `sk_live_`) for `ride.rabbihaque.dev` when ready to remove the `dev-browser-missing` header and Clerk development banner.
- Keep `TURNSTILE_HOSTNAMES` set to production hostnames only (without `localhost`) in production.

## Author

**Md Rabbi Haque Munna** (`@rhmunna143`) — [rabbihaque.dev](https://rabbihaque.dev) · [munna-dev.web.app](https://munna-dev.web.app) · [github.com/rhmunna143](https://github.com/rhmunna143)

## Attribution

- Road corridor & roadside place data: **© OpenStreetMap contributors**
- Elevation reference: **SRTM (NASA/USGS)**, smoothed
