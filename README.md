# Ride

Browser-based 3D motorcycle riding game from **Kushtia to Meherpur** through left-hand Bangladeshi highway traffic. Runs on desktop and mobile browsers with no install and no account required to play.

## Features

- **3D Highway Engine (`src/game/`)**: Three.js engine running on a fixed-timestep loop strictly outside React renders, with chunk streaming & disposal across a 10 game km Kushtia → Meherpur corridor.
- **Left-Hand Traffic AI**: CNG auto-rickshaws, easy-bikes, sedans, microbuses, buses, and trucks with near-miss detection, combo scoring, crash recovery, and 2 s post-crash protection.
- **Male & Female Riders**: Procedural motorcycle & swappable riders with identical physics, handling, and scoring.
- **Cameras & Controls**: Live toggle between Helmet Cam and spring-damped Chase Cam; keyboard (`W`/`↑`, `S`/`↓`, `A`/`D` or `←`/`→`, `C`, `H`, `P`/`Esc`), calibrated mobile tilt (`DeviceOrientationEvent` with iOS permission flow), and touch fallback pads.
- **Procedural Audio**: Web Audio synthesizer for engine RPM, wind, dual-tone horn, near-miss chime, crash SFX, and finish fanfare with remembered mute toggle.
- **Accounts, Verification & Leaderboards**: Guest `localStorage` saves + Clerk authentication, server-issued run IDs with score replay & plausibility checks (`src/game/scoring.ts` shared with the server), national & 64-district leaderboards (30-day district change cooldown).
- **Analytics, Security & RBAC Admin**: Batched anonymous event tracking (`Asia/Dhaka` UTC+6) with `eventId` deduplication, Cloudflare Turnstile server verification, Redis sliding-window rate limits (with in-memory dev fallback), Svix-verified Clerk webhooks, Nodemailer ticket replies with failed-email retry, audit logs, and `USER` / `ADMIN` / `SUPERADMIN` moderation controls.

## Quick Start

```bash
pnpm install
pnpm prisma generate
cp .env.example .env.local
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) to play immediately as a guest — the app works smoothly even before `DATABASE_URL`, Clerk, Redis, Turnstile, or SMTP keys are configured.

## Scripts

| Command | Description |
| :--- | :--- |
| `pnpm dev` | Start Next.js development server |
| `pnpm typecheck` | Run `tsc --noEmit` |
| `pnpm test` | Run Vitest unit tests (`scoring.ts`, `validation.ts`, `districts.ts`) |
| `pnpm build` | Build optimized production bundle |
| `pnpm start` | Serve production build |
| `pnpm db:generate` | Generate Prisma Client |
| `pnpm db:push` | Push schema to PostgreSQL |

## Attribution

- Road corridor data: **© OpenStreetMap contributors**
- Elevation reference: **SRTM (NASA/USGS)**, smoothed
