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
  parent_id        INTEGER REFERENCES nav_links(id) ON DELETE CASCADE,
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
  page_id         INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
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
  section_id  INTEGER NOT NULL REFERENCES page_sections(id) ON DELETE CASCADE,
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
