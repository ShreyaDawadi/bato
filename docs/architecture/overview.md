# Bato — System Architecture

This document explains how Bato's parts fit together. It grows with the project;
diagrams for later features (authentication, routing, AI and ML pipelines) are
added in the phase that builds them.

## 1. The big picture

Bato has four running pieces and one source of truth:

| Component | Technology | Responsibility |
|---|---|---|
| **Frontend** | Next.js (App Router), React, TypeScript, Tailwind CSS | Everything the user sees and touches. Never talks to the database directly. |
| **Main backend** | Node.js, Express 5, TypeScript | The coordinator: validates requests, runs route search, handles accounts and moderation, calls the AI service. |
| **Database** | PostgreSQL 16 + PostGIS 3 | The **authoritative** store of stops, routes, users, suggestions and observations. |
| **AI service** | Python, FastAPI | Language understanding, fuzzy location matching, recommendation scoring, travel-time prediction. Optional: Bato works without it. |
| **Routing engine** | SQL (direct, one transfer) + TypeScript graph engine (multi-transfer) | Lives inside the backend; turns two stops into journeys. |

```mermaid
flowchart LR
    U([User's browser]) -->|HTTPS| FE[Next.js frontend]
    FE -->|/api/* same-origin proxy| BE[Express API]
    BE -->|parameterized SQL| DB[(PostgreSQL + PostGIS)]
    BE -->|internal HTTP + shared key| AI[FastAPI AI service]
    AI -. never queries transport facts .-> X[ ]
    style X display:none
```

## 2. Why two backends (Express *and* FastAPI)?

- **Express** is excellent for a web API: huge ecosystem, the same language
  (TypeScript) as the frontend, and mature libraries for sessions and security.
- **Python** is where the NLP and machine-learning tools live (scikit-learn,
  RapidFuzz, pandas). FastAPI exposes them over HTTP with automatic validation.

Keeping them separate means a crash or slowdown in the AI service cannot take
route search down. Express calls FastAPI with a short timeout and falls back
gracefully — the health endpoint already reports this as `degraded`, not `down`.

## 3. How a request flows (current, Phase 1)

```mermaid
sequenceDiagram
    participant B as Browser
    participant N as Next.js (port 3000)
    participant E as Express (port 4000)
    participant P as PostgreSQL
    participant F as FastAPI (port 8000)
    B->>N: GET /api/v1/health
    N->>E: forwards (rewrite in next.config.ts)
    par
        E->>P: SELECT server_version, postgis version
        P-->>E: 16.x, 3.4.x
    and
        E->>F: GET /health (X-Internal-Api-Key, 3 s timeout)
        F-->>E: {"status":"ok"}
    end
    E-->>N: {"status":"ok", services: {...}}
    N-->>B: same JSON
```

The general pattern every future feature follows:

1. User acts in the Next.js UI.
2. The browser calls `/api/v1/...` on the **same origin**.
3. Next.js forwards it to Express.
4. Express validates the input with Zod.
5. Express queries PostgreSQL (and, for language or prediction tasks, FastAPI).
6. Express builds a structured JSON response from **verified database records**.
7. Next.js renders it.

## 4. Same-origin API proxy

In production the frontend (Vercel) and backend (Render) live on different
domains. Cross-domain cookies are fragile, so the browser only ever talks to
the frontend's domain and Next.js forwards `/api/*` to Express. Session
cookies can then be `HttpOnly`, `Secure` and `SameSite=Lax` without CORS tricks.

## 5. Deployment architecture (planned, Phase 15)

```mermaid
flowchart LR
    U([Users]) --> V[Vercel: Next.js]
    V -->|/api/* rewrite| R1[Render: Express API]
    R1 --> R3[(Managed PostgreSQL + PostGIS)]
    R1 -->|private key| R2[Render: FastAPI]
```

Hosting choices, PostGIS availability and pricing will be re-verified at
deployment time; nothing will be purchased or published without approval.

## 6. Key rules the architecture enforces

- PostgreSQL is the only source of transportation facts. The AI may *interpret*
  a question but never invents stops, routes, fares or durations.
- All SQL is parameterized. No model output is ever executed as SQL.
- Secrets live only in server-side environment variables; `.env` files are git-ignored.
- Every external call (AI service) has a timeout and a fallback.
