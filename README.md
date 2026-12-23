<p align="center">
  <img src="frontend/src/app/icon.svg" width="72" alt="Bato logo" />
</p>

<h1 align="center">Bato · बाटो</h1>
<p align="center"><em>Your smarter way around Kathmandu.</em></p>

> **Status: in development, not online yet.** Version 1 is built, with most of
> Version 2 and the first part of Version 3. The 30 routes come from
> OpenStreetMap and have not been checked on the road: Bato must not be used
> for real travel guidance until they have been verified.

Bato is an AI-powered public transportation platform for Kathmandu Valley
(Kathmandu, Lalitpur, Bhaktapur). Enter where you are and where you want to
go, and Bato explains which bus to take, where to board, where to change and
where to get off — in English or Nepali.

## Problem

Kathmandu Valley's buses and microbuses carry thousands of people every day,
but there is no single place that answers *"which bus goes from here to
there, and in which direction?"*. Newcomers, students and visitors depend on
asking conductors and passers-by. Bato aims to answer that question from a
verified, community-maintained database.

## Planned features

| Version | Highlights |
|---|---|
| **V1 — Core** | Stop autocomplete, direction-aware direct and one-transfer search in SQL, journey timelines, saved journeys, community suggestions, admin moderation |
| **V2 — Advanced** | Maps (Leaflet + PostGIS), nearby stops, multi-transfer graph routing (Dijkstra), accounts, verified fares, English/Nepali UI, dark mode, installable PWA |
| **V3 — Intelligent** | *Ask Bato* assistant for English, Nepali and Romanized Nepali; travel-time prediction pipeline; explainable recommendations |

See [ROADMAP.md](ROADMAP.md) for the full checklist and
[PROJECT_STATUS.md](PROJECT_STATUS.md) for what actually works today.

## Architecture

```mermaid
flowchart LR
    B([Browser]) --> F[Next.js frontend :3000]
    F -->|/api/* proxy| E[Express API :4000]
    E --> D[(PostgreSQL + PostGIS :5432)]
    E -->|internal key| A[FastAPI AI service :8000]
```

Details: [docs/architecture/overview.md](docs/architecture/overview.md).

## Technology

**Frontend** Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Leaflet  
**Backend** Node.js 22 · Express 5 · TypeScript · pg · Zod · Helmet  
**Database** PostgreSQL 16 · PostGIS 3.4 · raw SQL migrations  
**AI service** Python 3.13 · FastAPI · Pydantic · RapidFuzz  
**Testing** Vitest · Supertest · Pytest  
**DevOps** Docker Compose · GitHub Actions

## Repository layout

```
bato/
├── frontend/          Next.js web app (UI, pages, components)
├── backend/           Express API (routes → controllers → services → database)
├── ai-service/        FastAPI service for NLP and machine learning
├── database/
│   └── migrations/    Numbered SQL files that build the schema
├── infrastructure/    Docker helper files
├── scripts/           Developer scripts (environment check)
├── docs/              Architecture, database and learning notes
└── .github/workflows/ Continuous integration
```

## Getting started (macOS)

### 1. Check your tools

From the repository root:

```bash
bash scripts/check-environment.sh
```

You need **Node.js 22+**, **Python 3.11+**, **Git**, and either
**Docker Desktop** (recommended) or a local PostgreSQL with PostGIS.

### 2. Configure environment files

From the repository root:

```bash
cp backend/.env.example backend/.env
cp ai-service/.env.example ai-service/.env
cp frontend/.env.example frontend/.env.local
```

Put the same long random string in `AI_SERVICE_API_KEY` (backend) and
`INTERNAL_API_KEY` (ai-service). Generate one with `openssl rand -hex 24`.

### 3. Start the database

From the repository root:

```bash
docker compose up -d db mailbox
```

The database listens on port **5433** on your Mac (so it never clashes with
another PostgreSQL on the usual 5432). Docker Desktop must be open first.

### 4. Install dependencies

From the repository root:

```bash
npm run install:all
```

### 5. Apply migrations

From the repository root:

```bash
npm run db:migrate
```

Add the real stops and routes of Kathmandu Valley from OpenStreetMap, marked
"Not verified":

```bash
npm run db:import:osm
```

The automated tests use a small invented network instead. To try it by hand
(development only), run `npm run db:seed`; it is removed again with
`DELETE FROM routes WHERE verification_status = 'demo'` and the same for `stops`.

### 6. Run the three services (three Terminal tabs, all from the repository root)

```bash
npm run dev:ai         # FastAPI on http://localhost:8000
npm run dev:backend    # Express on http://localhost:4000
npm run dev:frontend   # Next.js on http://localhost:3000
```

Emails, such as the one after signing up, are not really sent. Read them at
<http://localhost:8025>.

Open <http://localhost:3000> to search for a journey, for example from Kalanki
to Kamal Binayak. <http://localhost:3000/status> should show every service with a
green dot.

**Alternative:** run everything in containers with `docker compose up --build`.

## Putting it online

See [docs/deployment.md](docs/deployment.md).

## Testing

From the repository root:

```bash
npm test              # backend (Vitest + Supertest) and AI service (Pytest)
npm run test:e2e      # the whole system in Docker, used through a real browser
npm run lint          # frontend ESLint
npm run typecheck     # TypeScript in backend, frontend and e2e
```

Backend tests use the separate `bato_test` database. The end-to-end tests need a
browser first: see [docs/testing.md](docs/testing.md).

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/health` | Status of the API, PostgreSQL, PostGIS and the AI service |
| GET | `/api/v1/stops?q=` | Stop autocomplete (English, Nepali, aliases) |
| GET | `/api/v1/journeys?from=&to=` | Journeys between two stops, with up to 3 changes |
| GET | `/api/v1/routes` | Route list with search, vehicle filter and paging |
| GET | `/api/v1/routes/:id` | One route with its ordered stops |
| POST | `/api/v1/auth/register`, `/login`, `/logout` | Accounts and sessions |
| GET | `/api/v1/auth/me` | The logged-in user |
| GET, POST | `/api/v1/suggestions` | Send a suggestion, or list your own (login needed) |
| GET, PUT, DELETE | `/api/v1/saved-journeys` | Your saved journeys (login needed) |
| GET, POST | `/api/v1/admin/suggestions` | Review suggestions (admins only) |
| GET, POST, PUT | `/api/v1/admin/stops` | Add and change stops (admins only) |
| GET, POST, PUT | `/api/v1/admin/routes` | Add and change routes (admins only) |
| GET | `/api/v1/admin/changes` | Who changed what, latest first (admins only) |

Details: [docs/api/endpoints.md](docs/api/endpoints.md). To try the API in the
browser, start the dev servers and open <http://localhost:3000/api/v1/docs>.

## Limitations

- The stops and routes come from OpenStreetMap and have not been checked on the
  road, so they are marked "Not verified". For 17 of the 30 routes the return
  trip is a guess, and for one it is not known.
- No fares: Bato has no verified fare data, and does not invent prices.
- No live bus tracking: Bato has no authorized vehicle-location feed.

## Author

**Shreya Dawadi** — Computer Engineering, Pokhara University, Nepal.
