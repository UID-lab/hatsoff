-- 0003_chatbot.sql
-- The chat assistant on the website (the helicopter button): the buttons it suggests, the
-- visitors who leave their email and phone number, and the questions they ask.

-- ---------------------------------------------------------------------
-- Suggestion buttons shown after "How can I help you?". Content like any other table:
-- edited in the admin portal, recorded in the change history, read by the website.
--   question  what the button asks (empty = its label)
--   page_id   answer from this page (empty = the assistant looks for the best page)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS chat_suggestions (
  id          SERIAL PRIMARY KEY,
  label       TEXT NOT NULL CHECK (length(trim(label)) BETWEEN 1 AND 40),
  question    TEXT CHECK (length(question) <= 200),
  page_id     INTEGER REFERENCES pages(id) ON DELETE SET NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  is_active   BOOLEAN NOT NULL DEFAULT true,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS chat_suggestions_updated_at ON chat_suggestions;
CREATE TRIGGER chat_suggestions_updated_at BEFORE UPDATE ON chat_suggestions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS chat_suggestions_history ON chat_suggestions;
CREATE TRIGGER chat_suggestions_history AFTER INSERT OR UPDATE OR DELETE ON chat_suggestions
  FOR EACH ROW EXECUTE FUNCTION record_change('id');

-- ---------------------------------------------------------------------
-- Visitors who started a chat: one row per email address (a returning visitor's row is
-- reused). Personal data: not recorded in the change history, not readable by the
-- DBeaver editor login, and deleted for good when an admin deletes it.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS chat_leads (
  id            SERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE CHECK (email = lower(email) AND email ~ '^[^@[:space:]]+@[^@[:space:]]+$'),
  phone         TEXT NOT NULL CHECK (length(phone) BETWEEN 7 AND 30),
  source_page   TEXT CHECK (length(source_page) <= 200),          -- where the chat was started
  status        TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'closed')),
  notes         TEXT CHECK (length(notes) <= 4000),                -- for staff
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_leads_recent_idx ON chat_leads (last_seen_at DESC);

-- Every question a visitor asked, and how the assistant answered:
--   page      from one page (answer_slug / answer_title)
--   list      several pages, e.g. all training courses
--   contact   contact details or the address
--   handoff   prices, bookings or "call me": passed to the team
--   smalltalk hello, thanks
--   none      nothing on the website matched: the team should reply
CREATE TABLE IF NOT EXISTS chat_messages (
  id            BIGSERIAL PRIMARY KEY,
  lead_id       INTEGER NOT NULL REFERENCES chat_leads(id) ON DELETE CASCADE,
  question      TEXT NOT NULL CHECK (length(question) BETWEEN 1 AND 500),
  outcome       TEXT NOT NULL CHECK (outcome IN ('page', 'list', 'contact', 'handoff', 'smalltalk', 'none')),
  answer_slug   TEXT,
  answer_title  TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_messages_lead_idx ON chat_messages (lead_id, created_at);

-- ---------------------------------------------------------------------
-- Texts and switches, editable under Site settings. Existing values are never replaced.
-- Like the seed, these starting values aren't recorded as edits in the change history.
-- ---------------------------------------------------------------------
SET LOCAL hatsoff.skip_history = 'on';

INSERT INTO site_settings (key, value, description) VALUES
 ('chat_enabled',         'true', 'true = show the chat assistant (the helicopter button) on every page'),
 ('chat_bot_name',        'HATSOFF Assistant', 'Name at the top of the chat'),
 ('chat_launcher_label',  'Ask us', 'Text next to the helicopter button on larger screens (leave empty for the button only)'),
 ('chat_greeting',        'Hello! I''m the HATSOFF assistant. I can tell you about our training courses, simulators, facilities and more.', 'First message of the chat'),
 ('chat_ask_email',       'To get started, what''s your email address?', 'Asks for the visitor''s email address'),
 ('chat_ask_phone',       'Thank you! And your phone number, so our team can reach you?', 'Asks for the phone number'),
 ('chat_privacy_note',    'We use your email address and phone number only to answer your questions about HATSOFF training.', 'Small print under the email question'),
 ('chat_ask_help',        'How can I help you today?', 'Shown with the suggestion buttons once the visitor has left their details'),
 ('chat_no_answer',       'I couldn''t find that on our website, so I''ve passed your question to our team. They''ll reply to {email}.', 'When nothing on the website matches. {email} becomes the visitor''s email address'),
 ('chat_handoff',         'Our team will get in touch with you at {email} with the details.', 'When a visitor asks about prices, bookings or to talk to someone. {email} becomes their email address')
ON CONFLICT (key) DO NOTHING;

-- ---------------------------------------------------------------------
-- Starting suggestion buttons (only when there are none yet).
-- ---------------------------------------------------------------------
INSERT INTO chat_suggestions (label, question, page_id, sort_order)
SELECT v.label, v.question, p.id, v.sort_order
  FROM (VALUES
    ('Training courses', 'Which training courses do you offer?', NULL,                    10),
    ('Simulators',       'Tell me about your simulators',        'training-technologies', 20),
    ('Facilities',       'What facilities do you have?',         'facilities',            30),
    ('Accommodation',    'I want to know about the accommodation', 'accommodation',       40),
    ('Certificates',     'Which certificates do you have?',      NULL,                    50),
    ('How to reach us',  'Where are you located?',               NULL,                    60),
    ('Contact us',       'How can I contact you?',               NULL,                    70)
  ) AS v(label, question, slug, sort_order)
  LEFT JOIN pages p ON p.slug = v.slug
 WHERE NOT EXISTS (SELECT 1 FROM chat_suggestions)
 ORDER BY v.sort_order;

RESET hatsoff.skip_history;

-- ---------------------------------------------------------------------
-- Permissions (latest version of apply_grants(); copy THIS one in later migrations):
--   hatsoff_web     the website: reads content; stores chat enquiries (only the columns
--                   it needs: it can't read phone numbers, notes or the questions back)
--   hatsoff_editor  people editing in DBeaver: content, read history (no chat enquiries)
--   hatsoff_admin   the admin portal: content, read history, admin users (no delete),
--                   chat enquiries (read, change status and notes, delete)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION apply_grants() RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  content   TEXT := 'site_settings, nav_links, pages, page_sections, section_items, home_highlights, news_items, contact_details, '
                    'chat_suggestions';
  sequences TEXT := 'nav_links_id_seq, pages_id_seq, page_sections_id_seq, section_items_id_seq, '
                    'home_highlights_id_seq, news_items_id_seq, contact_details_id_seq, chat_suggestions_id_seq';
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'hatsoff_web') THEN
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO hatsoff_web', current_database());
    EXECUTE 'GRANT USAGE ON SCHEMA public TO hatsoff_web';
    EXECUTE 'GRANT SELECT ON ' || content || ' TO hatsoff_web';
    EXECUTE 'GRANT SELECT (id, email), INSERT (email, phone, source_page), UPDATE (phone, last_seen_at) ON chat_leads TO hatsoff_web';
    EXECUTE 'GRANT INSERT (lead_id, question, outcome, answer_slug, answer_title) ON chat_messages TO hatsoff_web';
    EXECUTE 'GRANT USAGE ON SEQUENCE chat_leads_id_seq, chat_messages_id_seq TO hatsoff_web';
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
    EXECUTE 'GRANT SELECT, DELETE ON chat_leads, chat_messages TO hatsoff_admin';
    EXECUTE 'GRANT UPDATE (status, notes) ON chat_leads TO hatsoff_admin';
  END IF;
END;
$$;

DO $$ BEGIN PERFORM apply_grants(); END $$;
