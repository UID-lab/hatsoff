-- =====================================================================
-- Database logins for a staging or production server (run once per environment).
--
--   hatsoff         owner (created by Docker). Used only for db:setup and db:migrate.
--   hatsoff_web     the website. Reads content; the only thing it writes is chat enquiries
--                   (a visitor's email, phone number and questions, see 0003_chatbot.sql).
--   hatsoff_editor  people editing content in DBeaver. Can add, change and delete
--                   content rows; can read change_history and undo changes; cannot
--                   drop, empty or restructure tables, or alter the history.
--   hatsoff_admin   the admin portal (/admin), via ADMIN_DATABASE_URL. Content, admin-user
--                   accounts and chat enquiries; same limits as hatsoff_editor otherwise.
--
-- Run AFTER db:setup, as the owner:
--   docker exec -i <db-container> psql -U hatsoff -d hatsoff < db/roles.sql
-- Then set each password (you are prompted; nothing lands in your shell history):
--   docker exec -it <db-container> psql -U hatsoff -d hatsoff -c '\password hatsoff_web'
--   docker exec -it <db-container> psql -U hatsoff -d hatsoff -c '\password hatsoff_editor'
--   docker exec -it <db-container> psql -U hatsoff -d hatsoff -c '\password hatsoff_admin'
--
-- To see exactly WHO made each change in change_history, give each person their
-- own login with the editor's permissions instead of sharing hatsoff_editor:
--   CREATE ROLE jane LOGIN IN ROLE hatsoff_editor;   then   \password jane
-- =====================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'hatsoff_web') THEN
    CREATE ROLE hatsoff_web LOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'hatsoff_editor') THEN
    CREATE ROLE hatsoff_editor LOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'hatsoff_admin') THEN
    CREATE ROLE hatsoff_admin LOGIN;
  END IF;
END $$;

-- Permissions are defined once, in apply_grants() (db/schema.sql, updated by
-- db/migrations), and re-applied automatically whenever the schema is re-created.
DO $$ BEGIN PERFORM apply_grants(); END $$;
