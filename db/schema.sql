-- =====================================================================
-- HATSOFF website content schema (PostgreSQL 13+)
--
-- Every piece of editable content on the site lives in these tables.
-- The website reads them through the Express API on every request, so
-- changing a row changes the live site — no code change or redeploy.
--
-- Image / file paths: values such as '/media/images/logo.jpg' point at
-- files in server/public/media. Full URLs (https://...) also work.
-- =====================================================================

SET client_min_messages = warning;

DROP TABLE IF EXISTS section_items     CASCADE;
DROP TABLE IF EXISTS page_sections     CASCADE;
DROP TABLE IF EXISTS pages             CASCADE;
DROP TABLE IF EXISTS nav_links         CASCADE;
DROP TABLE IF EXISTS home_highlights   CASCADE;
DROP TABLE IF EXISTS news_items        CASCADE;
DROP TABLE IF EXISTS contact_details   CASCADE;
DROP TABLE IF EXISTS site_settings     CASCADE;
-- Content created by a migration (0003, chat assistant); the migration creates it again.
-- Chat enquiries (chat_leads, chat_messages) and admin_users are kept, like change_history.
DROP TABLE IF EXISTS chat_suggestions  CASCADE;
-- Re-applying the base schema also re-applies every migration (see db/migrations).
DROP TABLE IF EXISTS schema_migrations;
-- change_history is never dropped here: it is the record of edits (see the end of this file).

-- Shared trigger: keeps updated_at current whenever a row is edited.
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------
-- Global key/value settings: site name, logo, footer text, toggles.
-- ---------------------------------------------------------------------
CREATE TABLE site_settings (
  key          TEXT PRIMARY KEY CHECK (key ~ '^[a-z0-9_]+$'),
  value        TEXT NOT NULL DEFAULT '',
  description  TEXT,                         -- what the setting controls
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- Navigation links, grouped into named menus.
--   menu = 'top'      upper header row (Home, What's New, ...)
--          'main'     lower header row (About Us, Facilities, ...)
--          'sidebar'  green buttons in the left column
--          'footer'   links in the footer
--          'sitemap'  links listed on the Sitemap page
--          'subnav_training' / 'subnav_about'  tab strip under a page banner
-- A link with parent_id is a dropdown entry under that parent.
-- url: internal paths start with '/', files with '/media/', or full URLs.
-- ---------------------------------------------------------------------
CREATE TABLE nav_links (
  id               SERIAL PRIMARY KEY,
  menu             TEXT NOT NULL CHECK (menu ~ '^[a-z0-9_]+$'),
  parent_id        INTEGER REFERENCES nav_links(id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
  label            TEXT NOT NULL,
  url              TEXT,                    -- NULL = parent that only opens a dropdown
  open_in_new_tab  BOOLEAN NOT NULL DEFAULT false,
  sort_order       INTEGER NOT NULL DEFAULT 0,
  is_active        BOOLEAN NOT NULL DEFAULT true,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX nav_links_menu_idx ON nav_links (menu, sort_order);

-- ---------------------------------------------------------------------
-- Pages. The slug is the URL: slug 'facilities' -> /facilities.
-- slug 'home' is the home page (/).
-- ---------------------------------------------------------------------
CREATE TABLE pages (
  id                SERIAL PRIMARY KEY,
  slug              TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title             TEXT NOT NULL,          -- browser tab title
  meta_description  TEXT,
  banner_image_url  TEXT,
  banner_image_alt  TEXT,
  subtitle          TEXT,                   -- short line under the page title (optional)
  subnav_menu       TEXT,                   -- nav_links.menu shown under the banner (optional)
  is_active         BOOLEAN NOT NULL DEFAULT true,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- Blocks of content on a page, rendered top to bottom by sort_order.
-- section_type decides how a block is drawn:
--   text     heading + subheading + body (paragraphs separated by blank lines)
--   list     heading + intro body + bullet list from section_items.text
--   table    heading + column_headers + rows from section_items (text, col2, col3)
--   image    a single image (image_url / image_alt), optional heading
--   link     a prominent link/download (link_url, link_label)
--   map      embedded map (link_url = embed URL)
--   gallery  slideshow of section_items (image_url, image_alt, text = caption)
--   contact  renders the contact_details table
--   sitemap  renders the nav_links menu 'sitemap'
--   video    video player: link_url = video file (.mp4), image_url = cover picture,
--            link_label = accessible title, body = optional caption
-- Home-page building blocks:
--   hero       full-width intro: subheading = small eyebrow line, heading, body,
--              image_url background, link_label/link_url = main button,
--              items (text = label, url) = extra buttons
--   stats      row of key figures: items text = figure, col2 = caption
--   highlights the training cards from home_highlights (heading/subheading optional)
--   split      text beside a picture: heading, subheading, body, image, optional link button
--   cards      grid of cards: items text = title, col2 = description, url, image_url/image_alt
--   cta        coloured call-to-action band: heading, body, link button, optional background image
-- column: 'main' = content column, 'aside' = right-hand image column.
-- ---------------------------------------------------------------------
CREATE TABLE page_sections (
  id              SERIAL PRIMARY KEY,
  page_id         INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
  section_type    TEXT NOT NULL CHECK (section_type IN
                    ('text','list','table','image','link','map','gallery','contact','sitemap','video',
                     'hero','stats','highlights','split','cards','cta')),
  column_position TEXT NOT NULL DEFAULT 'main' CHECK (column_position IN ('main','aside')),
  heading         TEXT,
  subheading      TEXT,
  body            TEXT,
  image_url       TEXT,
  image_alt       TEXT,
  link_url        TEXT,
  link_label      TEXT,
  column_headers  TEXT[],
  sort_order      INTEGER NOT NULL DEFAULT 0,
  is_active       BOOLEAN NOT NULL DEFAULT true,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX page_sections_page_idx ON page_sections (page_id, sort_order);

-- Rows inside a section: list bullets, table rows, gallery photos.
CREATE TABLE section_items (
  id          SERIAL PRIMARY KEY,
  section_id  INTEGER NOT NULL REFERENCES page_sections(id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
  text        TEXT,                -- bullet text / first table column / photo caption
  col2        TEXT,                -- second table column
  col3        TEXT,                -- third table column
  url         TEXT,                -- optional link
  image_url   TEXT,
  image_alt   TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT true,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX section_items_section_idx ON section_items (section_id, sort_order);

-- ---------------------------------------------------------------------
-- The four coloured training boxes (with photos) on the home page.
-- ---------------------------------------------------------------------
CREATE TABLE home_highlights (
  id            SERIAL PRIMARY KEY,
  title         TEXT NOT NULL,
  summary       TEXT NOT NULL,       -- line breaks are kept
  accent_color  TEXT NOT NULL DEFAULT '#b3cb15' CHECK (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  link_url      TEXT,
  link_label    TEXT NOT NULL DEFAULT 'Know More',
  image_url     TEXT,
  image_alt     TEXT,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  is_active     BOOLEAN NOT NULL DEFAULT true,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- News / press ticker shown in the left column (toggle with the
-- site_settings key 'news_ticker_enabled').
-- ---------------------------------------------------------------------
CREATE TABLE news_items (
  id          SERIAL PRIMARY KEY,
  source      TEXT,                -- bold group heading, e.g. 'Flight Global'
  title       TEXT NOT NULL,
  url         TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT true,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- Contact details (Contact Us page and footer).
--   kind: address | phone | fax | email | website
-- ---------------------------------------------------------------------
CREATE TABLE contact_details (
  id          SERIAL PRIMARY KEY,
  kind        TEXT NOT NULL CHECK (kind IN ('address','phone','fax','email','website')),
  label       TEXT NOT NULL,
  value       TEXT NOT NULL,       -- address lines separated by line breaks
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT true,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- updated_at triggers
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['site_settings','nav_links','pages','page_sections',
                           'section_items','home_highlights','news_items','contact_details']
  LOOP
    EXECUTE format('CREATE TRIGGER %I_updated_at BEFORE UPDATE ON %I
                    FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t, t);
  END LOOP;
END $$;

-- =====================================================================
-- CHANGE HISTORY
--
-- Every INSERT, UPDATE and DELETE on the content tables is recorded in
-- change_history (old and new values, who, when) by a trigger, so any
-- edit can be inspected and undone:
--
--   SELECT * FROM recent_changes LIMIT 50;     -- what changed
--   SELECT undo_change(123);                   -- undo one change
--   SELECT undo_transaction(4567);             -- undo everything saved together
--
-- The seed (db/seed.sql) switches recording off while it loads content.
-- change_history is kept when this file is re-run, so history survives resets.
-- =====================================================================

CREATE TABLE IF NOT EXISTS change_history (
  id               BIGSERIAL PRIMARY KEY,
  changed_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  txid             BIGINT NOT NULL DEFAULT txid_current(),  -- same for everything saved together
  db_user          TEXT NOT NULL DEFAULT session_user,      -- database login that made the change
  client           TEXT DEFAULT current_setting('application_name', true),  -- e.g. "DBeaver …"
  table_name       TEXT NOT NULL,
  key_column       TEXT NOT NULL,                           -- 'id', or 'key' for site_settings
  row_key          TEXT NOT NULL,
  action           TEXT NOT NULL CHECK (action IN ('INSERT','UPDATE','DELETE')),
  changed_columns  TEXT[],                                  -- UPDATE only
  old_row          JSONB,                                   -- UPDATE / DELETE
  new_row          JSONB,                                   -- INSERT / UPDATE
  note             TEXT                                     -- e.g. "undo of change #12"
);
CREATE INDEX IF NOT EXISTS change_history_row_idx  ON change_history (table_name, row_key);
CREATE INDEX IF NOT EXISTS change_history_txid_idx ON change_history (txid);

-- Trigger function. SECURITY DEFINER: editors may read the history but not alter it,
-- yet their edits are still recorded (db_user still shows the real login).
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
  INSERT INTO change_history (table_name, key_column, row_key, action, changed_columns, old_row, new_row, note)
  VALUES (TG_TABLE_NAME, pk, COALESCE(new_j, old_j) ->> pk, TG_OP, changed, old_j, new_j,
          NULLIF(current_setting('hatsoff.change_note', true), ''));
  RETURN NULL;
END;
$$;

-- Attach to every content table. (Rows removed by a cascade — e.g. the sections of
-- a deleted page — are recorded too, in the same transaction as the delete.)
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['site_settings','nav_links','pages','page_sections',
                           'section_items','home_highlights','news_items','contact_details']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_history', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON %I
                    FOR EACH ROW EXECUTE FUNCTION record_change(%L)',
                   t || '_history', t, CASE t WHEN 'site_settings' THEN 'key' ELSE 'id' END);
  END LOOP;
END $$;

-- Readable list, newest first. (Dropped first: migrations may have added columns to it.)
DROP VIEW IF EXISTS recent_changes;
CREATE VIEW recent_changes AS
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
       h.client
  FROM change_history h
 ORDER BY h.id DESC;

-- Undo one recorded change. Refuses (and changes nothing) if the row has been
-- changed again since, so an old undo can never overwrite newer work.
CREATE OR REPLACE FUNCTION undo_change(p_id BIGINT) RETURNS TEXT
LANGUAGE plpgsql AS $$
DECLARE
  h     change_history%ROWTYPE;
  cur   JSONB;
  cols  TEXT;
  vals  TEXT;
  n     BIGINT := 0;
BEGIN
  SELECT * INTO h FROM change_history WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'There is no change #% in change_history', p_id;
  END IF;
  PERFORM set_config('hatsoff.change_note', format('undo of change #%s', p_id), true);

  EXECUTE format('SELECT to_jsonb(t) FROM %I t WHERE t.%I::text = $1', h.table_name, h.key_column)
     INTO cur USING h.row_key;

  IF h.action = 'UPDATE' THEN
    IF cur IS NULL OR (cur - 'updated_at') <> (h.new_row - 'updated_at') THEN
      RAISE EXCEPTION 'Change #% cannot be undone: % % was changed or deleted after it. Undo the later changes first (see recent_changes).',
                      p_id, h.table_name, h.row_key;
    END IF;
    SELECT string_agg(format('%I', c), ', '), string_agg(format('r.%I', c), ', ')
      INTO cols, vals
      FROM unnest(h.changed_columns) c;
    EXECUTE format('UPDATE %I t SET (%s) = (SELECT %s FROM jsonb_populate_record(NULL::%I, $1) r) WHERE t.%I::text = $2',
                   h.table_name, cols, vals, h.table_name, h.key_column)
      USING h.old_row, h.row_key;

  ELSIF h.action = 'DELETE' THEN
    IF cur IS NOT NULL THEN
      RAISE EXCEPTION 'Change #% cannot be undone: % % exists again.', p_id, h.table_name, h.row_key;
    END IF;
    BEGIN
      EXECUTE format('INSERT INTO %I SELECT * FROM jsonb_populate_record(NULL::%I, $1)', h.table_name, h.table_name)
        USING h.old_row;
    EXCEPTION WHEN foreign_key_violation THEN
      RAISE EXCEPTION 'Change #% cannot be undone on its own: the row it belonged to was deleted too. Use undo_transaction(%) to restore everything deleted in that save.',
                      p_id, h.txid;
    END;

  ELSE  -- INSERT: remove the added row
    IF cur IS NULL THEN
      RAISE EXCEPTION 'Change #% cannot be undone: % % no longer exists.', p_id, h.table_name, h.row_key;
    END IF;
    IF (cur - 'updated_at') <> (h.new_row - 'updated_at') THEN
      RAISE EXCEPTION 'Change #% cannot be undone: % % was edited after it was added. Undo the later changes first.',
                      p_id, h.table_name, h.row_key;
    END IF;
    IF h.table_name = 'pages' THEN
      SELECT count(*) INTO n FROM page_sections WHERE page_id::text = h.row_key;
    ELSIF h.table_name = 'page_sections' THEN
      SELECT count(*) INTO n FROM section_items WHERE section_id::text = h.row_key;
    ELSIF h.table_name = 'nav_links' THEN
      SELECT count(*) INTO n FROM nav_links WHERE parent_id::text = h.row_key;
    END IF;
    IF n > 0 THEN
      RAISE EXCEPTION 'Change #% cannot be undone: % row(s) were added inside % % afterwards. Undo those first, or use undo_transaction().',
                      p_id, n, h.table_name, h.row_key;
    END IF;
    EXECUTE format('DELETE FROM %I WHERE %I::text = $1', h.table_name, h.key_column) USING h.row_key;
  END IF;

  RETURN format('Undid change #%s (%s on %s %s)', p_id, h.action, h.table_name, h.row_key);
END;
$$;

-- Undo everything that was saved together (one Save in DBeaver, or one SQL
-- transaction), newest first. All or nothing: if one part can't be undone, nothing is.
-- Foreign-key checks wait until the end, so a page and the sections deleted with it
-- can be restored in any order.
CREATE OR REPLACE FUNCTION undo_transaction(p_txid BIGINT) RETURNS TEXT
LANGUAGE plpgsql AS $$
DECLARE
  r RECORD;
  n INTEGER := 0;
BEGIN
  SET CONSTRAINTS ALL DEFERRED;
  FOR r IN SELECT id FROM change_history WHERE txid = p_txid ORDER BY id DESC LOOP
    PERFORM undo_change(r.id);
    n := n + 1;
  END LOOP;
  IF n = 0 THEN
    RAISE EXCEPTION 'No changes were recorded with txid %', p_txid;
  END IF;
  RETURN format('Undid %s change(s) saved in transaction %s', n, p_txid);
END;
$$;

-- =====================================================================
-- PERMISSIONS for the logins created by db/roles.sql (skipped if they don't exist).
-- Called here so permissions come back automatically after this file is re-run.
--   hatsoff_web     the website: read-only
--   hatsoff_editor  people editing content: read/write content, read history
-- =====================================================================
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
END;
$$;

DO $$ BEGIN PERFORM apply_grants(); END $$;
