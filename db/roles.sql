-- =====================================================================
-- Optional, recommended for production: a read-only database user for the website.
--
-- The website only ever READS content, so it should not connect as the owner
-- account that can DROP tables. Run this once as the database owner / superuser,
-- then put the new user in the server's DATABASE_URL:
--   postgres://hatsoff_web:CHANGE_ME@host:5432/hatsoff
-- Keep the owner account (hatsoff) for db:setup and for editing content.
-- =====================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'hatsoff_web') THEN
    CREATE ROLE hatsoff_web LOGIN PASSWORD 'CHANGE_ME';
  END IF;
END $$;

GRANT CONNECT ON DATABASE hatsoff TO hatsoff_web;
GRANT USAGE ON SCHEMA public TO hatsoff_web;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO hatsoff_web;
-- Tables re-created later by db:setup get the same permission automatically:
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO hatsoff_web;
