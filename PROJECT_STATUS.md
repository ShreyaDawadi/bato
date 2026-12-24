# Project Status

_Last updated: 2026-12-23_

## Overview

Bato (बाटो) — AI-powered public transportation platform for Kathmandu Valley.
One monorepo: Next.js frontend, Express API, FastAPI AI service, PostgreSQL + PostGIS.

## Current position

- **Target version:** V1 (Core public transportation system)
- **Current phase:** Version 1 is built. Checking the imported stops and routes, adding more routes, and putting it online are still to come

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
| Dockerfiles (3), `docker-compose.yml`, GitHub Actions CI | All four containers run together in the end-to-end tests, on the Mac and in GitHub Actions |
| Core tables: `vehicle_types`, `stops`, `stop_aliases`, `routes`, `route_stops` | 27 integration tests for constraints, deletes, ordering and demo data |
| Demonstration seed data and `npm run db:seed` | Loaded twice into `bato_dev`; no duplicates |
| Direct and one-transfer journey search (`findJourneys`) | 18 integration tests on the demo network; `EXPLAIN ANALYZE` in `docs/architecture/routing.md` |
| `GET /api/v1/stops` (autocomplete) and `GET /api/v1/journeys` | 31 HTTP tests, plus requests to the built server with demo data |
| `GET /api/v1/routes` and `GET /api/v1/routes/:id` | 15 HTTP tests, plus requests to the built server with demo data |
| Accounts: `register`, `login`, `logout`, `me` with Argon2id, hashed session tokens, CSRF check and login limits | 21 HTTP tests, plus a full login and logout through the Next.js proxy |
| `GET` and `POST /api/v1/suggestions` for logged-in users | 20 HTTP tests, plus a check through the Next.js proxy |
| OpenAPI 3.1 description and docs page (development only) | 7 tests: valid document, every endpoint covered, real answers match; page checked in a browser; hidden in production mode |
| Homepage search with stop picker, `/journeys` results with timelines, `/status`, header and footer | Checked in Microsoft Edge with a script: mouse, keyboard, Nepali text, errors, back button, 375 px and 1280 px |
| `/register`, `/login` and `/account` pages | Checked in Microsoft Edge with a script against the production image: errors, wrong password, reload, logout, double click, 375 px |
| Frontend Docker image starts and serves pages | It used to crash because the server could not read `public/icons`; fixed in `frontend/Dockerfile` |
| `/suggestions` page, and "Report a mistake" links in journey results | Checked in Microsoft Edge with a script against the production image: sending, errors, review result, paging, safe return after login, 375 px |
| `/admin` page and `/api/v1/admin/suggestions` for reviewing suggestions | 10 HTTP tests (access, two decisions at once, replies) and 20 checks in Microsoft Edge |
| `/routes` list with search and vehicle filter, `/routes/[id]` with the stops in order | 32 checks in Microsoft Edge against the production image: filters in the URL, circular and return routes, unknown ids, errors, paging, 375 px and 320 px |
| `/admin/stops` pages and `/api/v1/admin/stops` for adding, changing and hiding stops | 12 HTTP tests (access, two edits at once, repeated names, dates of checks) and 32 checks in Microsoft Edge |
| `/admin/routes` pages and `/api/v1/admin/routes` for adding, changing and hiding routes | 14 HTTP tests (access, stop order, return links, simultaneous edits) and 35 checks in Microsoft Edge |
| Saved journeys (`/api/v1/saved-journeys`, homepage and results) and recent searches | 5 HTTP tests (users kept apart, limit, hidden stops), and checked in Microsoft Edge with a script against the production image |
| Email confirmation and password reset, with pages and emails | 13 HTTP tests (links work once and expire, two requests at once, limits, nothing revealed), and browser tests that open the links from real emails in a local mailbox |
| 507 stops and 29 routes from OpenStreetMap: 10 with both directions mapped, 17 with a guessed return trip, 1 without a return trip and 1 circular, 56 in all (`npm run db:import:osm`), marked "Not verified", with the credit on every page. Built again from a download with `npm --prefix backend run db:build:osm` | 7 integration tests with the real files (return links, repeated import, names, start and end of three routes), 11 unit tests for the builder; not checked on the road |
| Limits per visitor behind the website (`frontend/src/proxy.ts`, `visitorAddress.ts`) | 4 HTTP tests (separate visitors, invented addresses, IPv6) and a browser-stack test through the website; not yet tried on a real host |
| Ready for hosting: `render.yaml`, `/health/live`, `npm run db:backup` and `db:restore`, [docs/deployment.md](docs/deployment.md) | HTTP tests; a real backup restored into an empty database and compared; not yet tried on the real services |
| Stops near you on the homepage, and `POST /api/v1/stops/nearby` | 4 HTTP tests, and browser tests with a simulated location, at 320 px, without permission and with a failed request; not tried on a real phone |
| Journeys with two or three changes (`routingGraph.ts`), only when shorter than all with fewer changes | 6 routing tests (chains, walks between buses, inactive stops and routes, no route twice, no pointless change) and a browser test; 75 ms in the worst case on a generated network of 2,000 stops and 400 routes |
| Dark colors that follow the device, and a "Colors" choice in the footer | 2 browser tests (choice kept after reload and applied before the page is drawn; contrast of 5 pages in dark colors); checked that the early script causes no React warning |
| Installable app, and saved or opened journeys without a connection (`public/sw.js`) | A browser test in Edge and WebKit: offline reload, saved journey opened offline, offline page, copies deleted at logout; not tried on a real phone or after installing |
| Every page except admin in Nepali at `/ne/...`, with a switch in the footer (`frontend/src/i18n`) | 6 browser tests in Edge and WebKit: switching and back, links that stay Nepali, a journey with Nepali stop names and Devanagari digits, Nepali names in the route list, Nepali dates, form errors, `/en` addresses, admin in English, accessibility at 375 px; the Nepali text is not yet checked by a native speaker |
| Favorite places (`/api/v1/places`): home, work and named stops on the account page, one tap away in the journey search | 6 HTTP tests (one home, two saves at once, limit of 20, users kept apart, hidden and deleted stops) and 2 browser tests (both languages, errors, 375 px, accessibility) |
| Account dashboard with preferences: language of emails (set from the sign-up page) and longest walk (`PATCH /api/v1/auth/me`, `maxWalk` in the journey search) | 2 HTTP tests for preferences, 2 for emails in Nepali, 1 routing test for shorter walks; 3 browser tests (results change, kept after reload, Nepali sign-up email from the real mailbox, accessibility at 375 px in both languages, failed change) |
| Account security: change password (other devices logged out), log out other devices, change email (confirmed again, old address told, old links dead), delete account with all its data; each needs the password, 10 wrong ones per 15 minutes | 7 HTTP tests, spec checks for every answer, a guard that every endpoint needs a login or is on a public list (and that only admins reach admin endpoints); 4 browser tests (other device logged out, new email confirmed through the real mailbox, deletion, accessibility at 375 px in both languages) |
| Record of admin changes (`/admin/changes` page, a History section on each stop and route page, `GET /api/v1/admin/changes`) and `npm run user:role` to make or remove admins | 7 HTTP tests (what changed, no entry for an empty or refused save, the other route of a return link, reviews, roles from the command line, deleted admins keep their name, pages and access) and spec checks; 2 browser tests (history after a save, filters, links, only admins) and accessibility |
| Ask Bato on the homepage (`POST /api/v1/ask`, `ai-service/app/nlp`): a journey question in English, Nepali or Romanized Nepali becomes two stops, with a choice when a name is not clear. "Which buses stop at Kalanki?" opens the routes of that stop (`/routes?stop=`), and "where does the Sajha bus from Lagankhel go?" opens that route | 76 Pytest tests (64 questions, spellings, access), 11 HTTP tests with a stand-in AI service (nearby and distant stops with one name, closed stops, AI service down, routes of a stop, one route), 7 browser tests through the real AI service (one on a slow connection), accessibility at 375 px; tried with about 35 questions on the imported stops, not with real users |
| Reasons in the list of journeys (`frontend/src/components/journey/why.ts`): how it is sorted, why the first one is first, and how the others differ in changes, stops and walking | 2 browser tests with invented numbers (more, fewer, the same, one journey, on foot, 320 px, Nepali) and the accessibility checks |
| Walks of up to 500 m to, between and from the buses in the journey search | 8 routing tests, and a browser test at 320 px; distances are straight lines, not checked on the ground |
| Map on each route page, and "Show on a map" for each journey (Leaflet, OpenStreetMap) | 3 browser tests (direction, change of bus, 320 px, unknown positions, names with HTML) and the accessibility checks; lines are straight, not along the road; not tried on a real phone |

