-- 0007_email_verification_and_reset.sql
-- Phase 4: confirming an email address, and choosing a new password.

-- Empty until the person opens a link that was sent to the address.
ALTER TABLE users ADD COLUMN email_verified_at TIMESTAMPTZ;

-- ---------------------------------------------------------------------------
-- account_tokens: one row per link that was sent by email and not used yet.
-- As with sessions, only the hash of the token is stored, so someone who
-- reads this table still cannot use a link.
-- ---------------------------------------------------------------------------
CREATE TABLE account_tokens (
  token_hash BYTEA PRIMARY KEY CHECK (octet_length(token_hash) = 32),
  user_id    BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  purpose    TEXT NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL CHECK (expires_at > created_at)
);

CREATE INDEX account_tokens_user_idx ON account_tokens (user_id, purpose);
