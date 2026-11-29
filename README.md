# HATSOFF Helicopter Training — Website

A modern, database-driven rebuild of [www.hatsoff-training.com](https://www.hatsoff-training.com).

- **Frontend:** React 18 + React Router 7 + Tailwind CSS, built with Vite (`client/`)
- **Backend:** Express 4 JSON API (`server/`)
- **Database:** PostgreSQL. All site content (text, images, links, menus, contact details) lives in the database (`db/`)

> 📘 **How it all works** (architecture, database design, request flows and diagrams): see **[PROJECT_GUIDE.md](PROJECT_GUIDE.md)**.

---

## Quick start (TL;DR)

```bash
# 1. install dependencies
npm run install:all

# 2. configure
cp server/.env.example server/.env

# 3. start PostgreSQL (Docker) and load the content
docker compose up -d
npm run db:setup

# 4. get images / PDFs (only if server/public/media is empty)
bash scripts/fetch-media.sh

# 5. run (two terminals)
npm run dev:server     # API on http://localhost:4000
npm run dev:client     # website on http://localhost:5173
```

Open **http://localhost:5173**. The rest of this file explains each step and what to do when something goes wrong.

---

## 1. Prerequisites

| Tool | Version | Check | Install |
|---|---|---|---|
| **Node.js** | 20.19+ or 22.12+ (24 works) | `node -v` | [nodejs.org](https://nodejs.org) or `brew install node` / `nvm install 22` |
| **npm** | comes with Node | `npm -v` | |
| **PostgreSQL** | 13+ | — | Docker (recommended) **or** a local install, see step 3 |
| **Docker Desktop** *(recommended)* | any recent | `docker compose version` | [docker.com](https://www.docker.com/products/docker-desktop/) |
| **bash + curl** | — | — | Built into macOS/Linux; on Windows use **Git Bash** or **WSL** (only for `fetch-media.sh`) |

Run every command below **from the project root folder** (the one that contains this README), unless a step says otherwise.

---

## 2. Install dependencies

```bash
npm run install:all
```

This runs `npm install` in `server/` and in `client/`. You should see `found 0 vulnerabilities` for both.

---

## 3. Configure and start the database

### 3a. Create the server config

```bash
cp server/.env.example server/.env
```

On Windows PowerShell: `Copy-Item server\.env.example server\.env`

The default `DATABASE_URL` is `postgres://hatsoff:hatsoff@localhost:5432/hatsoff`, which matches the Docker setup below. Change it if your PostgreSQL uses another user, password, host or port.

### 3b. Start PostgreSQL. Pick **one** option.

**Option A: Docker (recommended, same on every OS)**

```bash
docker compose up -d
```

This starts PostgreSQL 16 on `localhost:5432` with user, password and database all set to `hatsoff`. The data is kept in a Docker volume, so it survives restarts.

**Option B: PostgreSQL installed on your machine**

macOS (Homebrew):
```bash
brew install postgresql@16 && brew services start postgresql@16
createuser hatsoff && createdb -O hatsoff hatsoff
```
Homebrew users have no password, so set this in `server/.env`:
`DATABASE_URL=postgres://hatsoff@localhost:5432/hatsoff`

Ubuntu/Debian:
```bash
sudo apt install postgresql
sudo -u postgres psql -c "CREATE USER hatsoff WITH PASSWORD 'hatsoff';" -c "CREATE DATABASE hatsoff OWNER hatsoff;"
```

Windows: install from [postgresql.org](https://www.postgresql.org/download/windows/), then in **SQL Shell (psql)**:
```sql
CREATE USER hatsoff WITH PASSWORD 'hatsoff';
CREATE DATABASE hatsoff OWNER hatsoff;
```

**Option C: Hosted PostgreSQL** (Neon, Supabase, RDS, …): put its connection string in `DATABASE_URL` and set `DATABASE_SSL=true`.

### 3c. Create the tables and load the content

```bash
npm run db:setup
```

It creates the tables (`db/schema.sql`), applies any structure changes (`db/migrations`), then loads the content (`db/seed.sql`). Expected output:
```
✔ Applied ../db/schema.sql
✔ Database structure is up to date (no pending migrations)
✔ Applied ../db/seed.sql
```

> ⚠️ `db:setup` (and `npm run db:seed`) **wipe and reload all content**. Don't run them on a database whose content someone has edited, unless you have a backup:
> `docker compose exec db pg_dump -U hatsoff --data-only hatsoff > content-backup.sql`

---

## 4. Media files (images, PDFs, video)

Pages reference files under `server/public/media/` (`images/`, `pdf/`, `video/`). These files are large (about 120 MB), so they are **not** shipped with the code.

- **If a teammate already has them:** copy their `server/public/media` folder into yours. This is the quickest way and includes the converted video.
- **Otherwise** download them from the original website:

  ```bash
  bash scripts/fetch-media.sh
  ```

  It downloads about 197 files, skips any you already have, and shrinks the gallery photos (with `sips` on macOS, or ImageMagick if installed). It should end with `Failed: 0`. If a file times out, just run it again.

- **Video:** the Video Gallery page uses `video/tv-documentary.mp4` and `video/tv-documentary-poster.jpg`. These were converted from the original GIF and are **not** on the original site, so get them from a teammate or the project archive. To recreate them from the GIF (needs `ffmpeg`):

  ```bash
  cd server/public/media/video
  ffmpeg -i tv-documentary.gif -movflags +faststart -c:v libx264 -crf 27 -pix_fmt yuv420p -an tv-documentary.mp4
  ffmpeg -ss 60 -i tv-documentary.mp4 -frames:v 1 -q:v 2 tv-documentary-poster.jpg
  ```

Missing media doesn't break the site: pages still load, only the missing picture or file shows as broken.

---

## 5. Run the project (development)

Open **two terminals** in the project root.

**Terminal 1: API**
```bash
npm run dev:server
```
Wait for: `HATSOFF API listening on http://localhost:4000 (development)`

**Terminal 2: website**
```bash
npm run dev:client
```
Wait for: `➜  Local:   http://localhost:5173/`

Open **the URL Terminal 2 prints** (normally http://localhost:5173).

- Code changes reload automatically (Vite for the client, `node --watch` for the server).
- Database edits appear on the next page refresh.
- Port 4000 is the API only: opening http://localhost:4000 in development gives a 404, which is expected.
- Stop with **Ctrl+C** in each terminal. Stop the database with `docker compose stop`.

**Next time**, you only need to:
```bash
docker compose up -d      # if using Docker
npm run dev:server        # terminal 1
npm run dev:client        # terminal 2
```

---

## 6. Staging and production

### 6a. Try a production build on your laptop

```bash
npm run build                    # builds client/dist
NODE_ENV=production npm start    # one server: website + /api + /media on PORT
```
Windows PowerShell: `$env:NODE_ENV="production"; npm start`

Open http://localhost:4000. In production mode the server also provides `/robots.txt`, `/sitemap.xml`, each page's real title and description in its HTML (for Google and link previews), real 404s for unknown pages, and 301 redirects from old `.html` addresses.

### 6b. The two environments

| | **Staging** | **Production** |
|---|---|---|
| Purpose | Test every change before visitors see it | The live website |
| Address | `https://staging.hatsoff-training.com` (password-protected) | `https://www.hatsoff-training.com` |
| Code | git branch **`staging`** | git branch **`main`** |
| Database | its own, a copy of production's content | the real content, edited in DBeaver |
| `SITE_ENV` | `staging` (hidden from Google, "Staging" badge on every page) | `production` |
| Media | its own copy of `server/public/media` | `server/public/media` |

Both run on one server, fully separated: their own containers, database, Docker network, folder and passwords. (Two servers work the same way; just run each set of steps on its own server.) The diagram in PROJECT_GUIDE.md § 12 shows how code and content move between them.

### 6c. How a change gets released

One-time, on your laptop, create the `staging` branch:
```bash
git checkout -b staging && git push -u origin staging
```

Every change after that:
1. Work on the `staging` branch: `git checkout staging`, make the change, `npm test`.
2. `git add .`, `git commit -m "…"`, `git push`.
3. **Deploy to staging** (§ 6f) and check the change on the staging address.
4. When it's right, merge it into `main`:
   ```bash
   git checkout main && git merge staging && git push && git checkout staging
   ```
   (Or open a pull request from `staging` to `main` on GitHub.)
5. **Deploy to production** (§ 6f).

Structure changes to the database are made as migration files (`db/migrations`, see its README). They are applied by the deploy step, first on staging, then on production.

### 6d. Set up the server (once per environment)

On a new Ubuntu server, install Docker (`curl -fsSL https://get.docker.com | sh`) and open only SSH and web ports (`ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw enable`).

Then run the steps below **twice**: first with the staging line, then again with the production line. The variables fill in the right names everywhere.

```bash
ENV=staging BRANCH=staging DBPORT=5433       # first time
```
```bash
ENV=production BRANCH=main DBPORT=5432       # second time
```

**1. Code**
```bash
sudo mkdir -p /opt/hatsoff && sudo chown "$USER" /opt/hatsoff
git clone -b $BRANCH https://github.com/UID-lab/hatsoff.git /opt/hatsoff/$ENV
cd /opt/hatsoff/$ENV
```
(If the repository is private, log in on the server first with `gh auth login`.)

**2. Database.** Choose a strong owner password; you'll use it as `OWNER_PASSWORD` below. The database listens on the server itself only (`127.0.0.1`), never on the internet:
```bash
docker network create hatsoff-$ENV
docker run -d --name hatsoff-$ENV-db --network hatsoff-$ENV --restart unless-stopped \
  -e POSTGRES_USER=hatsoff -e POSTGRES_PASSWORD='OWNER_PASSWORD' -e POSTGRES_DB=hatsoff \
  -v hatsoff-$ENV-pgdata:/var/lib/postgresql/data \
  -p 127.0.0.1:$DBPORT:5432 postgres:16-alpine
```

**3. Settings.** Create `/opt/hatsoff/$ENV/server/.env`. This is the staging version; for production use `SITE_ENV=production`, `hatsoff-production-db` and `https://www.hatsoff-training.com`:
```
NODE_ENV=production
SITE_ENV=staging
PORT=4000
DATABASE_URL=postgres://hatsoff_web:WEB_PASSWORD@hatsoff-staging-db:5432/hatsoff
SITE_URL=https://staging.hatsoff-training.com
TRUST_PROXY=1
```

**4. Media.** From your laptop:
```bash
rsync -av ~/Desktop/Hatsoff/server/public/media/ root@SERVER_IP:/opt/hatsoff/staging/server/public/media/
```
(and again with `production` in the target path.)

**5. Build, create the tables, load the content.** This runs as the owner, once, on an empty database:
```bash
docker build -t hatsoff-web:$ENV .
docker run --rm --network hatsoff-$ENV --env-file server/.env \
  -e DATABASE_URL="postgres://hatsoff:OWNER_PASSWORD@hatsoff-$ENV-db:5432/hatsoff" \
  hatsoff-web:$ENV npm run db:setup:force
```

**6. Logins** for the website (`hatsoff_web`, read-only) and for editors (`hatsoff_editor`). The last two commands ask for a password. Use `WEB_PASSWORD` from step 3 for `hatsoff_web`:
```bash
docker exec -i hatsoff-$ENV-db psql -U hatsoff -d hatsoff < db/roles.sql
docker exec -it hatsoff-$ENV-db psql -U hatsoff -d hatsoff -c '\password hatsoff_web'
docker exec -it hatsoff-$ENV-db psql -U hatsoff -d hatsoff -c '\password hatsoff_editor'
```

**7. Start the website**
```bash
docker run -d --name hatsoff-$ENV-web --network hatsoff-$ENV --restart unless-stopped \
  --env-file server/.env \
  -v /opt/hatsoff/$ENV/server/public/media:/app/server/public/media:ro hatsoff-web:$ENV
```

### 6e. Addresses and HTTPS (once, for both)

1. **DNS:** point `www.hatsoff-training.com`, `hatsoff-training.com` and `staging.hatsoff-training.com` (A records) at the server's IP.
2. **Staging password:** create a hash for a password you choose:
   ```bash
   docker run --rm caddy:2 caddy hash-password --plaintext 'CHOOSE_A_PASSWORD'
   ```
3. Create `/opt/hatsoff/Caddyfile`. Caddy obtains and renews the HTTPS certificates itself:
   ```
   staging.hatsoff-training.com {
       basic_auth {
           hatsoff PASTE_THE_HASH_HERE
       }
       reverse_proxy hatsoff-staging-web:4000
   }

   www.hatsoff-training.com {
       # old website addresses
       redir /root-map.html /route-map permanent
       redir /pdf/* /media{uri} permanent
       redir /images/* /media{uri} permanent
       reverse_proxy hatsoff-production-web:4000
   }

   hatsoff-training.com {
       redir https://www.hatsoff-training.com{uri} permanent
   }
   ```
4. Start Caddy and connect it to both environments:
   ```bash
   docker run -d --name caddy --restart unless-stopped -p 80:80 -p 443:443 \
     -v /opt/hatsoff/Caddyfile:/etc/caddy/Caddyfile -v caddy-data:/data caddy:2
   docker network connect hatsoff-staging caddy
   docker network connect hatsoff-production caddy
   ```
   After editing the Caddyfile later: `docker exec caddy caddy reload --config /etc/caddy/Caddyfile`.

### 6f. Deploy an update

Always **staging first**, check it, then production. On the server:

```bash
ENV=staging        # later: ENV=production
cd /opt/hatsoff/$ENV && git pull
```
Back up the database first:
```bash
docker exec hatsoff-$ENV-db pg_dump -U hatsoff hatsoff | gzip > ~/backup-$ENV-$(date +%F-%H%M).sql.gz
```
Build, apply any new migrations (as the owner), and restart the website:
```bash
docker build -t hatsoff-web:$ENV .
docker run --rm --network hatsoff-$ENV --env-file server/.env \
  -e DATABASE_URL="postgres://hatsoff:OWNER_PASSWORD@hatsoff-$ENV-db:5432/hatsoff" \
  hatsoff-web:$ENV npm run db:migrate
docker rm -f hatsoff-$ENV-web
docker run -d --name hatsoff-$ENV-web --network hatsoff-$ENV --restart unless-stopped \
  --env-file server/.env \
  -v /opt/hatsoff/$ENV/server/public/media:/app/server/public/media:ro hatsoff-web:$ENV
```
Check: `https://…/api/health` shows `"ok"`. **Never run `db:setup` / `db:seed` on a server again after step 5 of § 6d**; they replace all content.

### 6g. Content in each environment

- **Real content is edited on production only**, in DBeaver, as `hatsoff_editor` (see § 10). Use DBeaver's **SSH** tab: SSH host = the server; database host `127.0.0.1`, port `5432` for production or `5433` for staging. Every edit is recorded in the change history and can be undone.
- **Staging's content is a copy.** Refresh it from production before testing a release. It overwrites staging's content (not its history):
  ```bash
  docker exec hatsoff-production-db pg_dump -U hatsoff --data-only --disable-triggers \
    -t site_settings -t nav_links -t pages -t page_sections -t section_items \
    -t home_highlights -t news_items -t contact_details hatsoff > /tmp/content.sql
  docker exec hatsoff-staging-db psql -U hatsoff -d hatsoff -c "TRUNCATE site_settings, nav_links, pages, page_sections, section_items, home_highlights, news_items, contact_details RESTART IDENTITY CASCADE"
  docker exec -i hatsoff-staging-db psql -U hatsoff -d hatsoff -v ON_ERROR_STOP=1 < /tmp/content.sql > /dev/null
  ```
  `pg_dump` warns about "circular foreign-key constraints on nav_links"; that's expected and harmless here.
- To try out content on staging, edit staging's database (port `5433`). Remember the next refresh overwrites it.

### 6h. Production checklist

- [ ] Staging and production both set up (§ 6d), each with its own passwords; the staging address asks for a password.
- [ ] `NODE_ENV=production`, the right `SITE_ENV` and `SITE_URL`, and `TRUST_PROXY=1` in each `.env`.
- [ ] The website connects as `hatsoff_web`; people edit as `hatsoff_editor` (or their own login, see `db/roles.sql`); the owner password is used only for setup and migrations.
- [ ] Daily backups of the production database and media, copied off the server; one test restore done.
- [ ] Uptime monitoring on `https://www.hatsoff-training.com/api/health`.
- [ ] Home page wording and alt texts reviewed (PROJECT_GUIDE.md § 15).

---

## 7. Environment variables

**`server/.env`**

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | none (required) | PostgreSQL connection string |
| `DATABASE_SSL` | `false` | `true` for hosted databases that need SSL |
| `PORT` | `4000` | HTTP port |
| `NODE_ENV` | `development` | `production` on the staging and production servers |
| `SITE_ENV` | `development` | `staging` hides the site from search engines and shows a "Staging" badge; `production` on the live site |
| `DATABASE_POOL_MAX` | `10` | Max simultaneous database connections |
| `SITE_URL` | empty | Public address, e.g. `https://www.hatsoff-training.com` (canonical links, social previews, sitemap) |
| `CORS_ORIGINS` | empty | Comma-separated origins, only if the website is on a different domain from the API |
| `API_CACHE_SECONDS` | `0` | Browser cache for API responses (`0` = edits show immediately) |
| `RATE_LIMIT_PER_MINUTE` | `300` | API requests per minute per IP (`0` = off) |
| `TRUST_PROXY` | `0` | Number of reverse proxies in front of the app (usually `1` in production) |

**`client/.env`** (optional): `VITE_API_BASE_URL`. Set it only when the API is hosted on a different domain.

---

## 8. Useful commands

| Command | What it does |
|---|---|
| `npm run install:all` | Install server + client dependencies |
| `npm run db:setup` | Recreate tables and load all content (**wipes data**) |
| `npm run db:migrate` | Apply new database structure changes from `db/migrations` (never deletes content; safe on servers) |
| `npm run db:seed` | Reload content only (**wipes content**) |
| `npm run db:setup:force` | Same as `db:setup`, allowed when `NODE_ENV=production` |
| `npm run dev:server` | Start the API with auto-restart |
| `npm run dev:client` | Start the website dev server |
| `npm run build` | Production build of the website |
| `npm start` | Start the API (and the built website, if `client/dist` exists) |
| `npm test` | 29 automated tests: API, website server, change history and undo, migrations, staging mode (needs a seeded database) |
| `docker compose up -d` / `stop` / `down -v` | Start / stop / delete the Docker database (`-v` deletes its data) |
| `docker compose exec db psql -U hatsoff` | Open a SQL prompt on the Docker database |

Inside `server/` the scripts are named `dev`, `start`, `db:setup`, `test`. Inside `client/` they are `dev`, `build`. The `dev:server` / `dev:client` names only exist in the **root** folder.

---

## 9. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `npm error Missing script: "dev:server"` | You are inside `server/` or `client/` | `cd` to the project root, or use `npm run dev` inside that folder |
| Browser shows a **different project** on :5173 | Another Vite app already uses port 5173; Hatsoff started on 5174 | Use the URL printed by `npm run dev:client`, stop the other app, or run `cd client && npx vite --port 5280 --strictPort` |
| **White page** / "Something went wrong" | A frontend error | Open the browser console (⌥⌘J / Ctrl+Shift+J) and read the red error |
| Page says *"Could not reach the server"* | API not running | Start `npm run dev:server` |
| *"The content database is unavailable"* (503) | PostgreSQL not running or wrong `DATABASE_URL` | `docker compose up -d`; check `server/.env` |
| `Invalid environment configuration` on server start | Missing or invalid variable | Copy `server/.env.example` to `server/.env` and fix the listed variable |
| `ECONNREFUSED 127.0.0.1:5432` during `db:setup` | Database not started | Start Docker Desktop, then `docker compose up -d` |
| `password authentication failed` | Credentials don't match | Fix `DATABASE_URL` (Homebrew: no password) |
| `port is already allocated` (Docker) | Another PostgreSQL already uses 5432 | Stop it, or change the left side of `"5432:5432"` in `docker-compose.yml` and the port in `DATABASE_URL` |
| `EADDRINUSE :::4000` | Something already uses port 4000 | Stop it, or set `PORT=4001` in `server/.env` and run `VITE_API_PROXY=http://localhost:4001 npm run dev:client` |
| Broken images | `server/public/media` empty | Step 4 |
| Old design after an update | Browser cache | Hard refresh: ⌘⇧R / Ctrl+Shift+R |
| `Refusing to run seed.sql with NODE_ENV=production` | Safety guard: it would delete all content | Back up, then `npm run db:setup:force` if you really mean it |
| `429 Too many requests` from the API | Rate limit reached | Raise `RATE_LIMIT_PER_MINUTE`; behind a proxy set `TRUST_PROXY=1` so users aren't all counted as one IP |
| `permission denied` / `must be owner` during `db:migrate` or `db:setup` on a server | They must run as the owner | Use the `-e DATABASE_URL=postgres://hatsoff:OWNER_PASSWORD@…` form from § 6d/6f |
| `Change #… cannot be undone: … was changed or deleted after it` | A newer edit exists for that row | Undo the newer change first (see `recent_changes`) |
| `must be owner of table …` in DBeaver | Editors can't change table structure | Structure changes go in a migration (`db/migrations`) |
| `npm audit` warnings in `client/` | Old dependency versions | Already updated to Vite 8 / React Router 7. Run `npm run install:all` again; don't use `npm audit fix --force` |

---

## 10. Editing content

All content is edited in the database, for example with DBeaver (see PROJECT_GUIDE.md § 14 for the table reference and more SQL examples):

```sql
UPDATE contact_details SET value = '080-25120101' WHERE label = 'Board No';
```

Refresh the site and the new number appears in the header bar, footer and Contact Us page.

### Change history and undo

Every addition, change and deletion in the content tables is recorded automatically in `change_history`: old and new values, which login made it, when, and from which program. Nothing extra is needed; it works the same from DBeaver, SQL or anything else.

See what changed, newest first:
```sql
SELECT * FROM recent_changes LIMIT 50;
```

| Column | Meaning |
|---|---|
| `id` | Number of the change; use it to undo |
| `changed_at`, `db_user` | When, and by which database login |
| `table_name`, `row_key` | Which row (its `id`, or the `key` in `site_settings`) |
| `action` | `INSERT` (added), `UPDATE` (changed), `DELETE` (removed) |
| `summary` | e.g. `value: 080-25120100 → 080-25120101` |
| `note` | e.g. `undo of change #12` |
| `txid` | Same number for everything saved together (one **Save** in DBeaver) |

Undo:
```sql
SELECT undo_change(123);        -- one change
SELECT undo_transaction(4567);  -- everything saved together (use this after deleting a page:
                                -- it brings back the page and all its sections and items)
```

- An undo is itself recorded, so it can be undone too.
- Undo is all or nothing, and refuses rather than overwrite newer work (e.g. if the row was edited again later). The message says what to undo first.
- Full history of one row: `SELECT * FROM recent_changes WHERE table_name = 'pages' AND row_key = '5';`
- Not recorded: loading the original content (`db:seed`), structure changes (migrations), and media files. Keep backups for those.
- Old history can be removed by the owner if it ever grows large: `DELETE FROM change_history WHERE changed_at < now() - interval '2 years';`

### Who can do what (servers)

| Login | Used by | Can |
|---|---|---|
| `hatsoff` (owner) | `db:setup`, `db:migrate` only | Everything. Don't use it for day-to-day editing |
| `hatsoff_editor` | People editing content | Add, change and delete content rows; read the history; undo. **Cannot** drop or empty tables, change their structure, or alter the history |
| `hatsoff_web` | The website | Read content only |

To record **who** made each change, give each person their own login instead of sharing `hatsoff_editor`: `CREATE ROLE jane LOGIN IN ROLE hatsoff_editor;` then `\password jane`. All logins are created by `db/roles.sql`.

> ⚠️ `npm run db:setup` (local only) replaces all content with the original. The change history is kept, but restoring from it isn't intended for a full reset; use a backup:
> `docker compose exec db pg_dump -U hatsoff --data-only hatsoff > content-backup.sql`

---

## 11. Project layout

```
Hatsoff/
├── README.md            setup and running (this file)
├── PROJECT_GUIDE.md     how the whole project works, with diagrams
├── package.json         root scripts (install:all, db:setup, dev:server, dev:client …)
├── docker-compose.yml   local PostgreSQL
├── Dockerfile           production image
├── client/              React + Tailwind website
├── server/              Express API (+ public/media files)
├── db/                  schema.sql, seed.sql, roles.sql (logins), migrations/ (structure changes)
└── scripts/             fetch-media.sh
```
