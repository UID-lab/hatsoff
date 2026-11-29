# HATSOFF Website: Project Guide

This guide explains how the HATSOFF Helicopter Training website works from start to finish: what each part does, how a page gets from the database to the screen, and where to change things. For installing and running the project, see the [README](README.md).

**Contents**

1. [What this project is](#1-what-this-project-is)
2. [The big picture](#2-the-big-picture)
3. [Technology stack](#3-technology-stack)
4. [Folder structure](#4-folder-structure)
5. [The database](#5-the-database)
6. [The backend (Express API)](#6-the-backend-express-api)
7. [The frontend (React + Tailwind)](#7-the-frontend-react--tailwind)
8. [End-to-end flows](#8-end-to-end-flows)
9. [Media files (images, PDFs, video)](#9-media-files-images-pdfs-video)
10. [Configuration](#10-configuration)
11. [Error handling](#11-error-handling)
12. [Development vs production](#12-development-vs-production)
13. [Testing](#13-testing)
14. [How to make common changes](#14-how-to-make-common-changes)
15. [Content decisions and known limitations](#15-content-decisions-and-known-limitations)
16. [Glossary](#16-glossary)

---

## 1. What this project is

This is a rebuild of the marketing website **www.hatsoff-training.com** (HATSOFF Helicopter Training Pvt. Ltd., a HAL–CAE joint venture in Bangalore).

The original was a 2010-era static HTML site: every word was typed into the HTML files, and the menus were pictures of text. The new version:

- **looks modern** (responsive React + Tailwind design that works on phones, tablets and desktops);
- **stores all content in PostgreSQL**: every heading, paragraph, list item, table row, image path, alt text, menu link, phone number and footer line;
- **serves that content through a small JSON API** (Express);
- **lets the owner change the site by editing database rows**, with no code change and no redeploy.

The React code contains layout and styling, not copy. If you want to change what the site *says*, change the database. If you want to change how the site *looks*, change the React components.

---

## 2. The big picture

Three pieces work together:

```mermaid
flowchart LR
    subgraph Browser["Visitor's browser"]
        UI["React app<br/>(HTML, CSS, JS)"]
    end

    subgraph Server["Node.js server (Express)"]
        API["/api/*<br/>JSON endpoints"]
        MEDIA["/media/*<br/>images, PDFs, video"]
        STATIC["/ (production only)<br/>built React files"]
    end

    subgraph DB["PostgreSQL"]
        T["8 content tables"]
    end

    FILES[("server/public/media<br/>files on disk")]

    UI -- "fetch('/api/pages/facilities')" --> API
    API -- "SQL SELECT" --> T
    T -- "rows" --> API
    API -- "JSON" --> UI
    UI -- "&lt;img src='/media/...'&gt;" --> MEDIA
    MEDIA --- FILES
    STATIC -. "first page load" .-> UI
```

What happens when someone visits a page:

1. The browser loads the React app (an almost empty HTML page plus a JavaScript bundle).
2. React works out which page was asked for from the URL (`/facilities`).
3. React calls the API (`GET /api/pages/facilities`).
4. Express queries PostgreSQL and returns the page as JSON.
5. React draws each block of content with the matching component.
6. Images, PDFs and the video referenced in that JSON are loaded from `/media/...`.

---

## 3. Technology stack

| Layer | Technology | Why |
|---|---|---|
| UI framework | **React 18** | Component model; draws the page from JSON |
| Routing | **React Router 7** | Client-side URLs (`/facilities`, `/contact-us`) without full page reloads |
| Styling | **Tailwind CSS 3** | Utility classes; consistent spacing, colours and responsive breakpoints |
| Fonts | **Inter** (body), **Barlow** (headings) | Self-hosted from npm (`@fontsource`), bundled by Vite: no third-party requests |
| Build tool | **Vite 8** | Fast development server with hot reload; production bundling |
| API server | **Express 4** on **Node.js 20.19+/22.12+** | Small, well-known HTTP framework |
| Validation | **zod** | Checks environment variables and URL parameters |
| Database driver | **pg** (node-postgres) | Connection pool and parameterised queries |
| Security headers | **helmet** | Content-Security-Policy and other safe defaults |
| Other middleware | **compression**, **cors**, **morgan**, **express-rate-limit** | gzip, cross-origin (optional), request logging, API rate limiting |
| Deployment | **Dockerfile** (node:22-alpine, multi-stage, non-root) | One container serves website + API + media |
| Database | **PostgreSQL 13+** (Docker image `postgres:16-alpine`) | Stores all content |
| Tests | **node:test** + **supertest** | API integration tests |

---

## 4. Folder structure

```
Hatsoff/
├── README.md                  ← how to install and run
├── PROJECT_GUIDE.md           ← this document
├── package.json               ← convenience scripts that call into server/ and client/
├── docker-compose.yml         ← local PostgreSQL in Docker
├── Dockerfile                 ← production image (website + API in one container)
├── scripts/fetch-media.sh     ← downloads images/PDFs from the original site
│
├── db/
│   ├── schema.sql             ← base tables, change history, undo functions, permissions
│   ├── seed.sql               ← INSERTs all site content
│   ├── roles.sql              ← logins for servers: hatsoff_web (read-only), hatsoff_editor
│   └── migrations/            ← numbered structure changes for live databases (+ README rules)
│
├── server/                    ← Express API
│   ├── .env.example           ← copy to .env
│   ├── public/media/          ← images/, pdf/, video/ served at /media
│   ├── src/
│   │   ├── index.js           ← starts the HTTP server, graceful shutdown
│   │   ├── app.js             ← builds the Express app (middleware + routes)
│   │   ├── config.js          ← reads and validates environment variables
│   │   ├── db/pool.js         ← PostgreSQL connection pool
│   │   ├── db/run-sql.js      ← runs a .sql file (used by db:schema / db:seed)
│   │   ├── db/migrate.js      ← applies pending db/migrations files (npm run db:migrate)
│   │   ├── routes/api.js      ← URL → handler mapping, input validation
│   │   ├── services/content.js← all SQL queries; shapes rows into JSON
│   │   ├── seo.js             ← page <head> tags, 404 status, robots.txt, sitemap.xml
│   │   └── middleware/
│   │       ├── validate.js    ← zod-based param validation
│   │       └── errors.js      ← HttpError, 404 and error-to-JSON handler
│   └── test/                  ← api, site, history, migrate, staging tests (+ fixtures/)
│
└── client/                    ← React app
    ├── index.html             ← HTML shell, font links
    ├── vite.config.js         ← dev server on 5173, proxies /api and /media to :4000
    ├── tailwind.config.js     ← brand colours, fonts, shadows
    └── src/
        ├── main.jsx           ← mounts <App/> inside <BrowserRouter>
        ├── App.jsx            ← routes: "/" → HomePage, "/:slug" → ContentPage
        ├── index.css          ← Tailwind layers + shared classes (.btn-primary, .card …)
        ├── lib/api.js         ← fetch wrapper, media URL helper
        ├── hooks/
        │   ├── useApi.js      ← fetch JSON for a path, with loading/error state
        │   ├── useSite.jsx    ← loads /api/site once, shares it via context
        │   ├── usePageData.js ← passes extra page data (home highlights) down
        │   └── useDocumentMeta.js ← sets <title> and meta description
        ├── pages/
        │   ├── HomePage.jsx   ← GET /api/home, renders its sections
        │   └── ContentPage.jsx← GET /api/pages/:slug, hero + sections
        └── components/
            ├── layout/        ← Header, NavMenu, MobileMenu, PageHero, Footer, Layout …
            ├── sections/      ← one component per section_type + SectionRenderer
            ├── SmartLink.jsx  ← chooses router Link vs <a> for a URL
            ├── RichText.jsx   ← paragraphs, line breaks, **bold**
            ├── Icon.jsx       ← inline SVG icons
            ├── StatusMessage.jsx ← loading skeleton, 404/error screen
            └── ErrorBoundary.jsx ← catches crashes, shows a message instead of a blank page
```

---

## 5. The database

### 5.1 Design idea

The site is modelled as **pages made of ordered sections**. A section has a **type** (text, list, table, hero, …) that decides how it is drawn. Repeating things inside a section (bullets, table rows, gallery photos, stat figures) are **section items**. Everything that appears on every page (menus, contact details, footer text) lives in separate global tables.

### 5.2 Entity-relationship diagram

```mermaid
erDiagram
    pages ||--o{ page_sections : "has"
    page_sections ||--o{ section_items : "has"
    nav_links ||--o{ nav_links : "parent of (dropdown)"
    pages }o--o| nav_links : "subnav_menu names a menu"

    pages {
        serial id PK
        text slug UK "URL, e.g. facilities; 'home' = /"
        text title
        text subtitle "line under the title"
        text meta_description
        text banner_image_url
        text banner_image_alt
        text subnav_menu "e.g. subnav_training"
        bool is_active
    }
    page_sections {
        serial id PK
        int page_id FK
        text section_type "text|list|table|image|link|map|gallery|contact|sitemap|video|hero|stats|highlights|split|cards|cta"
        text column_position "main | aside"
        text heading
        text subheading
        text body
        text image_url
        text image_alt
        text link_url
        text link_label
        text_array column_headers
        int sort_order
        bool is_active
    }
    section_items {
        serial id PK
        int section_id FK
        text text "bullet / 1st column / title / figure"
        text col2
        text col3
        text url
        text image_url
        text image_alt
        int sort_order
        bool is_active
    }
    nav_links {
        serial id PK
        text menu "top|main|sidebar|footer|sitemap|subnav_*"
        int parent_id FK
        text label
        text url
        bool open_in_new_tab
        int sort_order
        bool is_active
    }
    site_settings {
        text key PK
        text value
        text description
    }
    change_history {
        bigserial id PK
        timestamptz changed_at
        bigint txid "same for one save"
        text db_user
        text client
        text table_name
        text key_column
        text row_key
        text action "INSERT|UPDATE|DELETE"
        text_array changed_columns
        jsonb old_row
        jsonb new_row
        text note
    }
    schema_migrations {
        text filename PK
        timestamptz applied_at
    }
    home_highlights {
        serial id PK
        text title
        text summary
        text accent_color
        text link_url
        text link_label
        text image_url
        text image_alt
        int sort_order
        bool is_active
    }
    contact_details {
        serial id PK
        text kind "address|phone|fax|email|website"
        text label
        text value
        int sort_order
        bool is_active
    }
    news_items {
        serial id PK
        text source
        text title
        text url
        int sort_order
        bool is_active
    }
```

Every content table also has an `updated_at` column, which a trigger keeps current whenever a row changes, and a second trigger that records the change in `change_history` (§ 5.8). `schema_migrations` lists the migration files already applied (§ 5.9).

### 5.3 The tables

| Table | Holds | Used by |
|---|---|---|
| `pages` | One row per URL: slug, title, subtitle, header photo, which tab strip to show | `GET /api/pages/:slug`, `GET /api/home` |
| `page_sections` | Ordered content blocks on a page | Same |
| `section_items` | Rows inside a block: bullets, table rows, photos, figures, cards, extra buttons | Same |
| `nav_links` | All menus, grouped by `menu` name; dropdown children point to their parent with `parent_id` | `GET /api/site` → header, footer, tabs, sitemap |
| `site_settings` | Key/value pairs: logo, footer text, header button, column titles, feature switches | `GET /api/site` |
| `home_highlights` | The four training-course cards | `GET /api/home` |
| `contact_details` | Address, phone numbers, fax, email, website | `GET /api/site` → header bar, footer, Contact Us |
| `news_items` | Press links (hidden unless `news_ticker_enabled = 'true'`) | `GET /api/site` |
| `change_history` | Every addition, change and deletion in the 8 content tables, with old and new values | People, in DBeaver (`recent_changes` view, undo functions) |
| `schema_migrations` | Which `db/migrations` files have been applied | `npm run db:migrate` |

### 5.4 Menus (`nav_links.menu`)

| Menu | Where it appears |
|---|---|
| `top` | Dark utility bar at the very top (Home, What's New, Testimonials ▾, Policies ▾, Annual Returns, Route Map, Contact Us) |
| `main` | Main white menu bar (About Us ▾, Facilities, Training Courses ▾, Certification ▾, …) |
| `sidebar` | Footer "Resources" column |
| `subnav_training` | Tab buttons on the four training pages, and the footer "Training Courses" column |
| `subnav_about` | Tab buttons on Promoters / Board of Directors |
| `footer` | Bottom footer bar (Sitemap) |
| `sitemap` | The Sitemap page |

### 5.5 Section types

| `section_type` | Drawn as | Fields used |
|---|---|---|
| `text` | Heading + paragraphs | heading, subheading, body |
| `list` | Heading, intro, tick-mark cards | heading, subheading, body, items.text |
| `table` | Dark-header table | heading, column_headers, items.text/col2/col3 |
| `image` | Rounded picture | image_url, image_alt, heading, body (caption) |
| `link` | Download card (PDF) or link card | link_label, link_url |
| `map` | Embedded Google Map | link_url (embed URL), link_label (title) |
| `gallery` | Slideshow with thumbnails, autoplay every 4 s | items.image_url, items.image_alt, items.text (caption) |
| `video` | Video player with cover picture | link_url (.mp4), image_url (cover), link_label |
| `contact` | Contact cards + phone directory | reads `contact_details` |
| `sitemap` | Grid of link cards | reads the `sitemap` menu |
| `hero` | Full-width photo banner, headline, buttons | subheading (label), heading, body, image_url, link_label/link_url, items (extra buttons) |
| `stats` | Key-figure strip | items.text (figure), items.col2 (caption) |
| `highlights` | Training cards | heading, subheading; reads `home_highlights` |
| `split` | Text beside a photo | heading, subheading, body, image_url, link_label/link_url |
| `cards` | Photo cards with title, text, arrow | items.text, items.col2, items.url, items.image_url |
| `cta` | Call-to-action band with phone number | heading, body, image_url, link_label/link_url |

The first ten types sit in the page's content column (with `column_position = 'aside'` moving a block to the right-hand column). The last six are **full-width** bands. The home page is made only of full-width sections.

### 5.6 Rules the database enforces

- `pages.slug` must be lowercase-with-hyphens (`^[a-z0-9]+(-[a-z0-9]+)*$`) and unique.
- `section_type`, `column_position`, `contact_details.kind` only accept the listed values (CHECK constraints).
- `home_highlights.accent_color` must look like `#aabbcc`.
- Deleting a page deletes its sections and their items (`ON DELETE CASCADE`). Deleting a menu parent deletes its dropdown children. These foreign keys are `DEFERRABLE INITIALLY IMMEDIATE`: checked immediately as usual, but `undo_transaction()` can postpone the check to the end of an undo.
- **`is_active = false` hides a row** everywhere without deleting it. The seed uses this for content the original site kept but did not show.

### 5.7 How the database is created

```mermaid
flowchart TD
    A["npm run db:setup"] --> B["run-sql.js ../db/schema.sql"]
    B --> C["DROP content tables + schema_migrations<br/>(change_history is kept)<br/>CREATE tables, triggers, view,<br/>undo functions, apply_grants()"]
    C --> D["migrate.js"]
    D --> E["apply every file in db/migrations<br/>(each in its own transaction)"]
    E --> F["run-sql.js ../db/seed.sql"]
    F --> G["BEGIN<br/>SET LOCAL hatsoff.skip_history = on"]
    G --> H["TRUNCATE content tables<br/>INSERT settings, menus, pages, sections,<br/>items, highlights, news, contact details"]
    H --> I["COMMIT → ✔ database ready<br/>(nothing recorded in change_history)"]
```

`run-sql.js` reads a file and sends it to PostgreSQL in one call, using `DATABASE_URL` from `server/.env`. The seed runs inside a transaction, so it either loads everything or nothing. With `NODE_ENV=production`, `run-sql.js` refuses to run unless `--force` is given (`npm run db:setup:force`).

> ⚠️ `db:setup` and `db:seed` **replace all content**. Any edits made directly in the database are lost. Back up first (see §14). On servers, they are used once, to create an empty database.

### 5.8 Change history and undo

Two triggers fire on every content row that is saved:

```mermaid
sequenceDiagram
    participant E as Editor (DBeaver)
    participant T as Content table
    participant U as set_updated_at (BEFORE)
    participant R as record_change (AFTER)
    participant H as change_history

    E->>T: UPDATE contact_details SET value = '080-…' WHERE id = 2
    T->>U: row about to change
    U-->>T: updated_at = now()
    T->>R: row changed (OLD, NEW)
    R->>R: which columns really changed?<br/>(none → record nothing)
    R->>H: INSERT table, row key, action, changed columns,<br/>old_row, new_row, db_user, txid, client
    Note over H: Editors can read but not alter it:<br/>record_change is SECURITY DEFINER
```

Undoing works from the recorded values:

```mermaid
flowchart TD
    A["SELECT undo_change(id)"] --> B{"action?"}
    B -- UPDATE --> C{"row still exactly as<br/>this change left it?"}
    C -- no --> X["refuse: undo the later change first"]
    C -- yes --> D["set the changed columns<br/>back to old_row"]
    B -- DELETE --> E{"row exists again?"}
    E -- yes --> X2["refuse"]
    E -- no --> F["re-insert old_row<br/>(same id)"]
    B -- INSERT --> G{"unchanged since, and<br/>nothing added inside it?"}
    G -- no --> X3["refuse"]
    G -- yes --> H["delete the row"]
    D & F & H --> I["recorded too, with note<br/>'undo of change #id'"]
    T["SELECT undo_transaction(txid)"] --> T2["SET CONSTRAINTS ALL DEFERRED"]
    T2 --> T3["undo_change() for each change<br/>with that txid, newest first"]
    T3 --> T4["foreign keys checked once at the end<br/>→ page + sections + items restored together"]
```

| Object | Purpose |
|---|---|
| `change_history` | One row per inserted, changed or deleted content row. Kept when `schema.sql` is re-run. |
| `recent_changes` (view) | The same, newest first, with a readable `summary` such as `value: A → B` |
| `undo_change(id)` | Undo one change; refuses (changing nothing) if newer work would be overwritten |
| `undo_transaction(txid)` | Undo everything saved together, all or nothing |
| `hatsoff.skip_history` | Session setting used by the seed to load content without recording it |
| `apply_grants()` | Gives `hatsoff_web` / `hatsoff_editor` (from `db/roles.sql`) their permissions; re-run automatically by `schema.sql` |

Not recorded: the seed, `TRUNCATE`, structure changes, and media files.

### 5.9 Migrations: changing the structure of a live database

`schema.sql` re-creates the tables, so it can only build a database from nothing. After launch, structure changes are numbered SQL files in `db/migrations/` (rules in its `README.md`). `npm run db:migrate` applies the ones not yet listed in `schema_migrations`, in name order, each in its own transaction. A failing file is rolled back and stops the run. Migrations never delete content, so they run on every deploy: first on staging, then on production.

---

## 6. The backend (Express API)

### 6.1 Startup

```mermaid
sequenceDiagram
    participant Dev as npm run dev:server
    participant Index as index.js
    participant Config as config.js
    participant App as app.js
    participant Pool as db/pool.js

    Dev->>Index: node --watch src/index.js
    Index->>Config: import (loads .env via dotenv)
    Config->>Config: zod validates PORT, DATABASE_URL, …
    alt invalid or missing variables
        Config-->>Dev: prints each problem, exit(1)
    end
    Index->>App: createApp()
    App->>Pool: import (creates pg.Pool, max 10 connections)
    App-->>Index: Express app with middleware + routes
    Index->>Index: app.listen(PORT)
    Index-->>Dev: "HATSOFF API listening on http://localhost:4000"
    Note over Index: SIGINT/SIGTERM → close server → pool.end() → exit
```

### 6.2 Request pipeline

Every request passes through the middleware in this order (`app.js`):

```mermaid
flowchart TD
    R["Incoming HTTP request"] --> TP["trust proxy (if TRUST_PROXY > 0)<br/>real client IP + https"]
    TP --> H["helmet<br/>CSP, HSTS, nosniff, referrer policy …"]
    H --> C["compression (gzip)"]
    C --> M["morgan request log"]
    M --> P{"Path?"}

    P -- "/api/*" --> RL["rate limit<br/>RATE_LIMIT_PER_MINUTE per IP → 429"]
    RL --> CO["cors (only if CORS_ORIGINS set)"]
    CO --> MG{"GET / HEAD / OPTIONS?"}
    MG -- no --> E405["405 Method not allowed"]
    MG -- yes --> CC["Cache-Control header"]
    CC --> RT["routes/api.js"]
    RT -- "no route matched" --> E404["404 JSON"]

    P -- "/media/*" --> ST["express.static(server/public/media)<br/>7-day cache, range requests for video"]
    P -- "/robots.txt" --> RB["robotsHandler"]
    P -- "/sitemap.xml" --> SM["sitemapHandler<br/>(active pages from DB)"]
    P -- "/something.html" --> RD["301 redirect → /something"]

    P -- "anything else" --> SPA{"client/dist exists?<br/>(production)"}
    SPA -- "/assets/*" --> AS["hashed JS/CSS/fonts<br/>cached 1 year (immutable)"]
    SPA -- "page URL" --> PH["createPageHandler (seo.js)<br/>index.html + real title, description,<br/>canonical, Open Graph, image preload<br/>200, or 404 + noindex"]
    SPA -- "no build (dev)" --> N404["404, use Vite on :5173"]

    RT -- "thrown error" --> ERR["errorHandler → JSON {error:{status,message}}"]
    ST -- "file missing" --> ERR
    SM -- "DB error" --> ERR
    PH -- "DB error" --> ERR
```

### 6.3 API endpoints

All endpoints are read-only and return JSON.

| Method & path | Returns | Built from |
|---|---|---|
| `GET /api/health` | `{status:"ok", database:"ok"}` or 503 | `SELECT 1` |
| `GET /api/site` | `{settings, navigation, contact, news}` | site_settings, nav_links, contact_details, news_items |
| `GET /api/home` | home page + `sections` + `highlights` | pages (slug `home`), page_sections, section_items, home_highlights |
| `GET /api/pages` | `[{slug, title}]` | pages |
| `GET /api/pages/:slug` | one page + `sections[]` (+ `items[]` each) | pages, page_sections, section_items |
| `GET /api/settings` / `navigation` / `contact` / `news` | the separate parts of `/api/site` | as above |

Example `GET /api/pages/ground-training`:

```json
{
  "slug": "ground-training",
  "title": "Ground Training",
  "subtitle": null,
  "metaDescription": null,
  "bannerImageUrl": "/media/images/Innerpage3.jpg",
  "bannerImageAlt": "Helicopter training banner",
  "subnavMenu": "subnav_training",
  "sections": [
    {
      "id": 12,
      "type": "list",
      "column": "main",
      "heading": "GROUND TRAINING",
      "subheading": null,
      "body": null,
      "imageUrl": null, "imageAlt": null,
      "linkUrl": null, "linkLabel": null,
      "columnHeaders": null,
      "items": [
        { "id": 40, "text": "Theoretical Knowledge for type conversion , including theoretical knowledge examination", "col2": null, "col3": null, "url": null, "imageUrl": null, "imageAlt": null },
        { "id": 41, "text": "CRM courses", "...": "..." },
        { "id": 42, "text": "Special VFR training", "...": "..." }
      ]
    }
  ]
}
```

### 6.4 Inside one request: `GET /api/pages/:slug`

```mermaid
sequenceDiagram
    participant B as Browser
    participant R as routes/api.js
    participant V as middleware/validate.js
    participant S as services/content.js
    participant DB as PostgreSQL
    participant EH as errorHandler

    B->>R: GET /api/pages/facilities
    R->>V: validate params with zod
    alt slug fails ^[a-z0-9]+(-[a-z0-9]+)*$
        V->>EH: HttpError 400 + field details
        EH-->>B: 400 {"error":{status,message,details}}
    end
    V->>S: getPage("facilities")
    S->>DB: SELECT … FROM pages WHERE slug=$1 AND is_active
    alt no row
        S-->>R: null
        R->>EH: HttpError 404
        EH-->>B: 404 {"error":{"message":"Page \"facilities\" not found"}}
    end
    S->>DB: SELECT … FROM page_sections WHERE page_id=$1 AND is_active ORDER BY sort_order
    S->>DB: SELECT … FROM section_items WHERE section_id = ANY($1) AND is_active ORDER BY sort_order
    S->>S: group items under their sections
    S-->>R: page object
    R-->>B: 200 JSON
```

Points to note:

- **3 queries per page, however many sections it has.** Items for all sections are fetched in one `= ANY($1)` query, which avoids one query per section.
- **All queries are parameterised** (`$1`), so URL input can never be injected into SQL.
- Inactive rows are filtered out in SQL, so the frontend never sees them.
- Column names are converted to camelCase in SQL (`banner_image_url AS "bannerImageUrl"`).

### 6.5 How menus become trees (`getNavigation`)

```mermaid
flowchart LR
    A["SELECT active nav_links<br/>(child hidden if its parent is inactive)<br/>ORDER BY menu, sort_order"] --> B["group rows by menu name"]
    B --> C["buildTree(): attach each row<br/>with parent_id to its parent's children[]"]
    C --> D["{ top:[…], main:[…], sidebar:[…],<br/>subnav_training:[…], … }"]
```

### 6.6 `GET /api/site` runs four queries in parallel

`Promise.all([getSettings(), getNavigation(), getContactDetails(), getNews()])`. Settings come back as one flat object, e.g. `{ "logo_url": "/media/images/logo.jpg", "header_cta_label": "Book Your Training", … }`.

### 6.7 Page HTML for search engines and link previews (`seo.js`)

The visible page is drawn by React in the browser, but Google, WhatsApp, LinkedIn and similar services read the **first HTML response**. So in production every page request is answered with `index.html` that already contains that page's real `<head>` tags, read from the database:

```mermaid
sequenceDiagram
    participant C as Browser / Google / WhatsApp
    participant E as Express (createPageHandler)
    participant DB as PostgreSQL

    C->>E: GET /facilities
    E->>DB: SELECT title, subtitle, meta_description, banner_image_url FROM pages WHERE slug='facilities'
    E->>DB: SELECT site_name, default_meta_description, logo_url FROM site_settings
    alt page exists
        E-->>C: 200 index.html with title "Facilities - Hatsoff…",<br/>description, canonical, og:title, og:description, og:image,<br/>and a preload hint for the header photo
    else unknown page
        E-->>C: 404 index.html with a robots noindex tag<br/>(React then shows "Page not found")
    end
    Note over C: React starts and loads the content<br/>through /api as usual
```

- Description = `meta_description`, else `subtitle`, else `site_settings.default_meta_description`.
- Absolute URLs use `SITE_URL` (or the request's host when it isn't set).
- All database text is HTML-escaped before it goes into the page.
- `/sitemap.xml` lists every active page with its `updated_at` date; `/robots.txt` points to it.

---

## 7. The frontend (React + Tailwind)

### 7.1 Component tree

```mermaid
flowchart TD
    main["main.jsx<br/>BrowserRouter"] --> App["App.jsx"]
    App --> EB["ErrorBoundary"]
    EB --> SP["SiteProvider<br/>(loads /api/site once)"]
    SP --> RT["Routes"]
    RT --> L["Layout"]

    L --> STT["ScrollToTop"]
    L --> HD["Header"]
    L --> OUT["&lt;Outlet/&gt; (current page)"]
    L --> EX["ExtrasBand<br/>(news / job ad, if switched on)"]
    L --> FT["Footer"]

    HD --> UB["utility bar: phone, email,<br/>NavMenu (top menu)"]
    HD --> NM["NavMenu (main menu)<br/>+ dropdowns"]
    HD --> MM["MobileMenu<br/>(slide-over, &lt; 1280px)"]

    OUT -- "path '/'" --> HP["HomePage<br/>GET /api/home"]
    OUT -- "path '/:slug'" --> CP["ContentPage<br/>GET /api/pages/:slug"]
    OUT -- "anything else" --> NF["ContentPage notFound"]

    HP --> SR1["SectionRenderer × n<br/>(hero, stats, highlights, split, cards, cta)"]
    CP --> PH["PageHero<br/>(photo, breadcrumb, title, tabs)"]
    CP --> SR2["SectionRenderer × n<br/>(main column + aside column)"]
```

### 7.2 Routing

| URL | What happens |
|---|---|
| `/` | `HomePage` |
| `/facilities` (any valid slug) | `ContentPage` → `GET /api/pages/facilities` |
| `/facilities.html`, `/index.html` | 301 redirect from the server to `/facilities`, `/` (old links and Google results keep working); the React app does the same in development |
| `/home` | Redirect to `/` |
| `/Bad_Slug!`, `/a/b` | "Page not found" screen, no API call |
| Valid-looking slug with no page in the DB | API returns 404 → "Page not found" screen |

### 7.3 Data loading

```mermaid
sequenceDiagram
    participant U as User
    participant RR as React Router
    participant SP as SiteProvider
    participant CP as ContentPage
    participant UA as useApi hook
    participant API as Express API

    U->>RR: opens /facilities
    RR->>SP: app mounts
    SP->>UA: useApi('/site')
    UA->>API: GET /api/site
    RR->>CP: render ContentPage (slug = facilities)
    CP->>UA: useApi('/pages/facilities')
    UA->>API: GET /api/pages/facilities
    CP-->>U: loading skeleton
    API-->>UA: site JSON
    UA-->>SP: data → header, footer, menus appear
    API-->>UA: page JSON
    UA-->>CP: data
    CP-->>U: PageHero + sections
    U->>RR: clicks "Accommodation"
    RR->>CP: slug changes → new useApi path
    Note over UA: previous request aborted (AbortController)
    UA->>API: GET /api/pages/accommodation
```

Inside `useApi(path)`:

- Stores the result **together with the path it belongs to**. If the path changes, the hook reports `loading` straight away, so a page never renders with another page's data.
- Aborts the previous request when the path changes or the component unmounts.
- Returns `{data, error, loading}`. `error.status` is the HTTP status (`0` = could not reach the server).

`lib/api.js`:

- `apiGet(path)` → `fetch(VITE_API_BASE_URL + '/api' + path)`, and throws `ApiError(status, message)` on failure, using the server's error message.
- `resolveUrl(url)` → for `/media/...` paths, adds the optional API base and `encodeURI` (so `Testimonial Amendment.pdf` works).
- `isInternalRoute(url)` → `true` for site pages (`/facilities`), `false` for `/media/…` files and `https://…` links.

`SmartLink` uses `isInternalRoute` to render a React Router `<Link>` (no page reload) for site pages, and a normal `<a>` for files and external sites. Files and external links open in a new tab with `rel="noopener noreferrer"`.

### 7.4 From section JSON to screen

```mermaid
flowchart TD
    J["page.sections[] from API"] --> F{"ContentPage splits sections"}
    F -- "type in FULL_WIDTH_TYPES<br/>(hero, stats, highlights, split, cards, cta)" --> BW["rendered full width,<br/>below the content area"]
    F -- "column = 'main'" --> MC["left/main column"]
    F -- "column = 'aside'" --> AC["right column (sticky on desktop)"]

    MC --> SR["SectionRenderer"]
    AC --> SR
    BW --> SR
    SR --> MAP{"COMPONENTS[section.type]"}
    MAP --> T1["TextSection"]
    MAP --> T2["ListSection"]
    MAP --> T3["TableSection"]
    MAP --> T4["ImageSection"]
    MAP --> T5["LinkSection"]
    MAP --> T6["MapSection"]
    MAP --> T7["GallerySection"]
    MAP --> T8["VideoSection"]
    MAP --> T9["ContactSection<br/>(reads contact via outlet context)"]
    MAP --> T10["SitemapSection<br/>(reads navigation.sitemap)"]
    MAP --> T11["HeroSection / StatsSection / SplitSection /<br/>CardsSection / CtaSection"]
    MAP --> T12["HighlightsSection<br/>(reads highlights via PageDataContext)"]
    MAP --> UNK["unknown type → nothing drawn<br/>(warning in dev console)"]
```

**How data reaches components without prop-drilling:**

| Data | Provided by | Read with |
|---|---|---|
| settings, navigation, contact | `Layout` → `<Outlet context>` | `useOutletContext()` |
| home highlights | `HomePage` → `PageDataContext.Provider` | `usePageData()` |
| site JSON + loading/error | `SiteProvider` | `useSite()` |

**Text formatting** (`RichText.jsx`): a blank line starts a new paragraph, a single newline becomes `<br>`, and `**bold**` becomes `<strong>`. There is no HTML injection: text is always rendered as text.

### 7.5 Layout and responsive behaviour

| Width | Header | Content |
|---|---|---|
| < 1024 px (phones, small tablets) | Logo + ☰ button; utility bar hidden | Single column; aside images drop below the text |
| 1024 – 1279 px | Utility bar visible; main menu still in ☰ | Main + aside columns |
| ≥ 1280 px | Full main menu with hover/click dropdowns | Full layout |
| ≥ 1536 px | Also shows the "Book Your Training" button in the menu bar | |

- **Header** sticks to the top and shrinks slightly with a shadow once you scroll.
- **Dropdowns** (`NavMenu`) open on hover, keyboard focus or click, and close on Escape, mouse-leave or a click outside. A click right after hovering keeps the dropdown open.
- **Mobile menu** is rendered into `document.body` with a React portal. This stops the header's blur effect from trapping it, and the page behind it is locked from scrolling.
- **Accessibility:** "Skip to content" link, `aria-expanded` on dropdowns, `aria-current` on active links, visible focus rings, alt text from the DB, arrow-key navigation in the gallery.

### 7.6 Design system

Defined in `tailwind.config.js` and `index.css`:

| Token | Value | Used for |
|---|---|---|
| `navy-600` | `#17506f` (original brand navy) | Links, accents |
| `navy-950` | `#061521` | Dark bars, footer, headings |
| `lime-500` | `#b3cb15` (original brand lime) | Buttons, underlines, highlights |
| `font-display` | Barlow | Headings, menu, buttons |
| `font-sans` | Inter | Body text |
| `.btn-primary` / `.btn-outline` / `.btn-ghost-light` | | Buttons |
| `.card` | Rounded, bordered, soft shadow | Cards and panels |
| `.container-site` | max 1200 px, side padding | Page width |
| `.eyebrow`, `.section-title`, `.content-heading` | | Heading styles |

---

## 8. End-to-end flows

### 8.1 First visit to the home page

```mermaid
sequenceDiagram
    autonumber
    participant V as Visitor
    participant Vite as Vite dev server :5173<br/>(or Express in production)
    participant React as React app
    participant API as Express :4000
    participant DB as PostgreSQL

    V->>Vite: GET /
    Vite-->>V: index.html + JS + CSS
    V->>React: JS starts
    par
        React->>API: GET /api/site
        API->>DB: 4 queries (settings, menus, contact, news)
        DB-->>API: rows
        API-->>React: site JSON
    and
        React->>API: GET /api/home
        API->>DB: home page, sections, items, highlights
        DB-->>API: rows
        API-->>React: home JSON
    end
    React-->>V: header, hero, stats, cards, footer
    V->>API: GET /media/images/... (each picture)
    API-->>V: image files (cached 7 days)
```

In development the browser only talks to Vite (`:5173`). Vite forwards `/api` and `/media` to Express (`:4000`) through the proxy in `vite.config.js`.

### 8.2 The owner edits content

```mermaid
sequenceDiagram
    participant O as Owner
    participant DB as PostgreSQL
    participant API as Express
    participant V as Visitor's browser

    O->>DB: UPDATE contact_details SET value='080-25120199' WHERE label='Board No';
    Note over DB: triggers update updated_at and<br/>record the change in change_history
    V->>API: next page load → GET /api/site
    API->>DB: SELECT … (fresh read, no server cache)
    DB-->>API: new value
    API-->>V: JSON with new number (Cache-Control: no-store)
    Note over V: header bar, footer, Contact Us<br/>and CTA band all show the new number
```

There is no server-side cache, and API responses are sent with `Cache-Control: no-store` by default, so edits are visible on the next page load. If you set `API_CACHE_SECONDS`, browsers may keep old content for up to that many seconds.

### 8.3 Clicking a menu item

```mermaid
flowchart LR
    A["Click 'Training Courses ▸ Flying Training'"] --> B{"SmartLink: is '/flying-training'<br/>an internal route?"}
    B -- yes --> C["React Router changes URL<br/>(no full reload)"]
    C --> D["ContentPage gets slug 'flying-training'"]
    D --> E["useApi('/pages/flying-training')"]
    E --> F["ScrollToTop scrolls to top"]
    E --> G["Page renders with PageHero tabs<br/>from navigation.subnav_training"]
    B -- "no (PDF / external)" --> H["Plain &lt;a target=_blank&gt;<br/>browser opens the file"]
```

### 8.4 Something goes wrong

```mermaid
flowchart TD
    A["Problem"] --> B{"Where?"}
    B -- "Database down" --> C["pg error code ECONNREFUSED / 57P01 / 3D000 / 28P01"]
    C --> D["errorHandler → 503<br/>'The content database is unavailable'"]
    D --> E["useApi error → ErrorMessage screen<br/>(site-level error also shown as a red bar)"]
    B -- "Bad slug" --> F["400 with details → error screen"]
    B -- "Unknown page" --> G["404 → 'Page not found' + Back to home"]
    B -- "API not running" --> H["fetch fails → ApiError(0,<br/>'Could not reach the server…')"]
    B -- "React component throws" --> I["ErrorBoundary → 'Something went wrong'<br/>+ message + Reload button"]
    B -- "Media file missing" --> J["404 for that file; page still renders"]
```

---

## 9. Media files (images, PDFs, video)

- Stored on disk in `server/public/media/{images,pdf,video}` and served at `/media/...`.
- **The database stores only the path** (e.g. `/media/images/logo.jpg`). Full `https://…` URLs also work in any image or link column.
- They are not in git or the code zip because they are large (about 120 MB). `scripts/fetch-media.sh` downloads them from the original site, and on macOS (with `sips`) or with ImageMagick it shrinks the gallery photos to 1600 px.
- The video was converted from a 71 MB GIF to `video/tv-documentary.mp4` (8 MB, 320×240, no sound, as in the original) with a cover image `tv-documentary-poster.jpg`. These two files are not on the original site, so they are shipped separately.

```mermaid
flowchart LR
    A["Original site<br/>hatsoff-training.com"] -- "scripts/fetch-media.sh (curl)" --> B["server/public/media"]
    B -- "sips / ImageMagick" --> C["gallery resized ≤1600px"]
    D["tv-documentary.gif"] -- "ffmpeg (done once)" --> E["tv-documentary.mp4 + poster.jpg"]
    E --> B
    B -- "express.static /media" --> F["Browser"]
```

---

## 10. Configuration

### Server (`server/.env`, validated by `config.js`)

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | required | `postgres://user:password@host:port/database` |
| `DATABASE_SSL` | `false` | `true` for managed PostgreSQL that requires SSL |
| `PORT` | `4000` | API port (and website port in production) |
| `NODE_ENV` | `development` | `production` on staging and production servers; `test` for tests |
| `SITE_ENV` | `development` | `staging`: robots.txt blocks everything, `X-Robots-Tag: noindex` on every response, noindex meta tag, "Staging" badge; `production`: the live site |
| `DATABASE_POOL_MAX` | `10` | Max database connections |
| `SITE_URL` | empty | Public site address for canonical links, social previews, sitemap |
| `CORS_ORIGINS` | empty | Comma-separated origins allowed to call the API from another domain |
| `API_CACHE_SECONDS` | `0` | Browser cache time for API responses |
| `RATE_LIMIT_PER_MINUTE` | `300` | API requests per minute per IP (`0` = off) |
| `TRUST_PROXY` | `0` | Number of reverse proxies in front of the app |

If a variable is wrong, the server refuses to start and prints exactly which one.

### Client (`client/.env`, optional)

| Variable | Meaning |
|---|---|
| `VITE_API_BASE_URL` | Only when the API is on a different domain (e.g. `https://api.example.com`) |
| `VITE_API_PROXY` | (env var for `vite`, not `.env`) Where the dev proxy forwards to; default `http://localhost:4000` |

### Content switches (`site_settings`)

| Key | Effect |
|---|---|
| `news_ticker_enabled` | `'true'` shows the press-links band above the footer |
| `job_ad_enabled` | `'true'` shows the job advert image above the footer |
| `header_cta_label` | Empty string hides the header button |
| `footer_credit_text` | Empty string hides the "Design and Developed by" credit |

---

## 11. Error handling

| Layer | Mechanism |
|---|---|
| Config | zod validation at startup; clear message + exit code 1 |
| Routes | `asyncHandler` forwards rejected promises to the error middleware |
| Input | `validate({ params })` → 400 with a `details[]` list of field errors |
| Not found | `HttpError(404)` for missing pages; `notFoundApi` for unknown API paths |
| Wrong method | 405 with an `Allow: GET, HEAD` header |
| Database | Connection, authentication, timeout or too-many-connections errors → 503; other errors → 500 with a generic message (full error logged on the server, never sent to the browser). Connections time out after 5 s and queries after 10 s, so a stuck database never hangs requests. |
| Too many requests | 429 JSON with standard `RateLimit` headers |
| Response shape | Always `{ "error": { "status", "message", "details"? } }` |
| Frontend | `ApiError` with status; `ErrorMessage` screen; `ErrorBoundary` for crashes |

### 11.1 Security and hardening

| Area | What is in place |
|---|---|
| SQL injection | Every query uses parameters (`$1`); URL input is validated with zod first |
| XSS | React escapes all text; `RichText` never injects HTML; server-side head tags are HTML-escaped; link targets from the DB are filtered (`safeHref` allows only site paths, `#`, `https?:`, `mailto:`, `tel:`), and map embeds must be `https:` |
| Headers | helmet: strict Content-Security-Policy (scripts only from the site itself, frames only Google Maps), HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Referrer-Policy: strict-origin-when-cross-origin` |
| Abuse | Read-only API (405 for writes), rate limit per IP, request timeouts on the database |
| Third parties | None at runtime except the Google Maps embed on Route Map (fonts are self-hosted) |
| Least privilege | `db/roles.sql` creates a read-only DB user for the app; the Docker image runs as the non-root `node` user |
| Accidents | `db:setup` / `db:seed` refuse to run in production without `--force` |
| Secrets | Only in `server/.env` (git-ignored, excluded from Docker builds) |

---

## 12. Environments: development, staging, production

```mermaid
flowchart LR
    subgraph LAPTOP["Developer laptop"]
        L1["npm run dev:server + dev:client<br/>local PostgreSQL (Docker)"]
    end
    subgraph GH["GitHub: UID-lab/hatsoff"]
        BS["branch staging"]
        BM["branch main"]
    end
    subgraph SERVER["Server (Docker + Caddy)"]
        subgraph STG["Staging · SITE_ENV=staging"]
            SW["hatsoff-staging-web"] --> SD[("hatsoff-staging-db")]
        end
        subgraph PRD["Production · SITE_ENV=production"]
            PW["hatsoff-production-web"] --> PD[("hatsoff-production-db")]
        end
        C["Caddy (HTTPS)"]
    end
    L1 -- "git push" --> BS
    BS -- "deploy (§ README 6f)" --> SW
    BS -- "merge when approved" --> BM
    BM -- "deploy" --> PW
    C -- "staging.hatsoff-training.com<br/>(password)" --> SW
    C -- "www.hatsoff-training.com" --> PW
    ED["Editors (DBeaver via SSH)"] -- "real content edits<br/>→ change_history" --> PD
    PD -. "content copy before testing a release" .-> SD
```

- **Code** moves one way: laptop → `staging` branch → staging server → `main` branch → production. Each deploy builds the image, runs `db:migrate` as the owner, then restarts the website container (README § 6f).
- **Content** is edited on production only. Staging gets a copy of production's content when needed (README § 6g), so releases are tested against real content.
- **Isolation:** each environment has its own Docker network, database, volume, media folder and passwords. The staging website can't reach the production database.
- **Search engines:** `SITE_ENV=staging` hides staging (robots.txt, `X-Robots-Tag`, meta tag), and Caddy puts it behind a password.

```mermaid
flowchart TB
    subgraph DEV["Development (two processes)"]
        direction LR
        B1["Browser"] --> V["Vite :5173<br/>hot reload"]
        V -- "/api, /media (proxy)" --> E1["Express :4000<br/>node --watch"]
        E1 --> P1[("PostgreSQL")]
    end
    subgraph PROD["Staging / production (one process each)"]
        direction LR
        B2["Browser"] --> CA["Caddy"] --> E2["Express :4000<br/>serves client/dist + /api + /media"]
        E2 --> P2[("PostgreSQL")]
    end
```

| | Development | Staging | Production |
|---|---|---|---|
| Start | `npm run dev:server` + `npm run dev:client` | Docker (README § 6d) | Docker (README § 6d) |
| Address | http://localhost:5173 | `https://staging.hatsoff-training.com` | `https://www.hatsoff-training.com` |
| `NODE_ENV` / `SITE_ENV` | `development` / `development` | `production` / `staging` | `production` / `production` |
| Code changes | Picked up automatically | Deploy from `staging` | Deploy from `main` |
| Page `<head>` | Generic until React sets it | Real tags + noindex | Real title/description/Open Graph, 404 status for unknown pages |
| Database login of the website | owner (local) | `hatsoff_web` (read-only) | `hatsoff_web` (read-only) |

---

## 13. Testing

`npm test` runs 29 integration tests, one file at a time, against the database in `DATABASE_URL`, which must be seeded first. They leave the content exactly as they found it.

**`server/test/api.test.js`: the JSON API**
1. `/api/health` reports the database as ok.
2. `/api/site` returns the logo, menus (Testimonials has 2 children), contact email and `environment`.
3. `/api/home` returns a banner and 4 highlights.
4. `/api/pages/board-of-directors` returns 4 directors (the inactive one is hidden).
5. Invalid slug → 400 with details.
6. Unknown page → 404.
7. Unknown API path → 404 JSON, and POST → 405.
8. `/media/images/logo.jpg` is served as an image.

**`server/test/history.test.js`: change history and undo**
9. An edit is recorded with old and new values, and `undo_change` restores it (the undo is recorded with a note).
10. A save without a real change, or with recording switched off, adds nothing.
11. Deleting a page records its sections and items; `undo_transaction` restores all of them with the same ids.
12. An old change can't be undone over a newer one, and nothing changes when refused.
13. A page and section added together: undoing only the page is refused; undoing the save removes both.
14. `recent_changes` gives a readable summary.

**`server/test/migrate.test.js`: migrations**
15. Pending migrations are applied once, in order, and recorded.
16. A failing migration is rolled back completely and not recorded.

**`server/test/site.test.js`: the website server** (uses a small fake `index.html` in `test/fixtures/dist`)
17. Page HTML has the right title, description, canonical and `og:image`, and exactly one `<title>`.
18. The home page title is the site name.
19. Unknown pages return 404 with `noindex`.
20. Database text with `<script>` and quotes is escaped in the head.
21. `robots.txt` points to the sitemap; `sitemap.xml` lists exactly the active pages.
22. `/facilities.html` → 301 `/facilities`, `/index.html` → 301 `/`.
23. Security headers are present.
24. API responses carry rate-limit headers.
25. `run-sql.js` refuses to run the seed when `NODE_ENV=production` without `--force`.

**`server/test/staging.test.js`: `SITE_ENV=staging`**
26. `robots.txt` blocks everything.
27. Every response carries `X-Robots-Tag: noindex, nofollow`.
28. Pages carry a noindex meta tag.
29. `/api/site` reports `environment: staging` (the website shows the badge).

**Quality checks done before release** (Lighthouse, production build):

| Page | Performance (desktop / mobile) | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| Home | 98 / 89 | 100 | 100 | 100 |
| Facilities | — / 87 | 100 | 100 | 100 |
| Contact Us | — / 93 | 100 | 100 | 100 |

All 20 pages were also loaded in a real browser with no console errors and no broken images.

---

## 14. How to make common changes

### Content (database, no code)

Connect with any PostgreSQL client (TablePlus, pgAdmin, DBeaver), or:

```bash
docker compose exec db psql -U hatsoff
```

```sql
-- Change a phone number
UPDATE contact_details SET value = '080-25120101' WHERE label = 'Board No';

-- Change the home headline
UPDATE page_sections SET heading = 'Train on India''s Level D helicopter simulator'
 WHERE section_type = 'hero' AND page_id = (SELECT id FROM pages WHERE slug = 'home');

-- Add a bullet to Flying Training
INSERT INTO section_items (section_id, text, sort_order)
SELECT s.id, 'Night flying', 110 FROM page_sections s JOIN pages p ON p.id = s.page_id
 WHERE p.slug = 'flying-training' AND s.section_type = 'list';

-- Hide something without deleting it
UPDATE nav_links SET is_active = false WHERE label = 'Annual Returns';

-- Add a page and put it in the menu
INSERT INTO pages (slug, title, banner_image_url) VALUES ('careers', 'Careers', '/media/images/Innerpage8.jpg');
INSERT INTO page_sections (page_id, section_type, heading, body, sort_order)
SELECT id, 'text', 'Careers', 'We are hiring…', 10 FROM pages WHERE slug = 'careers';
INSERT INTO nav_links (menu, label, url, sort_order) VALUES ('top', 'Careers', '/careers', 65);
```

**Made a mistake?** Every edit is in the change history:

```sql
SELECT * FROM recent_changes LIMIT 20;   -- find it
SELECT undo_change(123);                 -- undo one change
SELECT undo_transaction(4567);           -- undo a whole save (e.g. a deleted page)
```

**Back up your content** before re-running the seed:

```bash
docker compose exec db pg_dump -U hatsoff --data-only hatsoff > content-backup.sql
```

### Code

| Want to… | Change |
|---|---|
| Change colours or fonts | `client/tailwind.config.js`, `client/index.html` (font link) |
| Change button/card styles | `client/src/index.css` (`@layer components`) |
| Change the header or footer layout | `client/src/components/layout/Header.jsx`, `Footer.jsx` |
| Change how a section type looks | `client/src/components/sections/<Type>Section.jsx` |
| **Add a new section type** | 1. Add the name to the CHECK list in `db/schema.sql`. 2. Create `XyzSection.jsx`. 3. Register it in `SectionRenderer.jsx` (and in `FULL_WIDTH_TYPES` if it is a full-width band). 4. Insert rows using it. 5. Document it in this guide. |
| Add an API endpoint | Query in `services/content.js` → route in `routes/api.js` (wrap in `asyncHandler`, validate input) → test in `server/test/api.test.js` |
| Add a column or table | New file in `db/migrations/` (rules in its README), `npm run db:migrate`, select it in `services/content.js`, use it in the component. Deploy to staging, then production. **Don't** edit `schema.sql` for a live database. |
| Add a content table | As above, and in the same migration add its `updated_at` and history triggers and update `apply_grants()` |

---

## 15. Content decisions and known limitations

- **Copy is kept word for word**, including the original's typos ("benn produced", "Utlity", "Cockipt", "Liquid Cystal", "Bord Of Directors"), so the owner decides what to fix.
- **Hidden original content is seeded as `is_active = false`:** a former director, the 2018 annual return, the EASA certificate links (so the **EASA page shows only its header**, as on the original), the news ticker, the job advert, and the original contact and certificate images.
- **Pictures of text became real data:** contact details, the certificates table and the menu labels.
- **New wording on the home page** (headline, key figures, card descriptions, CTA text) was put together from facts stated on the original site. Review it in `page_sections` for the `home` page.
- **Fixed:** Board of Directors column headers (they were swapped), broken sitemap links (`.aspx`, `.htm`, an unrelated external site).
- **Removed:** "Best viewed at 1024 × 768", the SiteLock badge, and the old site's empty `bid/index.php` link.
- **Limitations:**
  - There is no admin UI or login, by design. Content is edited in the database; every edit is recorded in `change_history` and can be undone.
  - The change history doesn't cover structure changes, the seed, `TRUNCATE` or media files; keep daily backups for those.
  - Old inner-page header photos are only 730 px wide, so they appear behind a dark overlay to hide the low resolution. Larger photos can be swapped in through `pages.banner_image_url`.
  - The video is low resolution (320×240) because the source was.
  - Images are not resized automatically. Upload web-sized files (about 1600 px or less).
  - The page *content* is drawn in the browser. Titles, descriptions and preview images are in the server's HTML, and Google runs JavaScript so it indexes the content, but crawlers that don't run JavaScript only see the head tags.
  - There is no frontend test suite (the server, API and SEO behaviour are covered). The UI was checked manually and with automated browser runs.
  - There is no CI pipeline in the repository. Run `npm test` and `npm run build` before deploying (and always deploy to staging first).

---

## 16. Glossary

| Term | Meaning |
|---|---|
| **Slug** | The URL name of a page: `flying-training` → `/flying-training` |
| **Section** | One block of content on a page (`page_sections` row) |
| **Item** | A repeating entry inside a section (`section_items` row) |
| **Seed** | `db/seed.sql`, the script that loads the original content |
| **Proxy (Vite)** | In development, Vite forwards `/api` and `/media` to Express so the browser sees one origin |
| **SPA** | Single-page application: one HTML page; React swaps content as you navigate |
| **Outlet context** | React Router's way to pass data from `Layout` to the current page |
| **Portal** | Rendering a component somewhere else in the DOM (used for the mobile menu) |
| **Migration** | A numbered SQL file in `db/migrations` that changes the structure of a live database |
| **txid** | Transaction id: the same for every change saved together; used by `undo_transaction` |
| **Staging** | A private copy of the site where changes are checked before they go live |
| **is_active** | Show/hide switch on every content row |
