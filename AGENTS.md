# AGENTS.md

This file provides guidance to Codex (Codex.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev              # Start Next.js dev server
npm run build            # Generate Prisma client + build Next.js
npm run start            # Run production server
npm run lint             # Run Next.js lint

npm run prisma:generate  # Regenerate Prisma client after schema changes
npm run prisma:migrate   # Run new migrations (dev mode)
npm run prisma:studio    # Open Prisma GUI
```

After any change to `prisma/schema.prisma`, run `prisma:generate` before running the app.

## Environment

Copy `.env.example` to `.env`. Required variables:

```
DATABASE_URL="file:./prisma/dev.db"
SITE_ADMIN_PASSWORD="..."
SESSION_SECRET="..."   # signs auth cookies; random per-process fallback if unset
```

## Architecture

**Next.js 15 App Router** with server actions — no API routes. All mutations go through `app/actions.ts` (server actions), pages read directly from Prisma.

**Auth** (`lib/auth.ts`): Two separate HMAC-signed cookie sessions — per-department auth (8-hour TTL) and site admin auth. Department password is `passwordWord` + current minute joined, so it changes every minute by design.

**Login lockout** (`lib/login-lock.ts`, `LoginLock` model): failed logins are counted per scope (department or site admin) and client IP. 4 failures → 10-minute lock, then 2 more attempts → department login locked until a site admin unlocks it in `/admin`. Site admin is never locked permanently. Only login is blocked — the public `/rotation` pages stay open. Client IP comes from `CF-Connecting-IP` (production runs behind a Cloudflare Tunnel with `next start -H 127.0.0.1`), falling back to the socket address in dev.

**Rotation algorithm** (`lib/rotation.ts`): Assigns people to zones (and decides who is benched when there are more people than zones) by minimising a penalty score against the group's 3 latest rotations: same zone again (zones match by id *or* normalised name, so a temporary "Tredjeman" counts as the regular "Tredjeman"), same front neighbour again (circular layout), and being benched again. Penalties are weighted by recency (last rotation 1, then 2/3, 1/3). Search = random restarts + pairwise-swap hill climbing. Who was benched is stored as JSON on `Rotation.benchedPersonIds` (older rotations lack it).

**Live rotation** (`lib/live-rotation.ts`, pure logic shared by server and browser): per department `liveMode` (`off` / `schedule` / `continuous`), `rotationIntervalMin` and `minPassMin`, plus `WorkSchedule` (with `daysMask` weekday bitmask, bit 0 = Monday) + `ScheduleBreak` (minutes after midnight, Europe/Stockholm; end < start = overnight, and an overnight shift belongs to the weekday it starts). When a rotation is created, `buildLiveSchedule` picks the schedule whose start is nearest (from 60 min before start until its end) and stores a JSON snapshot on `Rotation.liveSchedule`. The result modal recomputes segments client-side every second: everyone moves one zone forward per switch (slide animation; the slot-reel animation is only used for the initial reveal); switches are on a fixed grid from shift start, breaks pause everything, and a pass shorter than `minPassMin` skips the next switch. Settings UI: `/departments/[id]/schedule`.

**Database** (`prisma/`): SQLite via Prisma. Core models: `Department → Zone | Group | Person → Rotation → RotationAssignment`. `AdminLog` stores an audit trail of all admin actions. Migration history is in `prisma/migrations/`.

**Validation** (`lib/validation.ts`): Zod schemas for all form inputs. Always validate through these schemas in server actions before touching the database.

**Admin logging** (`lib/admin.ts`): Call `logAdminEvent()` from server actions when making significant changes. Events are typed via the `AdminEventType` enum.

## Custom Tailwind tokens

| Token | Value | Usage |
|---|---|---|
| `sand` | `#f4efe6` | Page backgrounds |
| `ink` | `#10212b` | Primary text |
| `accent` | `#d96c3c` | CTAs, highlights |
| `teal` | `#2e6f73` | Secondary actions |
| `moss` | `#758b5c` | Tertiary/badges |
| `shadow-panel` | `0 20px 55px rgba(16,33,43,0.12)` | Cards |

## Key conventions

- UI language is **Swedish** throughout — keep labels, error messages, and placeholders in Swedish.
- Path alias `@/` maps to the repo root.
- `lib/utils.ts` exports `cn()` (clsx wrapper) and `formatDate()` (sv-SE locale).
- `lib/prisma.ts` exports a singleton Prisma client — always import from there, never instantiate directly.
- Pages that require auth call `requireDepartmentAuth(departmentId)` or `requireSiteAdminAuth()` from `lib/auth.ts` at the top and redirect on failure.
- A site admin session also satisfies `requireDepartmentAuth` (admins can open every department from `/admin`). Use `hasDepartmentSession()` when you need to know whether the user logged in with the department's own password.
- Department users may only manage zones, shifts (`Group`) and people, and view history. Renaming, passwordWord changes, archiving, history cleanup and moving people between departments are site-admin-only actions.
- After mutations, call `revalidatePath()` to bust the Next.js cache for affected routes.
