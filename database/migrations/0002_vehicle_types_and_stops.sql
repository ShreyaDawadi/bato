-- 0002_vehicle_types_and_stops.sql
-- Phase 2, part 1: the kinds of vehicles, and the physical bus stops.

-- pg_trgm lets PostgreSQL find text that is *similar*, not just equal.
-- We use it for fast "search as you type" on stop names (e.g. "kote" → Koteshwor).
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------------------------------------------------------------------------
-- A reusable trigger function: whenever a row is UPDATEd, set updated_at = now().
-- Any table with an updated_at column can attach it.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------------
-- vehicle_types: a small lookup table (bus, microbus, ...).
-- Routes will point to it, so a vehicle type is spelled one way everywhere.
-- ---------------------------------------------------------------------------
CREATE TABLE vehicle_types (
  id         SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code       TEXT NOT NULL UNIQUE CHECK (code ~ '^[a-z_]+$'),
  name_en    TEXT NOT NULL,
  name_ne    TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- General vehicle categories seen in Kathmandu Valley. These are categories,
-- not route facts; fares and routes are never stored here.
INSERT INTO vehicle_types (code, name_en, name_ne) VALUES
  ('bus',      'Bus',          'बस'),
  ('minibus',  'Minibus',      'मिनीबस'),
  ('microbus', 'Microbus',     'माइक्रोबस'),
  ('tempo',    'Safa Tempo',   'सफा टेम्पो');

-- ---------------------------------------------------------------------------
-- stops: one row per physical place where passengers board or leave.
-- ---------------------------------------------------------------------------
CREATE TABLE stops (
  id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name                TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 120),
  name_ne             TEXT CHECK (name_ne IS NULL OR length(trim(name_ne)) BETWEEN 1 AND 120),
  area                TEXT,
  municipality        TEXT,
  landmark            TEXT,
  -- geography(Point, 4326): a longitude/latitude point on the Earth.
  -- 4326 is the code for the GPS coordinate system (WGS 84).
  -- NULL is allowed because a stop may be known before its exact position is verified.
  location            GEOGRAPHY(POINT, 4326),
  is_active           BOOLEAN NOT NULL DEFAULT true,
  -- demo        = invented for development, never shown as real
  -- unverified  = not yet checked
  -- community   = reported by users, not yet confirmed by an admin
  -- verified    = confirmed, with a date in last_verified_at
  verification_status TEXT NOT NULL DEFAULT 'unverified'
                      CHECK (verification_status IN ('demo', 'unverified', 'community', 'verified')),
  last_verified_at    TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- A "verified" stop must say when it was verified.
  CONSTRAINT stops_verified_has_date
    CHECK (verification_status <> 'verified' OR last_verified_at IS NOT NULL),
  -- Kathmandu Valley lies roughly between 85.1–85.6 °E and 27.5–27.9 °N.
  -- This catches swapped or mistyped coordinates (e.g. latitude and longitude reversed).
  CONSTRAINT stops_location_in_valley
    CHECK (location IS NULL OR (
      ST_X(location::geometry) BETWEEN 85.1 AND 85.6 AND
      ST_Y(location::geometry) BETWEEN 27.5 AND 27.9
    ))
);

-- Note: there is deliberately NO unique constraint on name.
-- Two different physical stops can share a name (e.g. both sides of a road),
-- and we must never merge distinct stops just because their names match.

CREATE TRIGGER stops_set_updated_at
  BEFORE UPDATE ON stops
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Indexes: built for the queries Bato will actually run.
-- 1. Autocomplete: "find stops whose name contains what the user typed".
CREATE INDEX stops_name_trgm_idx ON stops USING GIN (lower(name) gin_trgm_ops);
-- 2. Nearby stops: GiST is the index type for geographic "within X metres" searches.
CREATE INDEX stops_location_gist_idx ON stops USING GIST (location);
-- 3. Admin lists filtered by status (only active stops are public).
CREATE INDEX stops_status_idx ON stops (verification_status) WHERE is_active;
