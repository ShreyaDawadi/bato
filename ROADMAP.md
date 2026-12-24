# Bato Roadmap

Items are ticked only after they are implemented **and** verified.

## Version 1 — Core public transportation system

### Phase 0 — Environment verification
- [x] Inspect development machine (macOS, Apple Silicon, existing projects)
- [x] Environment check script (`scripts/check-environment.sh`)
- [x] Run the check script on Shreya's Mac and resolve missing tools
- [x] Git repository initialized and first commit made (on the Mac, by Shreya)

### Phase 1 — Project initialization
- [x] Monorepo structure
- [x] Next.js + TypeScript + Tailwind CSS
- [x] Express + TypeScript with security middleware
- [x] FastAPI service with internal key protection
- [x] PostgreSQL + PostGIS + migration runner
- [x] Docker Compose and Dockerfiles (config validated)
- [x] Database container runs on Mac (all four containers together: checked by the end-to-end tests)
- [x] Service connectivity verified (frontend → API → DB/AI)
- [x] Environment templates
- [x] CI workflow file (first run pending push)

### Phase 2 — Database development
- [x] ER diagram (`docs/database/schema.md`)
- [x] Migrations: vehicle_types, stops, stop_aliases, routes, route_stops
- [x] Constraints and indexes
- [x] Demonstration seed data (clearly labeled)
- [x] Relationship verification tests
- [x] Schema documentation

### Phase 3 — Core routing engine
- [x] Direct route SQL
- [x] One-transfer SQL with self-joins and CTEs
- [x] Direction validation
- [x] Ordered journey details (JSON aggregation)
- [x] Routing test suite
- [x] EXPLAIN ANALYZE results documented

### Phase 4 — Backend development
- [x] Stop search and autocomplete API
- [x] Journey search API
- [x] Route list and route details API
- [x] Suggestions API
- [x] Authentication (sessions, Argon2id, CSRF)
- [x] Email verification and password reset (a real email service is connected in Phase 15)
- [x] OpenAPI documentation

### Phase 5 — UI/UX and frontend foundation
- [x] Design system and component library ([docs/design-system.md](docs/design-system.md))
- [x] Final branding: logo, icons and link preview image
- [x] Navigation (desktop + mobile)
- [x] Homepage with journey search and autocomplete
- [x] Results page with journey timelines

### Phase 6 — Core application completion
- [x] Sign-up, login and account pages
- [x] Explore routes and route details
- [x] Saved journeys (account) and recent searches (this browser only)
- [x] Community contributions: suggestion form and own suggestions (review is part of the admin dashboard)
- [x] Admin page to accept or reject suggestions, with a reply
- [x] Admin pages to add, change and hide stops
- [x] Admin pages to add, change and hide routes
- [x] End-to-end tests in a real browser (`e2e/`)

**Milestone: V1 complete**

## Version 2 — Advanced transportation system
- [ ] Phase 7 — Maps (done: nearby stops with PostGIS and geolocation, walking connections, routes and journeys on a map)
- [ ] Phase 8 — Graph routing (Dijkstra), multi-transfer, fares (done: journeys with up to three changes, found in rounds like RAPTOR; fares need real fare data first)
- [x] Phase 9 — Accounts, dashboard, favorites, preferences, English/Nepali, dark mode, PWA, offline saved journeys

**Milestone: V2 complete**

## Version 3 — Intelligent AI transportation system
- [ ] Phase 10 — NLP pipeline and Ask Bato (done: journey questions in English, Nepali and Romanized Nepali; which buses stop at a place; and where one route goes)
- [ ] Phase 11 — Travel-time prediction pipeline
- [ ] Phase 12 — Explainable recommendations (done: why a journey is listed first, and how the others differ; travel times and fares are not known yet)
- [ ] Phase 13 — Advanced analytics
- [ ] Phase 14 — Quality assurance
- [ ] Phase 15 — DevOps and deployment preparation

**Milestone: V3 implementation complete**
