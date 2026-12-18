-- 0005_suggestions.sql
-- Phase 4: reports and corrections sent in by logged-in users.
--
-- A suggestion is only a message for an admin to review. Saving one never
-- changes stops or routes.
CREATE TABLE suggestions (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id       BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  type          TEXT NOT NULL CHECK (type IN
                ('missing_stop', 'missing_route', 'wrong_stop', 'wrong_route', 'other')),
  message       TEXT NOT NULL CHECK (length(trim(message)) BETWEEN 10 AND 2000),
  -- The stop or route a correction is about. The API requires it, but it
  -- becomes NULL if that stop or route is deleted later.
  stop_id       BIGINT REFERENCES stops (id) ON DELETE SET NULL,
  route_id      BIGINT REFERENCES routes (id) ON DELETE SET NULL,
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  -- Filled in by the admin review (Phase 6). The note is shown to the sender.
  reviewer_note TEXT CHECK (length(reviewer_note) <= 1000),
  reviewed_by   BIGINT REFERENCES users (id) ON DELETE SET NULL,
  reviewed_at   TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT suggestions_stop_matches_type  CHECK (stop_id  IS NULL OR type = 'wrong_stop'),
  CONSTRAINT suggestions_route_matches_type CHECK (route_id IS NULL OR type = 'wrong_route'),
  -- Reviewed suggestions have a review date; pending ones do not.
  CONSTRAINT suggestions_review_has_date    CHECK ((status = 'pending') = (reviewed_at IS NULL))
);

-- "My suggestions", newest first.
CREATE INDEX suggestions_user_idx ON suggestions (user_id, created_at DESC);
-- The admin review queue, oldest first.
CREATE INDEX suggestions_pending_idx ON suggestions (created_at) WHERE status = 'pending';
-- Let PostgreSQL find affected rows quickly when a stop or route is deleted.
CREATE INDEX suggestions_stop_idx ON suggestions (stop_id) WHERE stop_id IS NOT NULL;
CREATE INDEX suggestions_route_idx ON suggestions (route_id) WHERE route_id IS NOT NULL;
