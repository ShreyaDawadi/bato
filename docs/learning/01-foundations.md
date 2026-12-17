# Learning Notes 01 — Foundations (Phases 0 and 1)

## 1. What we built and why

Before Bato can find a single bus route, four programs must be able to start,
find each other, and report problems clearly. Phase 1 builds that skeleton
and proves every connection works with a live **health check**.

```
Browser ──► Next.js :3000 ──/api/*──► Express :4000 ──► PostgreSQL+PostGIS :5432
                                             └────────► FastAPI :8000
```

## 2. Monorepo

A **monorepo** is a single Git repository that holds several applications.
Bato's frontend, backend and AI service change together (a new API field
needs a UI change), so one repository keeps them in sync and gives one history.
Each app still has its own dependencies (`package.json` or `requirements.txt`).

## 3. Environment variables

Some values differ between your laptop, the test database and production:
database passwords, URLs, secret keys. These live in **environment
variables**, loaded from a `.env` file during development.

- `.env` holds real values and is **git-ignored**.
- `.env.example` holds placeholders and **is committed**, so others know what to set.
- `backend/src/config/env.ts` validates every variable with **Zod** when the
  server starts. A typo in `DATABASE_URL` stops the server immediately with a
  clear message instead of failing on the first request.

## 4. Express middleware: the request pipeline

**Middleware** is a function that sees each request before your route does.
In `backend/src/app.ts` they run in this order:

| Middleware | What it does for Bato |
|---|---|
| `helmet()` | Adds security headers (e.g. `X-Content-Type-Options: nosniff`) |
| `cors()` | Lets only listed origins (our frontend) call the API from a browser |
| `rateLimit()` | Max 120 requests/minute per IP, which slows down abuse |
| `express.json({ limit: "100kb" })` | Parses JSON bodies; rejects huge ones (413) |
| `/api/v1` router | Our actual endpoints |
| `notFound` | JSON 404 for unknown paths |
| `errorHandler` | Turns any thrown error into a consistent JSON error |

Code is organized in layers, each with one job:

```
routes/       which URL → which controller
controllers/  read the request, send the response
services/     business logic (no Express objects here)
config/       env + database pool
```

## 5. Connection pool

Opening a PostgreSQL connection takes time (network handshake,
authentication). A **pool** (`backend/src/config/database.ts`) keeps up to 10
connections open and lends one to each query. It's a bit like a bus stand
with buses already waiting, so nobody has to wait for a bus to be built.

## 6. Parameterized SQL

```ts
pool.query("SELECT * FROM stops WHERE id = $1", [stopId]);
```

The value is sent **separately** from the SQL text, so input such as
`1; DROP TABLE stops` is treated as data, never as a command. Every query in
Bato will be written this way. This is how SQL injection is prevented.

## 7. Migrations

A **migration** is a numbered SQL file that changes the database structure.
`backend/src/db/migrate.ts`:

1. Creates `schema_migrations` to remember what already ran.
2. Runs each new file in filename order **inside a transaction**.
3. Records it.

A **transaction** (`BEGIN … COMMIT`) means all statements succeed together or
none do (`ROLLBACK`). A half-applied migration can never be left behind.

## 8. PostGIS

PostGIS adds geographic types to PostgreSQL. With `geography` points,
`ST_Distance` returns real distances in **meters** on the Earth's surface.
The integration test checks this with two Kathmandu-area points (just for
the calculation, not stop data) and expects a few kilometres.

## 9. Health checks and graceful degradation

`GET /api/v1/health` checks the database and the AI service **in parallel**
(`Promise.all`) and returns:

| Database | AI service | Overall | HTTP |
|---|---|---|---|
| ok | ok | `ok` | 200 |
| ok | down | `degraded` | 200 |
| down | any | `down` | 503 |

The AI call has a **timeout** (3 s). Route search must never wait forever for
an optional service.

## 10. Service-to-service authentication

FastAPI should only accept calls from Express. Express sends a shared secret
in the `X-Internal-Api-Key` header; FastAPI compares it with
`secrets.compare_digest` (constant-time, so response timing reveals nothing).
The browser never sees this key.

## 11. Same-origin proxy

`frontend/next.config.ts` rewrites `/api/*` to the Express server. The
browser thinks it's talking to one website. This avoids CORS complications
and will make login cookies simpler after deployment.

## 12. Testing

- **Unit test**: one function alone, no database or network.
- **Integration test**: several real parts together. Our backend tests start
  the real Express app (via Supertest, without opening a port) and hit a real
  `bato_test` database.
- `app.ts` builds the app and `server.ts` starts it. The split exists so tests
  can import the app without starting a server.

## Interview preparation

**Q: Why did you split the project into Express and FastAPI services?**
A: Express handles the web API in TypeScript, shared with the frontend, and owns
all database access. Python has the best NLP and ML libraries, so FastAPI hosts
those. The split isolates failures: if the AI service is down, the health check
reports `degraded` and route search still works, because Express calls it with
a timeout and has a fallback.

**Q: How do you prevent SQL injection?**
A: Every query is parameterized: values go to PostgreSQL separately from the SQL
text through the `pg` driver, so input can't change the query's structure. No
model or user output is ever concatenated into SQL.

**Q: What is a migration and why run each one in a transaction?**
A: A migration is a versioned schema change kept in Git. My runner records applied
files in `schema_migrations` and wraps each file in a transaction, so a failure
rolls back completely and the database is never left half-migrated.

**Q: Why validate environment variables at startup?**
A: To fail fast. A missing or malformed secret stops the process with a clear
message during deployment, rather than causing a confusing error for a user later.

**Q: How does your frontend reach your backend?**
A: Through a same-origin proxy. The browser calls `/api/v1/...` on the Next.js
domain, and Next.js rewrites it to Express. This avoids cross-origin cookie
problems between Vercel and Render.
