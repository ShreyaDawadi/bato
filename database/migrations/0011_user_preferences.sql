-- 0011_user_preferences.sql
-- Phase 9: what each user prefers.
--
-- language: of the emails Bato sends; set from the page someone signs up on.
--   Pages use the language of their address, not this.
-- max_walk_meters: the longest single walk in journey results, in a straight line.
ALTER TABLE users
  ADD COLUMN language        TEXT     NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ne')),
  ADD COLUMN max_walk_meters SMALLINT NOT NULL DEFAULT 500 CHECK (max_walk_meters BETWEEN 0 AND 500);
