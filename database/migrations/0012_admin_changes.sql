-- 0012_admin_changes.sql
-- Who changed which stop, route, suggestion or role, and when.
--
-- Rows are only ever added. "before" and "after" are the item as an admin saw
-- it: a new item has no "before". admin_id is NULL for changes made with the
-- command line, and becomes NULL when the admin deletes their account;
-- admin_name keeps the name either way.
CREATE TABLE admin_changes (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id   BIGINT REFERENCES users (id) ON DELETE SET NULL,
  admin_name TEXT NOT NULL CHECK (length(trim(admin_name)) BETWEEN 1 AND 80),
  subject    TEXT NOT NULL,
  subject_id BIGINT NOT NULL,
  action     TEXT NOT NULL,
  before     JSONB,
  after      JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT admin_changes_action CHECK (
    (subject IN ('stop', 'route') AND action IN ('created', 'changed'))
    OR (subject = 'suggestion' AND action IN ('approved', 'rejected'))
    OR (subject = 'user' AND action IN ('made_admin', 'removed_admin'))
  ),
  CONSTRAINT admin_changes_before CHECK ((action = 'created') = (before IS NULL))
);

-- The history of one item, and the latest changes of all.
CREATE INDEX admin_changes_subject_idx ON admin_changes (subject, subject_id, created_at DESC, id DESC);
CREATE INDEX admin_changes_time_idx ON admin_changes (created_at DESC, id DESC);
CREATE INDEX admin_changes_admin_idx ON admin_changes (admin_id);
