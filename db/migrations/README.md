# Database migrations

A **migration** is a small SQL file that changes the database *structure* (add a
column, a table, an index …) on a database that already holds real content.
`db/schema.sql` can't be used for that: it deletes and re-creates the tables.

## Rules

1. **One file per change**, named with the next 4-digit number and a short description.
   `0001_admin_portal.sql` … `0004_privacy_policy.sql` exist, so the next one is
   `0005_…`, for example `0005_add_pages_og_image.sql`.
2. **Never edit or rename a file once it has run on staging or production.** Fix a
   mistake with a new migration.
3. **Don't write `BEGIN` / `COMMIT`.** The runner wraps each file in a transaction
   (all or nothing).
4. **Never delete content.** Prefer additions; give new `NOT NULL` columns a `DEFAULT`.
   **Adding content a feature needs** (like the chat's settings in `0003`, or the Privacy
   Policy page in `0004`): add it only where it's missing (`ON CONFLICT DO NOTHING`,
   `WHERE NOT EXISTS`), so nobody's edits are overwritten; start with
   `SET LOCAL hatsoff.skip_history = 'on';` so it isn't listed as an edit in the change
   history; and add the same rows to `db/seed.sql`, because on a fresh database the seed
   runs after the migrations and replaces all content.
5. **New content table?** In the same migration, also
   - give it the two triggers every content table has (`db/schema.sql` adds them in two loops):
     ```sql
     CREATE TRIGGER team_members_updated_at BEFORE UPDATE ON team_members
       FOR EACH ROW EXECUTE FUNCTION set_updated_at();
     CREATE TRIGGER team_members_history AFTER INSERT OR UPDATE OR DELETE ON team_members
       FOR EACH ROW EXECUTE FUNCTION record_change('id');
     ```
   - redefine `apply_grants()` with the new table and its `…_id_seq` added to the lists, then
     `DO $$ BEGIN PERFORM apply_grants(); END $$;`. Start from the **newest** definition, in
     the latest migration that changes it (now `0003_chatbot.sql`). Older ones (in
     `schema.sql`, `0001_admin_portal.sql`) miss later permissions: copying one would leave
     the admin portal's or the website's database login without them on new servers.
   - to edit it in the admin portal, add it to `TABLES` in `server/src/admin/tables.js`
     (PROJECT_GUIDE.md § 14).

## Running

```bash
npm run db:migrate          # applies pending files in order, skips the rest
```

On a server, run it **as the owner** (`hatsoff`), before restarting the website, on
**staging first**, then on production (README § 6f).

`npm run db:setup` runs `schema.sql`, then every migration, then the seed — so a fresh
database always ends up with the same structure as production.

## Example

```sql
-- 0005_add_pages_og_image.sql
ALTER TABLE pages ADD COLUMN og_image_url TEXT;
COMMENT ON COLUMN pages.og_image_url IS 'Picture used when the page is shared (falls back to the banner)';
```
