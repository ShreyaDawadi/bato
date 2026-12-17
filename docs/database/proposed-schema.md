# Proposed Database Design (draft for Phase 2)

This is the **plan** for Phase 2. No transportation tables exist yet; the only
migration applied so far is `0001_enable_postgis.sql`. Each table will be
created by a numbered migration in `database/migrations/` and explained in
`docs/database/schema.md` when it is implemented.

## Core transportation model

```mermaid
erDiagram
    VEHICLE_TYPES ||--o{ ROUTES : "operates"
    ROUTES ||--o{ ROUTE_STOPS : "has ordered"
    STOPS ||--o{ ROUTE_STOPS : "appears in"
    STOPS ||--o{ STOP_ALIASES : "is also called"
    ROUTES |o--o| ROUTES : "reverse_route_id"
    STOPS ||--o{ WALKING_CONNECTIONS : "from / to"
    ROUTES ||--o| ROUTE_GEOMETRIES : "drawn as"
    FARE_RULES ||--o{ FARE_BRACKETS : "contains"
    VEHICLE_TYPES ||--o{ FARE_RULES : "priced by"

    STOPS {
        bigint id PK
        text name
        text name_ne
        text area
        text municipality
        text landmark
        geography location "POINT, SRID 4326"
        boolean is_active
        text verification_status
        timestamptz last_verified_at
    }
    ROUTES {
        bigint id PK
        text route_name
        text route_code
        int vehicle_type_id FK
        text direction_label
        bigint reverse_route_id FK
        boolean is_active
        text verification_status
    }
    ROUTE_STOPS {
        bigint id PK
        bigint route_id FK
        bigint stop_id FK
        int stop_order "UNIQUE with route_id, > 0"
    }
    STOP_ALIASES {
        bigint id PK
        bigint stop_id FK
        text alias
        text normalized_alias
        text language
    }
```

### Why `route_stops` is the heart of routing

A route visits many stops, and a stop is served by many routes — a
**many-to-many** relationship. `route_stops` is the *junction table* that
records each (route, stop) pair **plus its position** (`stop_order`).

Because every route row is **one direction of travel**, direction is encoded
in `stop_order`: on a route, you can ride from stop *X* to stop *Y* only if
`X.stop_order < Y.stop_order`. That single comparison is what will stop Bato
from ever suggesting a bus going the wrong way.

Design decisions already taken:

- `UNIQUE (route_id, stop_order)` — not `UNIQUE (route_id, stop_id)` — so a stop
  may appear twice on circular or looping routes.
- `stop_order` need not be consecutive (1, 2, 5, 9 is valid); journey length is
  counted from actual rows, not by subtracting order numbers.
- Reverse directions are **separate route rows** linked by `reverse_route_id`,
  because return buses often use different roads or stops.
- Every public record carries `verification_status` and `last_verified_at`, so
  demonstration data can never be mistaken for verified data.

## Supporting tables (later phases)

Users and sessions (unified role-based model: `users.role` = `user` | `admin`),
`user_preferences`, `saved_journeys`, `favorite_locations`, `search_history`,
`suggestions`, `route_feedback`, `journey_observations`, `audit_logs`,
`analytics_events`, `model_versions`, `ai_query_feedback`.
