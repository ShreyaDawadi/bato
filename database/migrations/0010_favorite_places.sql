-- 0010_favorite_places.sql
-- Phase 9: stops a logged-in user often starts from or goes to, such as home.
--
-- Home and work have no name of their own: the website writes "Home" or "घर"
-- in the language of the page. Other places get the name the user chose.
CREATE TABLE favorite_places (
  user_id    BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  stop_id    BIGINT NOT NULL REFERENCES stops (id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  label      TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- A stop is one place per user. This key's index also serves "my places".
  PRIMARY KEY (user_id, stop_id),
  CONSTRAINT favorite_places_kind CHECK (kind IN ('home', 'work', 'other')),
  CONSTRAINT favorite_places_label CHECK (
    (kind = 'other') = (label IS NOT NULL) AND (label IS NULL OR char_length(label) BETWEEN 1 AND 40)
  )
);

-- One home and one work per user.
CREATE UNIQUE INDEX favorite_places_one_each ON favorite_places (user_id, kind) WHERE kind <> 'other';
-- Let PostgreSQL find affected rows quickly when a stop is deleted.
CREATE INDEX favorite_places_stop_idx ON favorite_places (stop_id);
