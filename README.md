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

Expected output:
```
✔ Applied ../db/schema.sql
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

## 6. Run in production mode

```bash
npm run build                    # builds client/dist
NODE_ENV=production npm start    # one server: website + /api + /media on PORT
```
Windows PowerShell: `$env:NODE_ENV="production"; npm start`

Open http://localhost:4000. In production mode the server also provides `/robots.txt`, `/sitemap.xml`, the right page title and description in each page's HTML for Google and link previews, real 404s for unknown pages, and 301 redirects from old `.html` addresses.

### Deploying with Docker

```bash
docker build -t hatsoff-web .
docker run -d -p 4000:4000 --env-file server/.env \
  -v "$PWD/server/public/media:/app/server/public/media:ro" hatsoff-web
```

The image builds the website, installs only production dependencies, runs as a non-root user and has a health check (`/api/health`). Media files are mounted as a volume.

### First deployment: loading the content

The database scripts **delete all content**, so with `NODE_ENV=production` they refuse to run unless you force them:

```bash
npm run db:setup:force      # only on an empty / new database
```

### Production checklist

- [ ] HTTPS in front of the app (nginx, Caddy, a load balancer or the host's built-in TLS); set `TRUST_PROXY=1` when behind one.
- [ ] `NODE_ENV=production` and `SITE_URL=https://your-domain`.
- [ ] A **read-only** database user for the app: run `db/roles.sql` once (change its password) and use that user in `DATABASE_URL`. Keep the owner account for loading and editing content.
- [ ] Daily database backups (`pg_dump`), or your provider's automatic backups.
- [ ] `server/public/media` copied to the server (or a mounted volume) and included in backups.
- [ ] Uptime monitoring on `https://your-domain/api/health`.
- [ ] Review the home page wording and alt texts (see PROJECT_GUIDE.md § 15).

---

## 7. Environment variables

**`server/.env`**

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | none (required) | PostgreSQL connection string |
| `DATABASE_SSL` | `false` | `true` for hosted databases that need SSL |
| `PORT` | `4000` | HTTP port |
| `NODE_ENV` | `development` | `production` for deployment |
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
| `npm run db:seed` | Reload content only (**wipes content**) |
| `npm run db:setup:force` | Same as `db:setup`, allowed when `NODE_ENV=production` |
| `npm run dev:server` | Start the API with auto-restart |
| `npm run dev:client` | Start the website dev server |
| `npm run build` | Production build of the website |
| `npm start` | Start the API (and the built website, if `client/dist` exists) |
| `npm test` | 17 automated tests for the API and website server (needs a seeded database) |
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
| `npm audit` warnings in `client/` | Old dependency versions | Already updated to Vite 8 / React Router 7. Run `npm run install:all` again; don't use `npm audit fix --force` |

---

## 10. Editing content

All content is edited in the database. A quick example:

```sql
UPDATE contact_details SET value = '080-25120101' WHERE label = 'Board No';
```

Refresh the site and the new number appears in the header bar, footer and Contact Us page.

The full table reference, section types, more SQL examples and how to add pages are in **[PROJECT_GUIDE.md § 5 and § 14](PROJECT_GUIDE.md#14-how-to-make-common-changes)**.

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
├── db/                  schema.sql, seed.sql, roles.sql (read-only user)
└── scripts/             fetch-media.sh
```
