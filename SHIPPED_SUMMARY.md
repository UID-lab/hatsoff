# HATSOFF Website — Project History & What Was Shipped

This document summarizes **what was built earlier** across the HATSOFF website rebuild and **what we shipped** to deliver a complete, single-command Docker + Caddy deployment of the full v4.2 platform.

For day-to-day usage of the Admin Portal (`/admin`), see **[ADMIN_PORTAL_GUIDE.md](ADMIN_PORTAL_GUIDE.md)**.  
For deep technical internals, see **[PROJECT_GUIDE.md](PROJECT_GUIDE.md)** and **[README.md](README.md)**.

---

## 1. Timeline: What Was Built Earlier vs. What We Shipped

```mermaid
flowchart TB
    P1["Phase 1 (Nov 25-27): Core Website Rebuild<br/>React 18 + Tailwind + Express 4 + PostgreSQL (8 tables)<br/>SSR SEO tags, /media serving, multi-stage Dockerfile"]
    P2["Phase 2 (Nov 29): Audit History, Migrations & Staging<br/>change_history triggers, db/migrations runner,<br/>SITE_ENV staging mode & read-only/admin DB roles"]
    P3["Phase 3 (Nov 30): Admin Portal v3 & Media Tools<br/>/admin SPA, JWT auth, live side-by-side Preview,<br/>drag-and-drop reorder, Media Library + Sharp optimizer,<br/>Swagger /api/docs, Playwright E2E suite"]
    P4["Phase 4 (Nov 30): Chat Assistant & Privacy v4.2<br/>Website helicopter chat widget, lead capture,<br/>Chat Enquiries inbox + Excel export, Privacy Policy"]
    P5["Shipped Now (Dec 1): Full-Stack Docker, Caddy & One-Command Bootstrap<br/>Workspace upgraded to v4.2, db + db-init + app + Caddy Compose stack,<br/>env-driven HTTPS, macOS Colima & Windows Rancher Desktop scripts,<br/>local HTTP CSP & cookie fixes, verified live"]

    P1 --> P2 --> P3 --> P4 --> P5
```

---

## 2. What Was Built Earlier (Baseline up to v4.2)

### A. Modern Database-Driven Website
- **Frontend (`client/`):** React 18, React Router 7, Tailwind CSS 3, Vite 8, self-hosted Inter & Barlow fonts (`@fontsource`). Zero hardcoded page copy — all text, images, tables, galleries, and menus are rendered dynamically from PostgreSQL.
- **Backend (`server/`):** Express 4 JSON API (`GET /api/*`), `zod` input/config validation, `helmet` security headers, gzip compression, rate limiting, and `morgan` logging.
- **SEO & Legacy Compatibility (`server/src/seo.js`):** Server-injected `<title>`, meta description, canonical link, and Open Graph tags; generated `/robots.txt` and `/sitemap.xml`; HTTP `301` redirects from old `.html` URLs (e.g., `/facilities.html` -> `/facilities`).
- **Core Content Schema (`db/schema.sql`, `db/seed.sql`):** 8 content tables (`pages`, `page_sections`, `section_items`, `home_highlights`, `nav_links`, `site_settings`, `contact_details`, `news_items`) covering 21 pages and 16 section block types.

### B. Change History, Migrations & Staging
- **Audit Trail (`change_history` table):** PostgreSQL triggers record every `INSERT`, `UPDATE`, and `DELETE` along with the editor's email, timestamp, before/after JSON snapshots, and transaction ID (`txid`).
- **Safe Migrations (`db/migrations/0001..0004`, `server/src/db/migrate.js`):** Transactional, numbered SQL migrations tracked in `schema_migrations` so schema updates never wipe live content.
- **Staging Mode (`SITE_ENV=staging`):** Adds `X-Robots-Tag: noindex, nofollow` and displays a clear environment indicator in the Admin Portal.
- **Least-Privilege Roles (`db/roles.sql`):** Supports separate `hatsoff_web` (read-only) and `hatsoff_admin` (content write) PostgreSQL accounts.

### C. Admin Portal (`/admin`) & API Documentation
- **Authentication & Roles (`server/src/admin/auth.js`, `session.js`, `passwordReset.js`):** HS256 JWT stored in an `HttpOnly` `SameSite=Strict` cookie (plus `Authorization: Bearer` support for Swagger/scripts), `X-Hatsoff-Admin` CSRF header check, `admin` vs `editor` roles, session revocation (`session_version`), and email-based password reset via SMTP (`nodemailer`).
- **Content Editor (`TablePage.jsx`, `RowEditor.jsx`, `fields.jsx`):** Full CRUD for all 9 editable tables, inline rich-text formatting toolbar (bold, italic, links, bullet/numbered lists), drag-and-drop row reordering (`@dnd-kit`), and instant one-click Undo.
- **Live Side-by-Side Preview (`PreviewPane.jsx`, `POST /api/admin/preview`):** Renders unsaved edits on the real website in Desktop (`1280px`), Tablet (`820px`), and Phone (`390px`) frames by applying the draft inside a rolled-back database transaction.
- **Media Library (`MediaPage.jsx`, `MediaLibrary.jsx`, `server/src/admin/media.js`):** Drag-and-drop uploads for images/PDFs/videos, automatic image scaling via `sharp`, usage tracking across all tables, safe rename (rewrites DB links atomically), 30-day soft-delete `.trash`, and admin bulk image optimization (keeps originals in `.originals`).
- **OpenAPI / Swagger (`/api/docs`, `/api/openapi.json`):** Full interactive API documentation.
- **Automated Tests:** Server integration tests (`server/test/*.test.js`) and Playwright browser E2E tests (`client/e2e/*.spec.js`).

