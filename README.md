# HATSOFF Helicopter Training — Website

A modern, database-driven rebuild of [www.hatsoff-training.com](https://www.hatsoff-training.com).

- **Frontend:** React 18 + React Router 7 + Tailwind CSS, built with Vite (`client/`)
- **Backend:** Express 4 JSON API (`server/`)
- **Database:** PostgreSQL. All site content (text, images, links, menus, contact details) lives in the database (`db/`)
- **Admin portal** at `/admin`: log in to change every text, image, link, menu and setting, with a formatting toolbar, a live preview before saving and drag-and-drop ordering; upload, rename and delete files (photos are resized automatically); see or undo every change. Forgotten passwords are reset by email
- **Chat assistant** on every page (the helicopter button): asks for the visitor's email and phone number, then answers from the website's own content with a link to the page; every enquiry is listed in the admin portal (§ 5d). A **Privacy Policy** page explains how that data is handled
- **Tests**: server tests and browser tests of the website, the chat and the portal (`npm test`)
- **API documentation** (Swagger / OpenAPI) at `/api/docs`. Admin logins are JWTs: a cookie in the portal, `Authorization: Bearer` for API tools

> **Documentation:**
> - **[ADMIN_PORTAL_GUIDE.md](ADMIN_PORTAL_GUIDE.md)** — Beginner-friendly walkthrough of every Admin Portal module with flow diagrams.
> - **[SHIPPED_SUMMARY.md](SHIPPED_SUMMARY.md)** — What was built earlier, what we shipped (Docker + Caddy + one-command scripts), and operational reference.
> - **[PROJECT_GUIDE.md](PROJECT_GUIDE.md)** — Deep technical architecture, database design, and code walkthrough.

---

## Quick start (TL;DR)

### Option 1: One-command Docker + Caddy start (recommended — no Node/Postgres install needed)

Runs the entire stack in Docker (**PostgreSQL** + auto-migrations/seed + **React/Express/Admin/Chat** + **Caddy** reverse proxy). If Docker is missing, installs **Colima** on macOS (Homebrew) or **Rancher Desktop** on Windows (`winget`), generates `JWT_SECRET`, fetches missing media, and starts everything:

**macOS:**
```bash
bash scripts/start.sh
```

**Windows (PowerShell):**
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1
```

Then open **http://localhost** (website), **http://localhost/admin** (Admin Portal), and **http://localhost/api/docs** (Swagger).  
Need an Admin login? Run `docker compose exec app npm run admin:create -- --email you@example.com --name "Your Name"`.

### Option 2: Local development (hot reload)

```bash
# 1. install dependencies
npm run install:all

# 2. configure
cp server/.env.example server/.env

# 3. start PostgreSQL only (Docker, exposed on 127.0.0.1:5432) and load the content
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db
npm run db:setup

# 4. get images / PDFs (only if server/public/media is empty)
bash scripts/fetch-media.sh

# 5. create your admin-portal login (asks for a password)
npm run admin:create -- --email you@example.com --name "Your Name"

# 6. run (two terminals)
npm run dev:server     # API on http://localhost:4000
npm run dev:client     # website on http://localhost:5173
```

| Open | For |
|---|---|
| **http://localhost:5173** | the website (the helicopter button at the bottom right is the chat assistant, § 5d) |
| **http://localhost:5173/admin** | the admin portal (§ 5a) |
| **http://localhost:5173/api/docs** | the API documentation (§ 5c) |

The rest of this file explains each step and what to do when something goes wrong.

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
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db
```

This starts PostgreSQL 16 on `127.0.0.1:5432` with user, password and database all set to `hatsoff`. The data is kept in a Docker volume, so it survives restarts. *(Plain `docker compose up -d` starts the full 4-container stack — PostgreSQL, auto-migrations, app, and Caddy — with PostgreSQL kept internal-only.)*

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

It creates the tables (`db/schema.sql`), applies the structure changes in `db/migrations` (for example the admin portal's tables), then loads the content (`db/seed.sql`). Expected output:
```
✔ Applied ../db/schema.sql
✔ Applied migration 0001_admin_portal.sql
✔ Applied migration 0002_password_reset.sql
✔ Applied migration 0003_chatbot.sql
✔ Applied migration 0004_privacy_policy.sql
✔ Applied ../db/seed.sql
```
Admin-portal logins are kept when you run it again; only the content is reloaded.

**Already had the project running before the admin portal?** Don't reload anything; just add the new tables:
```bash
npm run db:migrate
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
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db   # if using Docker for local DB
npm run dev:server        # terminal 1
npm run dev:client        # terminal 2
```

### 5a. Admin portal

Content is changed in the admin portal: **http://localhost:5173/admin** (on a server: `https://…/admin`).

**First time only**, create your login. It asks twice for a password of at least 12 characters:
```bash
npm run admin:create -- --email you@example.com --name "Your Name"
```
Then log in at `/admin` with that email and password.

| In the portal | What you can do |
|---|---|
| **Dashboard** | Quick links, the number of rows in each table, the latest changes |
| **Pages**, **Page sections**, **Section items**, **Home training cards** | Every page: title, header photo, search description, and each block of text, list, table, gallery, video and card. **Sections ›** and **Items ›** go one level deeper; **View** opens the page on the site. Drag rows by their handle to change the order |
| **Menus & links** | All menus (top bar, main menu, footer, tab strips, sitemap) and their dropdowns |
| **Site settings**, **Contact details**, **News items** | Logo, footer text, header button, on/off switches, phone numbers, address, press links |
| **Media library** | Upload images (JPG, PNG, WebP, GIF), PDFs and videos (MP4, WebM). Photos are resized to fit 2000 px, turned upright, and stripped of hidden camera and GPS details. Each file shows where it is used; **Rename** (links follow) and **Delete** (only when unused) both have **Undo**. Admins can also make the images already there web-sized. In any image or link field, **Choose…** / **File…** picks one |
| **Change history** | Every change, who made it and when. **Undo** one change, or **Undo all** for everything saved together |
| **Chat enquiries** | Everyone who left their email and phone number in the chat, with every question and how it was answered. Mark them *Contacted* or *Closed*, add notes, search, **Export (Excel)**; admins can delete one for good (§ 5d) |
| **Chat suggestions** | The buttons the chat offers after "How can I help you?" (drag to reorder). The chat's texts are under **Site settings** (keys starting with `chat_`) |
| **Users** (admins only) | Add people, choose their role, set a new password, deactivate them |
| **Your account** | Change your password |

- **Saving publishes straight away**: visitors see the change on their next page load. To hide something without deleting it, switch off **Visible on the site**.
- **Preview before saving:** in any editor, **Preview** shows the real page with your change, next to the form (or over it on a phone), and follows your typing. Switch between desktop, tablet and phone widths, or to another page. Nothing is saved until you press **Save changes**.
- **Order:** show one group (for example *Page sections* with the *Page* filter set, or a menu's *Dropdown links*) and drag rows by their ⠿ handle, or focus a handle and press Space, the arrow keys and Space. The new order is live at once, with **Undo**.
- **Formatting:** text blocks have a toolbar for **bold**, *italic*, links and lists (Ctrl/⌘ + B, I, K). It writes simple marks (`**bold**`, `*italic*`, `[text](/page)`, `- item`), so you can also type them, for example in DBeaver.
- **Deleting** asks first, and the message that follows has an **Undo** button. Deleting a page also deletes its sections and items; Undo brings them all back.
- **Roles:** *editors* change all content, upload files and undo changes; *admins* can also manage users. Users are never deleted, only deactivated, so the history always shows who did what.
- **Forgot your password?** Click it on the login page and you get an email with a link (it works once, for 60 minutes). In development nothing is emailed: the email is printed in the API terminal (`npm run dev:server`), so copy the link from there. On servers this needs the email settings (§ 6d step 3). An admin can also set a new password under **Users**, or run `npm run admin:password -- --email you@example.com`.
- A login lasts 12 hours. It's a JWT kept in a cookie that page scripts can't read. Logging out, changing your password, or an admin changing your role or deactivating you, logs you out on every device.

### 5b. Run the tests

Once, download the browser the tests use:
```bash
npm run test:setup
```
Then, with the database running:
```bash
npm test
```
This runs the server tests (`npm run test:server`, about 10 seconds) and then the browser tests (`npm run test:e2e`, about a minute), which click through the website, the chat and the admin portal in a real browser. Either can be run on its own.

The browser tests never touch your content or images: each run creates a throwaway database next to yours (`hatsoff_e2e`) and a temporary media folder, starts its own server on port 4400, and removes everything afterwards. If one fails, a screenshot and a report are in `client/test-results/e2e/` (open the report with `npx --prefix client playwright show-report client/test-results/e2e/report`).

### 5c. API documentation (Swagger)

**http://localhost:5173/api/docs** lists every API endpoint with its parameters and example answers, and lets you try each one in the browser (**Try it out**). The same description as an OpenAPI 3.1 file is at `/api/openapi.json`, for Postman, Insomnia or code generators.

- The public endpoints (`/api/site`, `/api/pages/{slug}` …) work straight away.
- For the admin endpoints, get a token: run **POST /admin/token** with your email and password, copy `access_token` from the answer, click **Authorize** and paste it under `bearerAuth`. All admin endpoints then work for 12 hours.
  (Alternatively log in at `/admin` in the same browser, click **Authorize** and enter `1` as `adminHeader`.)
- To switch the documentation off on a server, set `API_DOCS_ENABLED=false`.

The same token works in Postman, curl or your own scripts. Get one:
```bash
curl -s -X POST http://localhost:4000/api/admin/token -H 'Content-Type: application/json' -d '{"email":"you@example.com","password":"YOUR_PASSWORD"}'
```
then send it with every request:
```bash
curl -s http://localhost:4000/api/admin/me -H 'Authorization: Bearer PASTE_THE_ACCESS_TOKEN'
```

### 5d. Chat assistant (the helicopter button)

Every page of the website has a round button with a helicopter at the bottom right (**Ask us**). It opens a chat that:

1. greets the visitor and asks for their **email address**, then their **phone number** (with a short privacy note and a link to the **Privacy Policy** page);
2. asks **"How can I help you?"** and offers suggestion buttons (Training courses, Simulators, Facilities, Accommodation, Certificates, How to reach us, Contact us);
3. **answers from the website's own content**: for example *"I want to know about the accommodation"* gets the Accommodation page's text, its list of facilities, and an **Open the Accommodation page** button. A question matching several pages (such as *"Which training courses do you offer?"*) gets a link to each. Contact questions get the phone numbers and email; *"Where are you?"* gets the address and the route map;
4. passes on what the website can't answer (prices, dates, anything not on the site, *"call me"*): it tells the visitor the team will reply to their email, and shows the contact numbers.

Questions about the visitor's own data (*"What do you do with my phone number?"*, *"Do you use cookies?"*, *"Please delete my data"*) are answered from the Privacy Policy page. That page is used for nothing else: it mentions email, phone numbers and the route map, but *"What is your phone number?"* still gets the contact details.

It understands the visitor's own words for things ("hostel", "room" or "where can I stay" → Accommodation; "gym" → the gymnasium; "sim" → simulators). It uses no AI service: nothing is sent outside your server, there is no cost per question, and it never makes up facts, because every answer is text from a page. If a page changes in the admin portal, the chat answers with the new text within 30 seconds.

Try it: run the project (§ 5), open http://localhost:5173 and click the helicopter.

**In the admin portal:**
- **Chat enquiries** lists everyone who left their details, newest first: email, phone, where they started, every question, and **For the team** when the chat passed something on. Set the status (**New** → **Contacted** → **Closed**), add notes, search, or **Export (Excel)**. The dashboard shows how many are new.
- **Chat suggestions**: the buttons (text, the question each asks, and optionally the page to answer from). Drag to reorder; switch one off with **Visible on the site**.
- **Site settings** → keys starting with `chat_`: everything the chat says (`chat_greeting`, `chat_ask_email`, `chat_privacy_note`, `chat_ask_phone`, `chat_ask_help`, `chat_no_answer`, `chat_handoff`), its name (`chat_bot_name`), the text beside the button (`chat_launcher_label`), the link after the privacy note (`chat_privacy_url`, `chat_privacy_label`; an empty `chat_privacy_url` shows no link), and **`chat_enabled`** to switch the whole chat off. `{email}` in a text becomes the visitor's email address.
- **Pages** → `privacy-policy`: the Privacy Policy's text (one section per heading), like any other page.

**Email to the team:** set `CHAT_NOTIFY_EMAIL` in `server/.env` (e.g. `training@hatsoff-training.com`; several addresses separated by commas) and the email settings (§ 6d step 3). Each new visitor is then emailed with their email, phone and a link to Chat enquiries. In development the email is printed in the API terminal instead.

**Privacy:** the email addresses, phone numbers and questions are personal data. They're visible only in the admin portal (not to DBeaver editors), aren't copied into the change history, and are kept until someone deletes them. Delete an enquiry when the person asks (**Delete this enquiry**, admins), and regularly delete ones you no longer need. A visitor's browser remembers their details for 30 days, so they aren't asked again; **Start over** (↻) in the chat forgets them.

**Privacy Policy page** (`/privacy-policy`: under **Policies** in the top bar, in the footer, on the Sitemap, and linked from the chat). It says what the website collects and why, who sees it, how long it's kept, what's stored in the browser, and how to ask for a copy, a correction or deletion. ⚠️ **Its wording is a starting point, not legal advice: have it checked before going live**, then keep it true. For example, if you add analytics or a contact form, or start keeping enquiries for a set time, say so there and change its *Last updated* date.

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
| Database | its own, a copy of production's content | the real content, edited in the admin portal |
| Admin portal | `https://staging.hatsoff-training.com/admin`, its own users | `https://www.hatsoff-training.com/admin` |
| `SITE_ENV` | `staging` (hidden from Google, "Staging" badge on every page) | `production` |
| Media | its own copy of `server/public/media` | `server/public/media` (uploads are saved here) |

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

**3. Settings.** Create `/opt/hatsoff/$ENV/server/.env`. This is the staging version; for production use `SITE_ENV=production`, `hatsoff-production-db` (twice) and `https://www.hatsoff-training.com`:
```
NODE_ENV=production
SITE_ENV=staging
PORT=4000
DATABASE_URL=postgres://hatsoff_web:WEB_PASSWORD@hatsoff-staging-db:5432/hatsoff
ADMIN_DATABASE_URL=postgres://hatsoff_admin:ADMIN_PASSWORD@hatsoff-staging-db:5432/hatsoff
JWT_SECRET=PASTE_THE_OUTPUT_OF_openssl_rand_-hex_32
SITE_URL=https://staging.hatsoff-training.com
TRUST_PROXY=1
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=no-reply@hatsoff-training.com
SMTP_PASS=MAIL_PASSWORD
MAIL_FROM=HATSOFF Website <no-reply@hatsoff-training.com>
CHAT_NOTIFY_EMAIL=
```
- Choose `WEB_PASSWORD` and `ADMIN_PASSWORD` (strong, different); step 6 gives them to the logins.
- Create `JWT_SECRET` with `openssl rand -hex 32`, **a different one for each environment**. It signs the login tokens; without it the admin portal stays switched off.
- **Email** (for "Forgot your password?"): the SMTP details of a mailbox that may send email. Your email provider gives these, for example Google Workspace (`smtp.gmail.com`, port 587, an *app password*) or Microsoft 365 (`smtp.office365.com`, port 587); a sending service such as Amazon SES, Brevo or Mailgun works too. For port 465 also add `SMTP_SECURE=true`. Reset links point to `SITE_URL`, so it must be right. Without these settings everything else works, and an admin sets new passwords instead.
- **Chat enquiries by email** (optional): on production, set `CHAT_NOTIFY_EMAIL` to the address that should hear about each new chat visitor (needs the email settings above). Leave it empty on staging, so tests there don't email the team.
- On production, add `API_DOCS_ENABLED=false` if the API documentation shouldn't be public.

**4. Media.** From your laptop:
```bash
rsync -av ~/Desktop/Hatsoff/server/public/media/ root@SERVER_IP:/opt/hatsoff/staging/server/public/media/
```
(and again with `production` in the target path.) Then, on the server, let the website (which runs as user id 1000) save uploads there. Repeat this after every `rsync`:
```bash
sudo chown -R 1000:1000 /opt/hatsoff/$ENV/server/public/media
```

**5. Build, create the tables, load the content.** This runs as the owner, once, on an empty database:
```bash
docker build -t hatsoff-web:$ENV .
docker run --rm --network hatsoff-$ENV --env-file server/.env \
  -e DATABASE_URL="postgres://hatsoff:OWNER_PASSWORD@hatsoff-$ENV-db:5432/hatsoff" \
  hatsoff-web:$ENV npm run db:setup:force
```

**6. Database logins** for the website (`hatsoff_web`: reads content, and can only add chat enquiries), the admin portal (`hatsoff_admin`) and DBeaver (`hatsoff_editor`). The `\password` commands ask for a password: use `WEB_PASSWORD` and `ADMIN_PASSWORD` from step 3, and a new one for `hatsoff_editor`:
```bash
docker exec -i hatsoff-$ENV-db psql -U hatsoff -d hatsoff < db/roles.sql
docker exec -it hatsoff-$ENV-db psql -U hatsoff -d hatsoff -c '\password hatsoff_web'
docker exec -it hatsoff-$ENV-db psql -U hatsoff -d hatsoff -c '\password hatsoff_admin'
docker exec -it hatsoff-$ENV-db psql -U hatsoff -d hatsoff -c '\password hatsoff_editor'
```

**7. Start the website**
```bash
docker run -d --name hatsoff-$ENV-web --network hatsoff-$ENV --restart unless-stopped \
  --env-file server/.env \
  -v /opt/hatsoff/$ENV/server/public/media:/app/server/public/media hatsoff-web:$ENV
```

**8. The first admin-portal login.** It asks for a password:
```bash
docker run --rm -it --network hatsoff-$ENV --env-file server/.env hatsoff-web:$ENV \
  npm run admin:create -- --email you@example.com --name "Your Name"
```
Log in at `https://…/admin` and add everyone else under **Users**. Each environment has its own users.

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
  -v /opt/hatsoff/$ENV/server/public/media:/app/server/public/media hatsoff-web:$ENV
```
Check: `https://…/api/health` shows `"ok"`. **Never run `db:setup` / `db:seed` on a server again after step 5 of § 6d**; they replace all content.

> **The chat assistant** arrives with a normal deploy: `db:migrate` adds its tables, settings and buttons (migration 0003), and new permissions for `hatsoff_web` and `hatsoff_admin`. It is switched on straight away; to keep it hidden until you're ready, switch off `chat_enabled` under **Site settings** first. Optionally add `CHAT_NOTIFY_EMAIL` to production's `server/.env`.

> **The Privacy Policy page** arrives the same way: `db:migrate` adds it (migration 0004), with its links under **Policies** and on the Sitemap, and the chat's link to it. It never overwrites anything: a page, link or setting that already exists is kept as it is. Have its wording checked (§ 5d) before that deploy reaches production.

> **A server set up before the admin portal existed** needs these once, around its first deploy of this version: add `ADMIN_DATABASE_URL`, `JWT_SECRET` and the email settings to its `server/.env` (§ 6d step 3); run the `db/roles.sql` and `\password hatsoff_admin` commands (§ 6d step 6); run the `chown` from § 6d step 4; deploy as above (`db:migrate` adds the admin tables); then create the first login (§ 6d step 8). (If a server already has `SESSION_SECRET` from an earlier version, rename it to `JWT_SECRET`.)

### 6g. Content in each environment

- **Real content is edited on production only**, in the admin portal: `https://www.hatsoff-training.com/admin` (§ 5a). DBeaver also works, as `hatsoff_editor` (see § 10): use its **SSH** tab with SSH host = the server, database host `127.0.0.1`, port `5432` for production or `5433` for staging. Every edit, from either, is recorded in the change history and can be undone.
- **Uploaded files** are saved in that environment's media folder. Copy production's to staging together with the content (below).
- **Images that were there before** (copied with `rsync`) can be made web-sized from the portal: **Media library → Make existing images web-sized → Check images** (admins). The originals are kept in `media/.originals`; delete that folder once you're happy. Deleted files wait 30 days in `media/.trash`. Neither folder is ever shown on the site.
- **Staging's content is a copy.** Refresh it from production before testing a release. It overwrites staging's content (not its history):
  ```bash
  docker exec hatsoff-production-db pg_dump -U hatsoff --data-only --disable-triggers \
    -t site_settings -t nav_links -t pages -t page_sections -t section_items \
    -t home_highlights -t news_items -t contact_details hatsoff > /tmp/content.sql
  docker exec hatsoff-staging-db psql -U hatsoff -d hatsoff -c "TRUNCATE site_settings, nav_links, pages, page_sections, section_items, home_highlights, news_items, contact_details RESTART IDENTITY CASCADE"
  docker exec -i hatsoff-staging-db psql -U hatsoff -d hatsoff -v ON_ERROR_STOP=1 < /tmp/content.sql > /dev/null
  ```
  `pg_dump` warns about "circular foreign-key constraints on nav_links"; that's expected and harmless here. Then copy the media files (it adds and updates files, and deletes none):
  ```bash
  sudo rsync -a /opt/hatsoff/production/server/public/media/ /opt/hatsoff/staging/server/public/media/
  sudo chown -R 1000:1000 /opt/hatsoff/staging/server/public/media
  ```
  Admin-portal users are not copied: each environment keeps its own.
- To try out content on staging, edit staging's database (port `5433`). Remember the next refresh overwrites it.

### 6h. Production checklist

- [ ] Staging and production both set up (§ 6d), each with its own passwords; the staging address asks for a password.
- [ ] `NODE_ENV=production`, the right `SITE_ENV` and `SITE_URL`, and `TRUST_PROXY=1` in each `.env`.
- [ ] The website connects as `hatsoff_web` and the admin portal as `hatsoff_admin` (`ADMIN_DATABASE_URL`); the owner password is used only for setup and migrations.
- [ ] `JWT_SECRET` set, different on staging and production; the first admin created (§ 6d step 8); every person has their own portal login.
- [ ] Email settings in place, and "Forgot your password?" tried once on each environment (the link must open that environment's address).
- [ ] The media folder is writable by the website (`chown -R 1000:1000`, no `:ro`) and is part of the daily backup: uploads are only there.
- [ ] Decided whether the API documentation stays public on production (`API_DOCS_ENABLED=false` hides it).
- [ ] The chat assistant tried on production (helicopter button): its texts and buttons reviewed (**Site settings** `chat_…`, **Chat suggestions**), `CHAT_NOTIFY_EMAIL` set if the team wants an email per enquiry, and someone checks **Chat enquiries** regularly.
- [ ] The **Privacy Policy** page checked by whoever looks after legal matters, with the right *Last updated* date (**Pages** → `privacy-policy`).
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
| `JWT_SECRET` | empty | Signs the admin login tokens (JWT, HS256); 32+ characters (`openssl rand -hex 32`). **Required on servers**, different per environment; without it the portal is off. Changing it logs everyone out |
| `ADMIN_DATABASE_URL` | empty (= `DATABASE_URL`) | Database login of the admin portal; `hatsoff_admin` on servers |
| `MAX_UPLOAD_MB` | `25` | Largest file the media library accepts |
| `IMAGE_MAX_PX` | `2000` | Uploaded JPG/PNG/WebP photos are scaled down to fit this many pixels (`0` = keep as uploaded) |
| `MEDIA_DIR` | empty | Where the media folder is; empty = `server/public/media` |
| `LOGIN_LIMIT_PER_15_MIN` | `10` | Admin login attempts per 15 minutes per IP address |
| `API_DOCS_ENABLED` | `true` | Swagger documentation at `/api/docs` and `/api/openapi.json` |
| `SMTP_HOST` | empty | Mail server for password-reset emails. Empty: emails are printed in the API log (development); on servers "Forgot your password?" is then off |
| `SMTP_PORT` | `587` | `587` (STARTTLS) or `465` (with `SMTP_SECURE=true`) |
| `SMTP_SECURE` | `false` | `true` for TLS from the start (port 465) |
| `SMTP_USER` / `SMTP_PASS` | empty | Login of the sending mailbox |
| `MAIL_FROM` | `SMTP_USER` | Sender, e.g. `HATSOFF Website <no-reply@hatsoff-training.com>` |
| `CHAT_NOTIFY_EMAIL` | empty | Who is emailed about each new chat visitor (§ 5d); several: separate with commas. Needs the SMTP settings. Empty = no email (the enquiries are always in the admin portal) |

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
| `npm run admin:create -- --email … --name "…" [--role editor]` | Create an admin-portal login (asks for the password; role `admin` unless `--role editor`) |
| `npm run admin:password -- --email …` | Set a new password for a portal login (and reactivate it) |
| `npm run admin:list` | List the portal logins |
| `npm run media:optimize` | Lists the images in the media folder that are too large or would get much smaller; `-- --apply` makes them web-sized (originals kept in `media/.originals`) |
| `npm test` | All tests: server tests, then browser tests (§ 5b) |
| `npm run test:server` | 89 server tests: public API, chat assistant and chat enquiries, admin API (logins, JWT, password reset, uploads, reordering, preview, media), API documentation, website server, change history and undo, migrations, staging mode (needs a migrated, seeded database, and the media files from § 4 for one test). Never sends real email |
| `npm run test:e2e` | 33 browser tests of the website, the chat and the admin portal, on a throwaway database and media folder |
| `npm run test:setup` | Once: download the browser for the browser tests |
| `docker compose up -d --build` / `down` / `down -v` | Start / stop / reset the full Docker stack (`db`, `db-init`, `app`, `caddy`; `-v` deletes database & TLS data) |
| `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db` | Start PostgreSQL only on `127.0.0.1:5432` for local hot-reload development |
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
| *"The content database is unavailable"* (503) | PostgreSQL not running or wrong `DATABASE_URL` | `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db`; check `server/.env` |
| `Invalid environment configuration` on server start | Missing or invalid variable | Copy `server/.env.example` to `server/.env` and fix the listed variable |
| `ECONNREFUSED 127.0.0.1:5432` during `db:setup` | Database not started or port 5432 not exposed | Start Docker, then `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db` |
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
| Admin login says *"The admin portal is switched off: set JWT_SECRET"* | `NODE_ENV=production` without `JWT_SECRET` | Add `JWT_SECRET=` + the output of `openssl rand -hex 32` to `server/.env`, restart |
| *"Password reset by email is not set up on this server"* | `SMTP_HOST` or `SITE_URL` missing (servers) | Add the email settings and `SITE_URL` (§ 6d step 3), restart. The server log warns about this at startup |
| The reset email doesn't arrive | Spam folder, wrong address, or wrong SMTP settings | Check spam. The server log shows `Password-reset email failed: …` with the mail server's reason. Gmail/Microsoft 365 need an *app password*, and `MAIL_FROM` must be an address the mailbox may send as |
| Reset email in development? | Nothing is sent without `SMTP_HOST` | It's printed in the `npm run dev:server` terminal; open the link from there |
| *"This reset link is invalid, has already been used or has expired"* | Older than 60 minutes, used already, or a newer link was requested | Ask for a new link and use the newest email |
| API tool gets `401 The token is invalid or has expired` | Token older than 12 hours, or you logged out / changed your password | Get a new one from `POST /api/admin/token` |
| *"Wrong email or password"* although it's right | Login deactivated, or it belongs to the other environment | Ask an admin (**Users**), or `npm run admin:password -- --email …`, which also reactivates it |
| *"Too many login attempts"* | 10 tries in 15 minutes from one address | Wait 15 minutes. Behind a proxy, `TRUST_PROXY=1` so people aren't all counted as one address |
| *"The media folder is read-only on this server…"* when uploading | The website can't write to `server/public/media` | Server: `sudo chown -R 1000:1000 /opt/hatsoff/$ENV/server/public/media`, and start the container without `:ro` (§ 6f) |
| `relation "admin_users" does not exist` | The admin migration hasn't run | `npm run db:migrate` (servers: § 6f) |
| Logged out of the portal | 12 hours passed, or your password/role changed, or `JWT_SECRET` changed | Log in again |
| `/api/docs` gives 404 | `API_DOCS_ENABLED=false` | Set it to `true` and restart |
| No drag handles in a list | The list mixes groups (e.g. sections of several pages), or a search is active | Set the filter it suggests (e.g. one *Page*), clear the search |
| Preview says *"This change can't be shown yet: …"* | The change couldn't be saved either (e.g. a required field is empty) | Fix the field it names |
| *"… is still in use"* when deleting a file | Pages or settings still use it | The dialog lists them: change those first, or rename the file instead |
| Browser tests: *"Could not create the test database"* | Your database user may not create databases | As a superuser: `ALTER ROLE hatsoff CREATEDB` (Docker's user already can), or set `E2E_DATABASE_URL` to an empty database the tests may use |
| Browser tests: *"Executable doesn't exist"* | The test browser isn't installed | `npm run test:setup` |
| Browser tests: *"The test server did not start"* / port 4400 in use | Something else uses port 4400 | `E2E_PORT=4410 npm run test:e2e` |
| No helicopter (chat) button on the website | `chat_enabled` isn't `true`, or `npm run db:migrate` hasn't run (no chat settings yet) | **Site settings** → `chat_enabled` → on; on a server, deploy (§ 6f) |
| No Privacy Policy page (404), or no "Read our privacy policy" link in the chat | `npm run db:migrate` hasn't run (migration 0004), or `chat_privacy_url` is empty | Run it (on a server: deploy, § 6f), or fill in **Site settings** → `chat_privacy_url` |
| The chat says *"The chat isn't available right now"* | `JWT_SECRET` is missing on this server (it also signs the chat's tokens) | Set `JWT_SECRET` (§ 6d step 3), restart |
| The chat answers the wrong page, or "I couldn't find that" for something on the site | It matches words; the visitor used a word the site doesn't | Teach it the word in `server/src/chat/text.js` (`SYNONYM_GROUPS`), or add a **Chat suggestions** button for that page (PROJECT_GUIDE.md § 14) |
| Chat enquiries aren't emailed to the team | `CHAT_NOTIFY_EMAIL` or the email settings missing; only *new* visitors are emailed | Set both (§ 6d step 3), restart; the server log says `Could not email the chat enquiry…` with the mail server's reason |
| *"Too many attempts"* in the chat | 10 attempts to leave details per hour per IP address (60 questions per 10 minutes) | Wait; it protects against spam robots |

---

## 10. Editing content

Use the **admin portal** (§ 5a): everything on the site can be changed there.

The database can also be edited directly, for example with DBeaver (see PROJECT_GUIDE.md § 14 for the table reference and more SQL examples):

```sql
UPDATE contact_details SET value = '080-25120101' WHERE label = 'Board No';
```

Either way, refresh the site and the new number appears in the header bar, footer and Contact Us page. In text blocks, `**bold**`, `*italic*`, `[link text](/page)` and lines starting with `- ` (a list) are shown formatted, whichever way you edit.

### Change history and undo

Every addition, change and deletion in the content tables is recorded automatically in `change_history`: old and new values, who made it, when, and from which program. Nothing extra is needed; it works the same from the admin portal, DBeaver, SQL or anything else.

In the admin portal it's the **Change history** page, with **Undo** buttons. In SQL, see what changed, newest first:
```sql
SELECT * FROM recent_changes LIMIT 50;
```

| Column | Meaning |
|---|---|
| `id` | Number of the change; use it to undo |
| `changed_at`, `db_user`, `app_user` | When, which database login, and which admin-portal user (empty for DBeaver/SQL edits) |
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
| `hatsoff_admin` | The admin portal (`ADMIN_DATABASE_URL`) | Add, change and delete content rows; read the history; undo; manage portal users; read, update and delete chat enquiries. **Cannot** change table structure, delete portal users, or alter the history |
| `hatsoff_editor` | People editing in DBeaver | Add, change and delete content rows; read the history; undo. **Cannot** drop or empty tables, change their structure, alter the history, or see chat enquiries |
| `hatsoff_web` | The website | Read content; add chat enquiries (a visitor's email, phone and questions). **Cannot** read them back or change content |

These are *database* logins, created by `db/roles.sql`. People log in to the admin portal with their own portal login (§ 5a), and the history shows their email. For DBeaver, to record **who** made each change, give each person their own database login instead of sharing `hatsoff_editor`: `CREATE ROLE jane LOGIN IN ROLE hatsoff_editor;` then `\password jane`.

> ⚠️ `npm run db:setup` (local only) replaces all content with the original. The change history is kept, but restoring from it isn't intended for a full reset; use a backup:
> `docker compose exec db pg_dump -U hatsoff --data-only hatsoff > content-backup.sql`

---

## 11. Project layout

```
Hatsoff/
├── README.md                setup, local dev, and staging/production deployment (this file)
├── ADMIN_PORTAL_GUIDE.md    complete end-to-end Admin Portal handbook (all 15 modules)
├── SHIPPED_SUMMARY.md       project timeline, Docker/Caddy architecture, and ops reference
├── PROJECT_GUIDE.md         deep technical architecture, database design, and code walkthrough
├── package.json             root scripts (install:all, db:setup, dev:server, dev:client …)
├── .env.example             root Docker Compose & Caddy environment template
├── docker-compose.yml       full-stack Docker Compose (PostgreSQL + db-init + app + Caddy)
├── docker-compose.dev.yml   local hot-reload override exposing PostgreSQL on 127.0.0.1:5432
├── Caddyfile                env-driven Caddy reverse proxy (local HTTP / auto Let's Encrypt HTTPS)
├── Dockerfile               multi-stage production image (builds React + runs Express API)
├── client/                  React + Tailwind website (src/admin: the admin portal; src/components/chat: the
│                            chat assistant; e2e: browser tests)
├── server/                  Express API (src/admin: admin API, src/chat: chat assistant, src/openapi.js:
│                            API docs; public/media files)
├── db/                      schema.sql, seed.sql, roles.sql (logins), migrations/ (structure changes)
└── scripts/                 start.sh (macOS), start.ps1 (Windows), fetch-media.sh (media downloader)
```
