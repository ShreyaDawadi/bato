-- 0001_enable_postgis.sql
-- Enables PostGIS, the extension that adds geographic types (geography,
-- geometry) and functions (ST_DWithin, ST_Distance) to PostgreSQL.
-- Bato uses it from Phase 2 onward for bus stop locations.
--
-- Note: creating an extension needs elevated rights. In Docker the
-- postgres user has them; on a hosted database, enable PostGIS from the
-- provider's dashboard first if this statement is refused.
CREATE EXTENSION IF NOT EXISTS postgis;

-- Sanity check: fail the migration loudly if PostGIS is not usable.
DO $$
BEGIN
  PERFORM postgis_full_version();
END $$;
