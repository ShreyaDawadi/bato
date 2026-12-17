# Learning Log

## Session 1 — 2026-12-17 · Phases 0 and 1

### Topics introduced
- Monorepos — one repository, several apps (`frontend/`, `backend/`, `ai-service/`).
- How the frontend, API, database and AI service talk to each other.
- Environment variables and why `.env` is never committed.
- Express middleware pipeline.
- Connection pools.
- Database migrations.
- Health checks and graceful degradation.
- Unit vs integration tests.

Full notes: [docs/learning/01-foundations.md](docs/learning/01-foundations.md)

### Commands used
| Command | Directory | Purpose |
|---|---|---|
| `bash scripts/check-environment.sh` | repo root | Check installed tools |
| `docker compose up -d db` | repo root | Start PostgreSQL + PostGIS |
| `npm run db:migrate` | repo root | Apply SQL migrations |
| `npm run dev:backend` | repo root | Start Express with auto-reload |
| `npm test` | `backend/` | Run backend tests |
| `.venv/bin/python -m pytest -q` | `ai-service/` | Run AI service tests |
| `curl localhost:4000/api/v1/health` | anywhere | Call the health endpoint |

### Errors encountered and resolved
1. **Google Fonts blocked during `next build`** — the build machine had no
   access to fonts.googleapis.com. Fixed by self-hosting the fonts from npm
   (`@fontsource-variable/...`), which also helps offline use later.
2. **ESLint `react-hooks/set-state-in-effect`** — calling a function that
   sets state synchronously inside `useEffect` causes extra renders. Fixed by
   starting state as `loading` and only setting state inside the fetch's
   `.then()` callback; the Refresh button bumps an `attempt` counter that
   re-runs the effect.

### Practice exercises
1. Add an `environment` field (`NODE_ENV`) to the `/api/v1/health` response
   and a test that checks it. Files: `backend/src/services/healthService.ts`,
   `backend/tests/integration/health.test.ts`.
2. Stop the AI service and reload <http://localhost:3000>. Explain why the
   page shows "degraded" rather than an error.
3. Change `--primary` in `frontend/src/app/globals.css` and observe which
   elements change. Change it back.
