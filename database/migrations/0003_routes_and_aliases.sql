-- 0003_routes_and_aliases.sql
-- Phase 2, part 2: other names for stops, routes, and the ordered stops of each route.

-- ---------------------------------------------------------------------------
-- stop_aliases: other names and spellings people use for a stop.
-- ---------------------------------------------------------------------------
CREATE TABLE stop_aliases (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  stop_id          BIGINT NOT NULL REFERENCES stops (id) ON DELETE CASCADE,
  alias            TEXT NOT NULL CHECK (length(trim(alias)) BETWEEN 1 AND 120),
  -- Computed by PostgreSQL, so it can never disagree with alias:
  -- lower case, no outer spaces, and single spaces between words.
  normalized_alias TEXT GENERATED ALWAYS AS
                   (lower(regexp_replace(trim(alias), '\s+', ' ', 'g'))) STORED,
  -- en = English, ne = Nepali (Devanagari), ne-Latn = Romanized Nepali
  language         TEXT NOT NULL CHECK (language IN ('en', 'ne', 'ne-Latn')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- One stop cannot list the same alias twice, but two stops may share one.
  CONSTRAINT stop_aliases_unique_per_stop UNIQUE (stop_id, normalized_alias)
);

CREATE INDEX stop_aliases_trgm_idx ON stop_aliases USING GIN (normalized_alias gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- routes: one row per DIRECTION of travel. The return trip is another row,
-- because return buses often use different roads or stops.
-- ---------------------------------------------------------------------------
CREATE TABLE routes (
  id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  route_name          TEXT NOT NULL CHECK (length(trim(route_name)) BETWEEN 2 AND 160),
  -- Optional: many valley routes have no official number. Not unique, because
  -- both directions of a route normally share one code.
  route_code          TEXT CHECK (route_code IS NULL OR length(trim(route_code)) BETWEEN 1 AND 20),
  vehicle_type_id     SMALLINT NOT NULL REFERENCES vehicle_types (id),
  direction_label     TEXT NOT NULL CHECK (length(trim(direction_label)) BETWEEN 2 AND 160),
  -- UNIQUE: a route can be the reverse of at most one other route.
  reverse_route_id    BIGINT UNIQUE REFERENCES routes (id) ON DELETE SET NULL,
  is_active           BOOLEAN NOT NULL DEFAULT true,
  verification_status TEXT NOT NULL DEFAULT 'unverified'
                      CHECK (verification_status IN ('demo', 'unverified', 'community', 'verified')),
  last_verified_at    TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT routes_verified_has_date
    CHECK (verification_status <> 'verified' OR last_verified_at IS NOT NULL),
  CONSTRAINT routes_not_own_reverse CHECK (reverse_route_id <> id)
);

CREATE TRIGGER routes_set_updated_at
  BEFORE UPDATE ON routes
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX routes_vehicle_type_idx ON routes (vehicle_type_id);
CREATE INDEX routes_status_idx ON routes (verification_status) WHERE is_active;

-- ---------------------------------------------------------------------------
-- route_stops: which stops a route visits, and in what order.
-- You can ride from X to Y only if X.stop_order < Y.stop_order.
-- ---------------------------------------------------------------------------
CREATE TABLE route_stops (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Deleting a route removes its stop list ...
  route_id   BIGINT NOT NULL REFERENCES routes (id) ON DELETE CASCADE,
  -- ... but a stop still used by a route cannot be deleted (set is_active = false).
  stop_id    BIGINT NOT NULL REFERENCES stops (id) ON DELETE RESTRICT,
  -- Gaps are fine (1, 2, 5, 9): only the order matters.
  stop_order INTEGER NOT NULL CHECK (stop_order > 0),

  -- Deliberately NOT unique on (route_id, stop_id): circular routes visit a
  -- stop twice. This constraint's index also serves "stops of route R in order".
  CONSTRAINT route_stops_unique_order UNIQUE (route_id, stop_order)
);

-- The main routing lookup: "which routes serve stop S, and at what position?"
CREATE INDEX route_stops_stop_idx ON route_stops (stop_id, route_id, stop_order);