### D. Chat Assistant & Privacy Policy (v4.2)
- **Public Chat Widget (`client/src/components/chat/`, `server/src/chat/`):** Floating helicopter launcher on every page; collects visitor email & phone, answers questions from live website content, flags pricing/booking/unmatched questions as **For the team**, and optionally emails `CHAT_NOTIFY_EMAIL`.
- **Chat Enquiries Inbox (`/admin/chat`):** Track leads (`New` -> `Contacted` -> `Closed`), add internal team notes, view conversation outcomes, export to Excel/CSV, and permanently delete enquiries on privacy requests (Admin only).
- **Privacy Policy (`db/migrations/0004_privacy_policy.sql`):** Dedicated `/privacy-policy` page linked from the chat widget.

---

## 3. What We Shipped Today

Before our changes, the workspace only had a local PostgreSQL-only `docker-compose.yml` (on an older Nov 27 snapshot), no reverse proxy, manual setup steps, missing PDF/gallery media locally, and no cross-platform zero-prerequisite launcher.

### Summary of Deliverables

| Area | Files Added / Updated | What It Delivers |
|---|---|---|
| **Workspace Upgrade** | `client/`, `server/`, `db/`, `package.json`, `PROJECT_GUIDE.md` | Upgraded workspace cleanly from the Nov 27 snapshot to the complete **v4.2** release (Admin Portal, Chatbot, Migrations, History, Privacy Policy, Swagger) while preserving existing media and database data. |
| **Full-Stack Docker Compose** | `docker-compose.yml`, `docker-compose.dev.yml`, `.env.example`, `.dockerignore` | Runs all services together on an internal network: `db` (PostgreSQL 16, no host port exposed), `db-init` (one-shot auto-setup on fresh DB / auto-migrate on existing DB), `app` (React + Express + Admin + Chat with writable `server/public/media` mount and healthcheck), and `caddy` (only public entry point on ports `80`/`443`). Includes `docker-compose.dev.yml` override for local hot-reload development (`127.0.0.1:5432`). |
| **Caddy Reverse Proxy** | `Caddyfile` | Env-driven reverse proxy (`{$SITE_DOMAIN::80}`) with `zstd` + `gzip` compression, legacy URL redirects (`/root-map.html` -> `/route-map`, `/pdf/*` -> `/media/pdf/*`, `/images/*` -> `/media/images/*`), `X-Forwarded-*` headers (`TRUST_PROXY=1`), persistent `caddy_data`/`caddy_config` volumes, HTTP on `http://localhost` by default, and automatic Let's Encrypt HTTPS + HTTP/3 when `SITE_DOMAIN` is set. |
| **Single-Command macOS Launcher** | `scripts/start.sh` | Checks Docker -> if missing, installs Homebrew + **Colima** + Docker CLI + Compose + Buildx, wires CLI plugins, starts Colima -> creates `.env` & auto-generates `JWT_SECRET` -> downloads missing media -> builds & starts Compose -> waits for `/api/health` through Caddy. |
| **Single-Command Windows Launcher** | `scripts/start.ps1` | Checks Docker -> if missing, installs **Rancher Desktop** (`moby` engine) via `winget` and starts it -> creates `.env` & auto-generates `JWT_SECRET` -> downloads missing media natively in PowerShell (no Git Bash needed) -> builds & starts Compose -> waits for `/api/health`. |
| **Local HTTP & Production Compatibility** | `server/src/app.js`, `server/src/admin/session.js` | Scoped Helmet `upgrade-insecure-requests` and Admin `Secure` cookie flag to HTTPS (`req.secure` or `SITE_URL=https://...`) so both local HTTP (`http://localhost`, including Safari) and production HTTPS work seamlessly. |
| **Cleanup & Media** | Removed `server/Untitled`; populated `server/public/media/` | Removed stray duplicate env file and downloaded all missing images and PDFs. |
| **Documentation** | `README.md`, `PROJECT_GUIDE.md`, `SHIPPED_SUMMARY.md`, `ADMIN_PORTAL_GUIDE.md` | Updated README and PROJECT_GUIDE for the full-stack Docker/Caddy + local dev override setup, added this delivery summary, and wrote the complete end-to-end Admin Portal handbook covering all 15 modules. |

---

## 4. Production & Local Architecture

