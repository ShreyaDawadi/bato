-- 0004_users_and_sessions.sql
-- Phase 4: accounts and login sessions.

-- ---------------------------------------------------------------------------
-- users: one table for everyone; role decides what a person may do.
-- ---------------------------------------------------------------------------
CREATE TABLE users (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Always stored in lower case, so Ram@x.com and ram@x.com are one account.
  email         TEXT NOT NULL UNIQUE CHECK (email = lower(email) AND length(email) BETWEEN 3 AND 254),
  display_name  TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 80),
  -- An Argon2id hash. The password itself is never stored.
  password_hash TEXT NOT NULL CHECK (password_hash LIKE '$argon2id$%'),
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  is_active     BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER users_set_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- sessions: one row per logged-in browser.
-- The browser holds a random token; we store only its SHA-256 hash, so
-- someone who reads this table still cannot log in as anybody.
-- ---------------------------------------------------------------------------
CREATE TABLE sessions (
  token_hash BYTEA PRIMARY KEY CHECK (octet_length(token_hash) = 32),
  user_id    BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL CHECK (expires_at > created_at)
);

CREATE INDEX sessions_user_idx ON sessions (user_id);