## Test results

- Backend: 291 passed, 0 failed (Vitest, 2026-12-24)
- End to end: 91 passed in Microsoft Edge (2026-12-24); GitHub runs them in Chromium and WebKit before `main` changes. An older WebKit test, "after login you go back…", once failed when the form was filled before the page was ready; see [docs/testing.md](docs/testing.md)
- AI service: 80 passed, 0 failed (Pytest, 2026-12-24)
- Frontend (2026-12-24): lint 0 problems, `tsc` 0 errors, `next build` succeeded

## Verified on Shreya's Mac (2026-12-18)

- `scripts/check-environment.sh`: all required tools present (Node 24.15, Python 3.13.5, Git 2.50.1); Docker Desktop 29.10.2 installed afterwards
- Database runs in Docker (`postgis/postgis:16-3.4`) on **host port 5433**, because a Homebrew PostgreSQL 17 already uses 5432 for other projects
- `npm run db:migrate`: applied `0001_enable_postgis.sql`; second run reported "up to date"
- Backend tests: 10 passed. AI service tests: 4 passed (1 library deprecation warning about httpx)
- All three dev servers running; http://localhost:3000 shows all five services green (PostgreSQL 16.4, PostGIS 3.4.3, AI service 38 ms)
- First commit made by Shreya: `feat: initialize Bato monorepo`