```mermaid
flowchart LR
    User["Visitor / Admin Browser"] -->|"HTTP :80 / HTTPS :443 (+ HTTP/3 UDP)"| Caddy["caddy<br/>(caddy:2-alpine)<br/>Caddyfile + TLS volumes"]
    Caddy -->|"reverse_proxy app:4000<br/>(X-Forwarded-For / Proto)"| App["app<br/>(React SPA + Admin UI +<br/>Express API + Chatbot)"]
    App -->|"SQL :5432<br/>(internal Docker network)"| DB["db<br/>(postgres:16-alpine)<br/>hatsoff-pgdata volume"]
    Init["db-init<br/>(one-shot startup)"] -.->|"Fresh DB: schema+migrate+seed<br/>Existing DB: db:migrate only"| DB
    Media["./server/public/media<br/>(read-write bind mount)"] <-->|"Serves /media + saves<br/>Admin Portal uploads"| App
```

### Single-Command Bootstrap Flow (`scripts/start.sh` / `scripts/start.ps1`)

```mermaid
flowchart TD
    Start["Run single command<br/>macOS: bash scripts/start.sh<br/>Windows: .\\scripts\\start.ps1"] --> CheckDocker{"Docker daemon<br/>reachable?"}
    CheckDocker -->|"Yes"| EnvStep
    CheckDocker -->|"No (macOS)"| MacInstall["Start Colima / Docker Desktop<br/>or install Homebrew + Colima +<br/>Docker CLI + Compose + Buildx"]
    CheckDocker -->|"No (Windows)"| WinInstall["Start Rancher Desktop / Docker<br/>or install Rancher Desktop (moby)<br/>via winget"]
    MacInstall --> EnvStep["Create .env from .env.example<br/>and auto-generate JWT_SECRET"]
    WinInstall --> EnvStep
    EnvStep --> MediaStep{"All media files<br/>present?"}
    MediaStep -->|"No"| FetchMedia["Download missing images,<br/>PDFs & video"]
    MediaStep -->|"Yes"| ComposeUp
    FetchMedia --> ComposeUp["docker compose up -d --build<br/>(db -> db-init -> app -> caddy)"]
    ComposeUp --> Health["Wait for GET /api/health = 200<br/>through Caddy"]
    Health --> Ready["Live at http://localhost<br/>Admin at http://localhost/admin<br/>Docs at http://localhost/api/docs"]
```

---

## 5. Verification Performed

All checks were executed against the running Docker + Caddy stack on macOS (Colima):

- **Single-command launch (`bash scripts/start.sh`):** Auto-generated `JWT_SECRET`, verified media, built `hatsoff-app:latest`, ran `db-init` (`Database structure is up to date`), and brought `db`, `app`, and `caddy` up cleanly.
- **Container network isolation (`docker compose ps`):** Only `caddy` publishes host ports (`80/tcp`, `443/tcp`, `443/udp`); `db` (`5432/tcp`) and `app` (`4000/tcp`) remain internal-only.
- **Caddy config validation:** `docker compose exec -T caddy caddy validate --config /etc/caddy/Caddyfile` -> `Valid configuration`.
- **Live endpoints through Caddy (`Via: 1.1 Caddy`):**
  - `GET http://localhost/api/health` -> `200 OK` (`{"status":"ok","database":"ok"}`)
  - `GET http://localhost/` -> `200 OK` (SSR `<title>Hatsoff Helicopter Training PVT.LTD.</title>`, CSP without `upgrade-insecure-requests`)
  - `GET http://localhost/facilities` and `/privacy-policy` -> `200 OK`
  - `GET http://localhost/admin` -> `200 OK` (Admin Portal SPA)
  - `GET http://localhost/api/admin/me` -> `401` (JWT auth active)
  - `GET http://localhost/api/docs/` and `/api/openapi.json` -> `200 OK` (Swagger UI & OpenAPI spec)
  - `GET http://localhost/media/images/logo.jpg` and `/media/pdf/brochure_hatsoff.pdf` -> `200 OK`
- **Writable media inside container:** Confirmed `/app/server/public/media` is writable by the `node` user inside `app` for Admin Portal uploads.

---

## 6. Quick Operational Reference

| Task | Command |
|---|---|
| **Start everything (macOS)** | `bash scripts/start.sh` |
| **Start everything (Windows)** | `powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1` |
| **View live logs** | `docker compose logs -f` |
| **Stop containers (keeps data)** | `docker compose down` |
| **Reset DB completely & re-seed** | `docker compose down -v && docker compose up -d` |
| **Create an Admin Portal user** | `docker compose exec app npm run admin:create -- --email user@example.com --name "Full Name"` |
| **List Admin Portal users** | `docker compose exec app npm run admin:list` |
| **Back up database** | `docker compose exec db pg_dump -U hatsoff hatsoff > hatsoff-backup.sql` |
| **Switch to Production HTTPS** | In `.env`, set `POSTGRES_PASSWORD`, `SITE_DOMAIN=www.hatsoff-training.com`, `SITE_URL=https://www.hatsoff-training.com` (and optionally `ACME_EMAIL` + uncomment `email` in `Caddyfile`), then run `docker compose up -d`. |
