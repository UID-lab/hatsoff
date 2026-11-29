# Database migrations

A **migration** is a small SQL file that changes the database *structure* (add a
column, a table, an index …) on a database that already holds real content.
`db/schema.sql` can't be used for that: it deletes and re-creates the tables.

## Rules

1. **One file per change**, named with the next 4-digit number and a short description:
   `0001_add_pages_og_image.sql`, `0002_add_team_members.sql`, …
2. **Never edit or rename a file once it has run on staging or production.** Fix a
   mistake with a new migration.
3. **Don't write `BEGIN` / `COMMIT`.** The runner wraps each file in a transaction
   (all or nothing).
4. **Never delete content.** Prefer additions; give new `NOT NULL` columns a `DEFAULT`.
5. **New content table?** In the same migration, also
   - add its `updated_at` and change-history triggers (copy the pattern at the end of `db/schema.sql`), and
   - `CREATE OR REPLACE FUNCTION apply_grants()` with the new table added, then `SELECT apply_grants();`.

## Running

```bash
npm run db:migrate          # applies pending files in order, skips the rest
```

On a server, run it **as the owner** (`hatsoff`), before restarting the website, on
**staging first**, then on production (see README → Staging and production).

`npm run db:setup` runs `schema.sql`, then every migration, then the seed — so a fresh
database always ends up with the same structure as production.

## Example

```sql
-- 0001_add_pages_og_image.sql
ALTER TABLE pages ADD COLUMN og_image_url TEXT;
COMMENT ON COLUMN pages.og_image_url IS 'Picture used when the page is shared (falls back to the banner)';
```