## Still to verify

- The website on a real iPhone and in Firefox: the end-to-end tests use Chromium and
  WebKit (the engine of Safari) on a computer
- That link previews find their image once online: Next.js takes the address from Vercel,
  but another host needs `metadataBase` in `frontend/src/app/[lang]/layout.tsx`
- The Nepali text, by a native speaker: it was written without one. This includes the emails
  in `backend/src/services/emailText.ts`

## Database migrations

| File | Status |
|---|---|
| `0001_enable_postgis.sql` | Applied to `bato_dev` and `bato_test` |
| `0002_vehicle_types_and_stops.sql` | Applied to `bato_dev` and `bato_test` |
| `0003_routes_and_aliases.sql` | Applied to `bato_dev` and `bato_test` |
| `0004_users_and_sessions.sql` | Applied to `bato_dev` and `bato_test` |
| `0005_suggestions.sql` | Applied to `bato_dev` and `bato_test` |
| `0006_saved_journeys.sql` | Applied to `bato_dev` and `bato_test` |
| `0007_email_verification_and_reset.sql` | Applied to `bato_dev` and `bato_test` |
| `0008_openstreetmap_source.sql` | Applied to `bato_dev` and `bato_test` |
| `0009_guessed_return_routes.sql` | Applied to `bato_dev` and `bato_test` |
| `0010_favorite_places.sql` | Applied to `bato_dev` and `bato_test` |
| `0011_user_preferences.sql` | Applied to `bato_dev` and `bato_test` |
| `0012_admin_changes.sql` | Applied to `bato_dev` and `bato_test` |

## API endpoints available

