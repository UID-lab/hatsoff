-- 0001_admin_portal.sql
-- Admin portal (/admin): people who can log in, and "who did it" in the change history.

-- ---------------------------------------------------------------------
-- Admin portal users. Passwords are stored as scrypt hashes, never in plain text.
--   role 'admin'  : everything, including managing admin users
--   role 'editor' : content, media and change history
-- Not recorded in change_history (it would copy password hashes); never deleted,
-- only deactivated (is_active = false).
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_users (
  id               SERIAL PRIMARY KEY,
  email            TEXT NOT NULL UNIQUE CHECK (email = lower(email) AND email ~ '^[^@[:space:]]+@[^@[:space:]]+$'),
  name             TEXT NOT NULL CHECK (length(trim(name)) > 0),
  role             TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('admin', 'editor')),
  password_hash    TEXT NOT NULL,
  session_version  INTEGER NOT NULL DEFAULT 1,   -- bumped to log the user out everywhere
  is_active        BOOLEAN NOT NULL DEFAULT true,
  last_login_at    TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS admin_users_updated_at ON admin_users;
CREATE TRIGGER admin_users_updated_at BEFORE UPDATE ON admin_users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
-- Change history: record the admin portal user (the database login is the
-- portal's own, so it can't tell people apart).
-- ---------------------------------------------------------------------
ALTER TABLE change_history ADD COLUMN IF NOT EXISTS app_user TEXT;

CREATE OR REPLACE FUNCTION record_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  pk      TEXT := TG_ARGV[0];
  old_j   JSONB;
  new_j   JSONB;
  changed TEXT[];
BEGIN
  IF current_setting('hatsoff.skip_history', true) = 'on' THEN
    RETURN NULL;
  END IF;
  IF TG_OP IN ('UPDATE', 'DELETE') THEN old_j := to_jsonb(OLD); END IF;
  IF TG_OP IN ('UPDATE', 'INSERT') THEN new_j := to_jsonb(NEW); END IF;
  IF TG_OP = 'UPDATE' THEN
    SELECT array_agg(n.key ORDER BY n.key) INTO changed
      FROM jsonb_each(new_j) n
     WHERE n.key <> 'updated_at' AND n.value IS DISTINCT FROM old_j -> n.key;
    IF changed IS NULL THEN
      RETURN NULL;  -- saved without any real change
    END IF;
  END IF;
  INSERT INTO change_history (table_name, key_column, row_key, action, changed_columns, old_row, new_row, note, app_user)
  VALUES (TG_TABLE_NAME, pk, COALESCE(new_j, old_j) ->> pk, TG_OP, changed, old_j, new_j,
          NULLIF(current_setting('hatsoff.change_note', true), ''),
          NULLIF(current_setting('hatsoff.app_user', true), ''));
  RETURN NULL;
END;
$$;

-- Same view as before, with app_user added at the end.
CREATE OR REPLACE VIEW recent_changes AS
SELECT h.id,
       h.changed_at,
       h.db_user,
       h.table_name,
       h.row_key,
       h.action,
       CASE h.action
         WHEN 'UPDATE' THEN (
           SELECT string_agg(format('%s: %s → %s', c,
                                    left(COALESCE(h.old_row ->> c, '(empty)'), 60),
                                    left(COALESCE(h.new_row ->> c, '(empty)'), 60)), '; ')
             FROM unnest(h.changed_columns) c)
         WHEN 'INSERT' THEN 'added: ' || left(COALESCE(h.new_row ->> 'title', h.new_row ->> 'heading', h.new_row ->> 'label',
                                                       h.new_row ->> 'text', h.new_row ->> 'value', h.new_row ->> 'slug', h.new_row::text), 100)
         ELSE 'deleted: ' || left(COALESCE(h.old_row ->> 'title', h.old_row ->> 'heading', h.old_row ->> 'label',
                                           h.old_row ->> 'text', h.old_row ->> 'value', h.old_row ->> 'slug', h.old_row::text), 100)
       END AS summary,
       h.note,
       h.txid,
       h.client,
       h.app_user
  FROM change_history h
 ORDER BY h.id DESC;

-- ---------------------------------------------------------------------
-- Permissions, now including the admin portal's own login (created by db/roles.sql):
--   hatsoff_web     the website: read-only content
--   hatsoff_editor  people editing in DBeaver: content, read history
--   hatsoff_admin   the admin portal: content, read history, admin users (no delete)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION apply_grants() RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  content   TEXT := 'site_settings, nav_links, pages, page_sections, section_items, home_highlights, news_items, contact_details';
  sequences TEXT := 'nav_links_id_seq, pages_id_seq, page_sections_id_seq, section_items_id_seq, '
                    'home_highlights_id_seq, news_items_id_seq, contact_details_id_seq';
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'hatsoff_web') THEN
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO hatsoff_web', current_database());
    EXECUTE 'GRANT USAGE ON SCHEMA public TO hatsoff_web';
    EXECUTE 'GRANT SELECT ON ' || content || ' TO hatsoff_web';
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'hatsoff_editor') THEN
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO hatsoff_editor', current_database());
    EXECUTE 'GRANT USAGE ON SCHEMA public TO hatsoff_editor';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON ' || content || ' TO hatsoff_editor';
    EXECUTE 'GRANT USAGE ON SEQUENCE ' || sequences || ' TO hatsoff_editor';
    EXECUTE 'GRANT SELECT ON change_history, recent_changes TO hatsoff_editor';
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'hatsoff_admin') THEN
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO hatsoff_admin', current_database());
    EXECUTE 'GRANT USAGE ON SCHEMA public TO hatsoff_admin';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON ' || content || ' TO hatsoff_admin';
    EXECUTE 'GRANT USAGE ON SEQUENCE ' || sequences || ' TO hatsoff_admin';
    EXECUTE 'GRANT SELECT ON change_history, recent_changes TO hatsoff_admin';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE ON admin_users TO hatsoff_admin';
    EXECUTE 'GRANT USAGE ON SEQUENCE admin_users_id_seq TO hatsoff_admin';
  END IF;
END;
$$;

DO $$ BEGIN PERFORM apply_grants(); END $$;
