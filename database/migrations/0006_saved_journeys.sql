-- 0006_saved_journeys.sql
-- Phase 6: journeys a logged-in user wants to open again.
--
-- Only the two stops are saved, not the buses: the search runs again each
-- time, so a saved journey always shows the present routes.
CREATE TABLE saved_journeys (
  user_id      BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  from_stop_id BIGINT NOT NULL REFERENCES stops (id) ON DELETE CASCADE,
  to_stop_id   BIGINT NOT NULL REFERENCES stops (id) ON DELETE CASCADE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- A user saves each journey once. The way back is another journey.
  -- This key's index also serves "my saved journeys".
  PRIMARY KEY (user_id, from_stop_id, to_stop_id),
  CONSTRAINT saved_journeys_different_stops CHECK (from_stop_id <> to_stop_id)
);

-- Let PostgreSQL find affected rows quickly when a stop is deleted.
CREATE INDEX saved_journeys_from_idx ON saved_journeys (from_stop_id);
CREATE INDEX saved_journeys_to_idx ON saved_journeys (to_stop_id);
