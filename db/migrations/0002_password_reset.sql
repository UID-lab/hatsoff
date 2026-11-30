-- 0002_password_reset.sql
-- "Forgot your password?" for the admin portal.
--
-- A reset link carries a random token. Only its SHA-256 hash is stored here, so the
-- database alone can't be used to reset anyone's password. Each user has at most one
-- valid link: asking again replaces it, using it (or changing the password any other
-- way) clears it, and it stops working after 60 minutes.
-- hatsoff_admin can already read and update admin_users (0001), so no new grants.

ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS password_reset_hash TEXT;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS password_reset_expires_at TIMESTAMPTZ;
-- When the last link was emailed: at most one email per minute per user.
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS password_reset_sent_at TIMESTAMPTZ;

COMMENT ON COLUMN admin_users.password_reset_hash IS 'SHA-256 of the token in the current password-reset link (NULL = none)';
COMMENT ON COLUMN admin_users.password_reset_expires_at IS 'The reset link stops working at this time';
COMMENT ON COLUMN admin_users.password_reset_sent_at IS 'When the last reset email was sent (limits emails to one per minute)';