- `GET /api/v1/health`, `GET /api/v1/health/live`, `GET /api/v1/stops`, `POST /api/v1/stops/nearby`, `POST /api/v1/ask`, `GET /api/v1/journeys`, `GET /api/v1/routes`, `GET /api/v1/routes/:id` (Express)
- `POST /api/v1/auth/register`, `/login`, `/logout`, `/verify-email`, `/verify-email/resend`, `/forgot-password`, `/reset-password`, `GET /api/v1/auth/me` (Express)
- `GET /api/v1/suggestions`, `POST /api/v1/suggestions` (Express, login needed)
- `GET /api/v1/saved-journeys`, `PUT` and `DELETE /api/v1/saved-journeys/:fromStopId/:toStopId` (Express, login needed)
- `GET /api/v1/admin/suggestions`, `POST /api/v1/admin/suggestions/:id/review` (Express, admins only)
- `GET` and `POST /api/v1/admin/stops`, `GET` and `PUT /api/v1/admin/stops/:id` (Express, admins only)
- `GET` and `POST /api/v1/admin/routes`, `GET` and `PUT /api/v1/admin/routes/:id` (Express, admins only)
- `GET /api/v1/admin/changes` (Express, admins only)
- `GET /health`, `GET /api/v1/ping`, `POST /api/v1/understand` (FastAPI, internal)

## Key dependencies

Backend: express 5.3, argon2 0.45, pg 8.23, zod 4.6, helmet 9, cors 2.8, express-rate-limit 8.7, dotenv 18; dev: typescript 7, tsx, vitest 5, supertest 7.
Frontend: next 16.5.3, react 19.3, tailwindcss 4.3, @fontsource-variable/* fonts.
AI service: fastapi 0.168.1, uvicorn 0.58, pydantic 2.14, pydantic-settings 2.16, rapidfuzz 4.0; dev: pytest 9.2, httpx 0.29.

## Important architectural decisions

1. **Express is the only gateway** to PostgreSQL and to FastAPI; the browser never calls FastAPI.
2. **Same-origin proxy** (Next.js rewrites `/api/*`) to simplify secure cookies across Vercel/Render.
3. **Raw parameterized SQL + numbered migrations**, no ORM, so the routing SQL stays visible and teachable.
4. **AI service is optional at runtime**: failures give `degraded`, never break search.
5. **Self-hosted fonts** via Fontsource instead of Google Fonts (offline/PWA friendly, no third-party request).
6. **Unified users table with roles** (planned) rather than separate admin tables.

## Known issues

- The limits per visitor need `PROXY_SECRET` on both servers, and a host that sets
  `x-forwarded-for` itself (Vercel does). Check both with two connections after going online.
- The counters of the limits are in memory: a restart clears them, and several copies of
  the API would each count on their own.
- Sign-up reveals whether an email already has an account ("Forgot password" does not).
  Fixing that means not logging in directly after sign-up.
- Emails are sent straight away and not tried again: if the mail server is down, the
  person has to ask for another one.
- The `postgis/postgis` image is Intel-only, so it runs under emulation on Apple Silicon (works, slightly slower).
- Pytest shows a Starlette deprecation warning about `httpx` in the test client; harmless, to tidy later.
- Next.js 16 template enables `cacheComponents`; data fetching patterns must respect it.

- Map pictures come from OpenStreetMap's own servers. They are free but only meant for
  light use: choose a map provider before many people use Bato.

## Data limitations

The stops and routes from OpenStreetMap have not been checked on the road. The
invented ones are marked `demo`.

## Required external services

An email service that offers SMTP, with a domain of our own. Set `SMTP_URL`, `EMAIL_FROM`,
`APP_URL` and `PROXY_SECRET` (see `backend/.env.example`); in production the API does not start without them.

Accounts at Vercel, Render, Neon and Resend, and a domain: see [docs/deployment.md](docs/deployment.md).

## Next step

Check the imported routes, above all the 17 guessed return trips and the missing one from Purano Bus Park to Gothatar, and correct them through the admin pages, then add more routes: the imported data has not been checked on the road.
