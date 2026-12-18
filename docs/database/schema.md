# Database Schema

What exists in the database today (migrations 0001–0007). Tables that are only
planned are in [proposed-schema.md](proposed-schema.md).

## ER diagram

```mermaid
erDiagram
    VEHICLE_TYPES ||--o{ ROUTES : "operates"
    ROUTES ||--o{ ROUTE_STOPS : "has ordered"
    STOPS ||--o{ ROUTE_STOPS : "appears in"
    STOPS ||--o{ STOP_ALIASES : "is also called"
    ROUTES |o--o| ROUTES : "reverse_route_id"

    USERS ||--o{ SESSIONS : "is logged in by"

    USERS ||--o{ ACCOUNT_TOKENS : "is logged in by"
    USERS ||--o{ SUGGESTIONS : "sends"
    USERS ||--o{ SAVED_JOURNEYS : "saves"
    STOPS ||--o{ SAVED_JOURNEYS : "starts or ends"
    STOPS |o--o{ SUGGESTIONS : "is corrected by"
    ROUTES |o--o{ SUGGESTIONS : "is corrected by"

    VEHICLE_TYPES {
        smallint id PK
        text code UK
        text name_en
        text name_ne
        timestamptz created_at
    }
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
        text osm_ref UK "e.g. node/1234"
        timestamptz created_at
        timestamptz updated_at
    }
    STOP_ALIASES {
        bigint id PK
        bigint stop_id FK
        text alias
        text normalized_alias "generated"
        text language "en, ne, ne-Latn"
        timestamptz created_at
    }
    ROUTES {
        bigint id PK
        text route_name
        text route_code
        smallint vehicle_type_id FK
        text direction_label
        bigint reverse_route_id FK, UK
        boolean is_active
        text verification_status
        timestamptz last_verified_at
        text osm_ref UK "e.g. node/1234"
        timestamptz created_at
        timestamptz updated_at
    }
    ROUTE_STOPS {
        bigint id PK
        bigint route_id FK
        bigint stop_id FK
        int stop_order "unique per route, > 0"
    }
    USERS {
        bigint id PK
        text email UK "lower case"
        text display_name
        text password_hash "Argon2id"
        text role "user, admin"
        boolean is_active
        timestamptz email_verified_at
        timestamptz created_at
        timestamptz updated_at
    }
    SESSIONS {
        bytea token_hash PK "SHA-256 of the cookie"
        bigint user_id FK
        timestamptz created_at
        timestamptz expires_at
    }
    ACCOUNT_TOKENS {
        bytea token_hash PK "SHA-256 of the token in the link"
        bigint user_id FK
        text purpose "verify_email, reset_password"
        timestamptz created_at
        timestamptz expires_at
    }
    SAVED_JOURNEYS {
        bigint user_id PK, FK
        bigint from_stop_id PK, FK
        bigint to_stop_id PK, FK
        timestamptz created_at
    }
    SUGGESTIONS {
        bigint id PK
        bigint user_id FK
        text type
        text message
        bigint stop_id FK
        bigint route_id FK
        text status "pending, approved, rejected"
        text reviewer_note
        bigint reviewed_by FK
        timestamptz reviewed_at
        timestamptz created_at
    }
```

`schema_migrations` (which files have run) is managed by the migration runner.

## Tables and their main rules

| Table | One row is | Rules the database enforces |
|---|---|---|
| `vehicle_types` | a kind of vehicle | unique `code` |
| `stops` | one physical stop | location inside the valley; names may repeat |
| `stop_aliases` | another name for a stop | an alias appears once per stop; stops may share one |
| `routes` | **one direction** of a route | cannot be its own reverse; reverse of at most one route |
| `route_stops` | one stop at one position on a route | one stop per position; positions start at 1 and may have gaps |
| `users` | one account | unique lower-case email; only Argon2id hashes accepted |
| `sessions` | one logged-in browser | must expire after it was created |
| `account_tokens` | one unused link from an email | must expire after it was created |
| `saved_journeys` | two stops a user wants to search again | each journey once per user; two different stops |
| `suggestions` | one report from a user | a stop or route only with the matching type; a reviewed one has a date |

Stops and routes both have a `verification_status` (`demo`, `unverified`,
`community` or `verified`). `verified` requires `last_verified_at`.

## What happens on delete

| Deleting | Effect |
|---|---|
| a stop used by a route | refused; set `is_active = false` instead |
| any other stop | its aliases are deleted too |
| a route | its stop list is deleted; its reverse route stays, unlinked |
| a vehicle type used by a route | refused |
| a user | their sessions, email links, suggestions and saved journeys are deleted too |
| a stop in a saved journey | the saved journey is deleted too |
| a stop or route named in a suggestion | the suggestion stays, without the link |

## Making someone an admin

Sign-up always creates a normal user. Change the role directly in the database:

```sql
UPDATE users SET role = 'admin' WHERE email = 'you@example.com';
```

## Indexes

| Index | Purpose |
|---|---|
| `stops_name_trgm_idx`, `stop_aliases_trgm_idx` | search as you type |
| `stops_location_gist_idx` | nearby stops |
| `stops_status_idx`, `routes_status_idx` | filter active rows by status |
| `routes_vehicle_type_idx` | routes of a vehicle type |
| `route_stops_unique_order` | stops of a route, in order |
| `route_stops_stop_idx` | routes that serve a stop |
| `sessions_user_idx` | sessions of a user |
| `account_tokens_user_idx` | email links of a user |
| `saved_journeys_pkey` | a user's saved journeys |
| `saved_journeys_from_idx`, `saved_journeys_to_idx` | removing saved journeys when a stop is deleted |
| `suggestions_user_idx` | a user's suggestions, newest first |
| `suggestions_pending_idx` | the review queue |
| `suggestions_stop_idx`, `suggestions_route_idx` | clearing links when a stop or route is deleted |

## Not enforced by the database

- That `reverse_route_id` links point both ways. Code that links two routes
  must update both rows, as `adminRouteService.ts` does.
- That the same stop is not listed twice in a row on a route.

## Demonstration data

`npm run db:seed` loads 8 invented stops and 5 invented routes, all marked
`demo`. It can be run again safely: it replaces only demo rows, and it refuses
to run when `NODE_ENV` is `production`. The network is drawn at the top of
`database/seeds/development/0001_demo_network.sql`.

## Data from OpenStreetMap

`npm run db:import:osm` adds the stops and routes in
[`database/imports/openstreetmap`](../../database/imports/openstreetmap/README.md),
marked `unverified`. `osm_ref` says which map entry a row came from; rows entered
by hand have none, and `#reverse` at the end marks a guessed return trip. The website must credit OpenStreetMap while it shows this data,
and a published database that contains it must be shared under the same license.
