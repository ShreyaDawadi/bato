# Project Status

_Last updated: 2026-12-17_

## Overview

Bato (बाटो) — AI-powered public transportation platform for Kathmandu Valley.
One monorepo: Next.js frontend, Express API, FastAPI AI service, PostgreSQL + PostGIS.

## Current position

- **Target version:** V1 (Core public transportation system)
- **Current phase:** Phase 1 complete → next: **Phase 2 — Database development**

## Completed and verified

| Item | How it was verified |
|---|---|
| Monorepo structure, root scripts, `.gitignore`, env templates | Files reviewed |
| Express 5 + TypeScript API with Zod env validation, Helmet, CORS allow-list, rate limiting, 100 kb body limit, central JSON error handler | 10 Vitest/Supertest tests passed |
| PostgreSQL pool + SQL migration runner (transaction per file, `schema_migrations` table) | Integration test: migration applies, second run is a no-op |
| PostGIS enabled (`0001_enable_postgis.sql`) | `ST_Distance` geography test passed; PostGIS 3.4.2 reported |
| `GET /api/v1/health` reporting database, PostGIS and AI service; `degraded` when the AI service is down | Integration tests + manual curl |
| FastAPI service with `/health` and a key-protected `/api/v1/ping` | 4 Pytest tests passed |
| Next.js 16 frontend: design tokens, self-hosted fonts (Inter, Plus Jakarta Sans, Noto Sans Devanagari), first logo, live System Status card | Lint clean, type-check clean, production build succeeded, rendered at 375 px and 1440 px with no horizontal overflow |
| Same-origin `/api` proxy Next.js → Express | `curl localhost:3000/api/v1/health` returned 200 with live data |
| Dockerfiles (3), `docker-compose.yml`, GitHub Actions CI | `docker compose config` valid. **Containers not yet built or run** (no Docker daemon in the build environment) |

## Test results (latest run, 2026-12-17)

- Backend: 10 passed, 0 failed (Vitest, against PostgreSQL 16.16 + PostGIS 3.4.2)
- AI service: 4 passed, 0 failed (Pytest)
- Frontend: lint 0 problems, `tsc` 0 errors, `next build` succeeded

## Not yet verified on Shreya's Mac

- `scripts/check-environment.sh` output
- `docker compose up` (database container and full stack)
- GitHub Actions run (nothing pushed; pushing needs Shreya's approval)

## Database migrations

| File | Status |
|---|---|
| `0001_enable_postgis.sql` | Applied in the build environment's `bato_dev` and `bato_test` |

## API endpoints available

- `GET /api/v1/health` (Express)
- `GET /health`, `GET /api/v1/ping` (FastAPI, internal)

## Key dependencies

Backend: express 5.3, pg 8.23, zod 4.6, helmet 9, cors 2.8, express-rate-limit 8.7, dotenv 18; dev: typescript 7, tsx, vitest 5, supertest 7.
Frontend: next 16.5.3, react 19.3, tailwindcss 4.3, @fontsource-variable/* fonts.
AI service: fastapi 0.168.1, uvicorn 0.58, pydantic 2.14, pydantic-settings 2.16; dev: pytest 9.2, httpx 0.29.

## Important architectural decisions

1. **Express is the only gateway** to PostgreSQL and to FastAPI; the browser never calls FastAPI.
2. **Same-origin proxy** (Next.js rewrites `/api/*`) to simplify secure cookies across Vercel/Render.
3. **Raw parameterized SQL + numbered migrations**, no ORM, so the routing SQL stays visible and teachable.
4. **AI service is optional at runtime**: failures give `degraded`, never break search.
5. **Self-hosted fonts** via Fontsource instead of Google Fonts (offline/PWA friendly, no third-party request).
6. **Unified users table with roles** (planned) rather than separate admin tables.

## Known issues

- Logo is a first version; refined in Phase 5.
- Next.js 16 template enables `cacheComponents`; data fetching patterns must respect it.

## Data limitations

No transportation data exists yet. Nothing real has been fabricated.

## Required external services (later)

Hosting accounts (Vercel, Render or alternatives) — to be decided with cost check in Phase 15.

## Next step

**Phase 2:** migrations for `vehicle_types`, `stops`, `stop_aliases`, `routes`,
`route_stops` with constraints and indexes; clearly labeled demonstration seed
data; ER diagram; schema documentation.
