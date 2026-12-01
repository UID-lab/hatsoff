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
12. [Environments: development, staging, production](#12-environments-development-staging-production)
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
- **lets the owner change the site in an admin portal** (`/admin`: forms with a formatting toolbar, a live preview before saving, drag-and-drop ordering, a media library that resizes, renames and safely deletes files, change history with undo, password reset by email) or by editing database rows directly, with no code change and no redeploy;
- **answers visitors' questions in a chat assistant** (the helicopter button on every page): it asks for their email and phone number, then answers from the website's own content with a link to the page, and lists every enquiry in the admin portal. A **Privacy Policy** page explains how that data is handled;
- **documents its API** with OpenAPI / Swagger (`/api/docs`).

The React code contains layout and styling, not copy. If you want to change what the site *says*, change the database. If you want to change how the site *looks*, change the React components.

---

## 2. The big picture

Three pieces work together:

```mermaid
flowchart LR
    subgraph Browser["Visitor's browser"]
        UI["React website<br/>(HTML, CSS, JS)"]
        CHAT["Chat assistant<br/>(helicopter button)"]
    end
    subgraph EditorBrowser["Editor's browser"]
        ADM["Admin portal<br/>/admin"]
    end

    subgraph Server["Node.js server (Express)"]
        API["/api/*<br/>public JSON, read-only"]
        AAPI["/api/admin/*<br/>login, edit, upload, undo"]
        CAPI["/api/chat/*<br/>visitor details, questions"]
        DOCS["/api/docs<br/>Swagger"]
        MEDIA["/media/*<br/>images, PDFs, video"]
        STATIC["/ (production only)<br/>built React files"]
    end

    subgraph DB["PostgreSQL"]
        T["9 content tables"]
        HIS["change_history"]
        AU["admin_users"]
        CL["chat_leads,<br/>chat_messages"]
    end

    FILES[("server/public/media<br/>files on disk")]

    UI -- "fetch('/api/pages/facilities')" --> API
    API -- "SQL SELECT" --> T
    T -- "rows" --> API
    API -- "JSON" --> UI
    UI -- "&lt;img src='/media/...'&gt;" --> MEDIA
    MEDIA --- FILES
    STATIC -. "first page load" .-> UI
    ADM -- "login cookie +<br/>X-Hatsoff-Admin header" --> AAPI
    AAPI -- "who is logged in?" --> AU
    AAPI -- "INSERT / UPDATE / DELETE" --> T
    T -- "triggers record every change" --> HIS
    AAPI -- "uploads (resized)" --> FILES
    AAPI -- "password-reset links" --> SMTP[("Mail server<br/>(SMTP)")]
    CHAT -- "email + phone, then questions" --> CAPI
    CAPI -- "answers from the content" --> T
    CAPI -- "stores the enquiry" --> CL
    CAPI -. "new enquiry (optional)" .-> SMTP
    AAPI -- "Chat enquiries page" --> CL
```

What happens when someone visits a page:

1. The browser loads the React app (an almost empty HTML page plus a JavaScript bundle).
2. React works out which page was asked for from the URL (`/facilities`).
3. React calls the API (`GET /api/pages/facilities`).
4. Express queries PostgreSQL and returns the page as JSON.
5. React draws each block of content with the matching component.
6. Images, PDFs and the video referenced in that JSON are loaded from `/media/...`.

What happens when an editor saves a change in the admin portal:

1. The portal sends the changed fields to `/api/admin/tables/<table>/rows/<id>` with the login cookie, which holds a signed JSON Web Token (JWT).
2. Express checks the login and the input, then writes the row in one transaction labelled with the editor's email.
3. Database triggers record the old and new values in `change_history`.
4. The next visitor's page load reads the new value. Nothing is cached on the server, and nothing needs rebuilding.

What happens when a visitor uses the chat assistant (§ 6.10):

1. The helicopter button opens the chat. It asks for an email address, then a phone number, and sends both to `POST /api/chat/leads`, which stores them in `chat_leads` and returns a chat token.
2. A question (typed, or a suggestion button) goes to `POST /api/chat/ask` with the token.
3. The server answers from the website's own content (no outside service), stores the question in `chat_messages`, and returns a short text, the main points and a link to the page.
4. The team sees every visitor and their questions in the admin portal under **Chat enquiries**.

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
| Admin portal | **React** (same app, loaded only at `/admin`) | A separate 58 kB bundle; visitors never download it |
| Admin logins | **jose** (JSON Web Tokens, HS256) + Node **crypto** (scrypt password hashes) | Standard tokens: a cookie for the portal, `Authorization: Bearer` for API tools; no session table |
| Email | **nodemailer** (SMTP) | Password-reset links |
| File uploads | **multer** | Media-library uploads, checked by their content |
| Image processing | **sharp** (libvips) | Resizes uploaded photos (and existing ones on request), turns them upright, removes camera/GPS data |
| Drag and drop | **@dnd-kit** | Reordering rows with mouse, touch or keyboard, with screen-reader announcements |
| API documentation | **OpenAPI 3.1** + **swagger-ui-express** | Interactive documentation at `/api/docs` |
| Tests | **node:test** + **supertest**; **Playwright** | Server/API integration tests; browser tests of the website and the admin portal |

---

## 4. Folder structure

```
Hatsoff/
├── README.md                  ← how to install, develop, and deploy
├── ADMIN_PORTAL_GUIDE.md      ← complete end-to-end Admin Portal user guide (all 15 modules)
├── SHIPPED_SUMMARY.md         ← project history, Docker/Caddy stack summary, and ops reference
├── PROJECT_GUIDE.md           ← this document
├── package.json               ← convenience scripts that call into server/ and client/
├── .env.example               ← root Docker Compose & Caddy configuration template
├── docker-compose.yml         ← full-stack Docker Compose (PostgreSQL + db-init + app + Caddy)
├── docker-compose.dev.yml     ← local hot-reload override exposing PostgreSQL on 127.0.0.1:5432
├── Caddyfile                  ← env-driven Caddy reverse proxy (HTTP locally / Let's Encrypt HTTPS)
├── Dockerfile                 ← production image (website + API in one container)
├── scripts/
│   ├── start.sh               ← single-command macOS/Linux launcher (installs Colima if needed)
│   ├── start.ps1              ← single-command Windows launcher (installs Rancher Desktop if needed)
│   └── fetch-media.sh         ← downloads images/PDFs from the original site
│
├── db/
│   ├── schema.sql             ← base tables, change history, undo functions, permissions
│   ├── seed.sql               ← INSERTs all site content
│   ├── roles.sql              ← database logins for servers: hatsoff_web (read-only),
│   │                             hatsoff_admin (admin portal), hatsoff_editor (DBeaver)
│   └── migrations/            ← numbered structure changes for live databases (+ README rules)
│       ├── 0001_admin_portal.sql ← admin_users, "who" in the history, hatsoff_admin permissions
│       ├── 0002_password_reset.sql ← reset-link columns on admin_users
│       ├── 0003_chatbot.sql   ← chat assistant: chat_suggestions, chat_leads, chat_messages,
│       │                         chat_* settings, permissions (the newest apply_grants())
│       └── 0004_privacy_policy.sql ← the Privacy Policy page, its links, the chat's link to it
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
│   │   ├── openapi.js         ← the API description shown at /api/docs
│   │   ├── mail.js            ← sends email over SMTP (or prints it, in development)
│   │   ├── paths.js           ← where the media folder is (MEDIA_DIR)
│   │   ├── chat/              ← the chat assistant (/api/chat, § 6.10)
│   │   │   ├── routes.js      ← suggestions, visitor details, questions; rate limits, team email
│   │   │   ├── knowledge.js   ← reads the visible content into a word index (kept 30 s)
│   │   │   ├── answer.js      ← picks the answer: page, list, contact, for the team …
│   │   │   └── text.js        ← words, stems, stopwords, synonyms ("hostel" → accommodation)
│   │   ├── middleware/
│   │   │   ├── validate.js    ← zod-based param validation
│   │   │   └── errors.js      ← HttpError, 404 and error-to-JSON handler, friendly DB messages
│   │   └── admin/             ← the admin API (/api/admin)
│   │       ├── routes.js      ← login, tables, history/undo, media, users endpoints
│   │       ├── auth.js        ← login check, roles, X-Hatsoff-Admin header, asAdmin()
│   │       ├── session.js     ← JWTs (jose): create and check them; cookie and Bearer header
│   │       ├── passwords.js   ← scrypt hashing, password rules
│   │       ├── passwordReset.js ← "Forgot your password?" links and emails
│   │       ├── tables.js      ← which tables/columns are editable, labels, help, input conversion
│   │       ├── media.js       ← list and upload files (type and content checks)
│   │       ├── images.js      ← makes uploaded photos web-sized (sharp)
│   │       ├── optimizeMedia.js ← the same for images already in the library
│   │       ├── mediaUsage.js  ← where a file is used; moves links when it is renamed
│   │       ├── media-cli.js   ← npm run media:optimize
│   │       ├── chatLeads.js   ← chat enquiries: list, details, status/notes, export, delete
│   │       └── cli.js         ← npm run admin:create / admin:password / admin:list
│   └── test/                  ← api, admin, chat, content-tools, openapi, site, history, migrate, staging tests
│                                 (+ fixtures/, setup.js: tests run with NODE_ENV=test;
│                                 e2e-env.js: the throwaway database for the browser tests)
│
└── client/                    ← React app
    ├── index.html             ← HTML shell, font links
    ├── vite.config.js         ← dev server on 5173, proxies /api and /media to :4000
    ├── playwright.config.js   ← browser tests (npm run test:e2e)
    ├── e2e/                   ← the browser tests: one file per area (editing, ordering,
    │                             preview, formatting, media, users, password reset, chat …),
    │                             global-setup.js, login.setup.js, helpers.js
    ├── tailwind.config.js     ← brand colours, fonts, shadows
    └── src/
        ├── main.jsx           ← mounts <App/> inside <BrowserRouter>
        ├── App.jsx            ← routes: "/admin/*" → admin portal, "/" → HomePage, "/:slug" → ContentPage
        ├── index.css          ← Tailwind layers + shared classes (.btn-primary, .card …)
        ├── lib/api.js         ← fetch wrapper, media URL helper
        ├── lib/preview.js     ← preview mode: content from the admin portal, not the API
        ├── hooks/
        │   ├── useApi.js      ← fetch JSON for a path, with loading/error state
        │   ├── useSite.jsx    ← loads /api/site once, shares it via context
        │   ├── usePageData.js ← passes extra page data (home highlights) down
        │   └── useDocumentMeta.js ← sets <title> and meta description
        ├── pages/
        │   ├── HomePage.jsx   ← GET /api/home, renders its sections
        │   └── ContentPage.jsx← GET /api/pages/:slug, hero + sections
        ├── components/
        │   ├── layout/        ← Header, NavMenu, MobileMenu, PageHero, Footer, Layout …
        │   ├── sections/      ← one component per section_type + SectionRenderer
        │   ├── chat/          ← the chat assistant (§ 7.8): ChatLauncher (the helicopter
        │   │                     button), ChatWindow (the conversation, loaded on first use),
        │   │                     Helicopter (the drawing), chatApi.js (requests, storage)
        │   ├── SmartLink.jsx  ← chooses router Link vs <a> for a URL
        │   ├── RichText.jsx   ← formatted text: paragraphs, bold, italic, links, lists
        │   ├── Icon.jsx       ← inline SVG icons
        │   ├── StatusMessage.jsx ← loading skeleton, 404/error screen
        │   └── ErrorBoundary.jsx ← catches crashes, shows a message instead of a blank page
        └── admin/             ← the admin portal (§ 7.7)
            ├── AdminApp.jsx   ← its routes; loaded only when someone opens /admin
            ├── AuthContext.jsx← who is logged in; table descriptions
            ├── api.js         ← fetch wrapper for /api/admin (sends X-Hatsoff-Admin)
            ├── AdminLayout.jsx← sidebar, top bar, phone menu
            ├── Dashboard.jsx, TablePage.jsx, RowEditor.jsx, HistoryPage.jsx,
            │   MediaPage.jsx, UsersPage.jsx, AccountPage.jsx, ChatLeadsPage.jsx ← screens
            ├── LoginPage.jsx, ForgotPasswordPage.jsx, ResetPasswordPage.jsx
            │   (+ AuthScreen.jsx, their shared frame) ← logging in
            ├── fields.jsx     ← one form field per kind of value (text, switch, image, link …)
            ├── MediaLibrary.jsx ← file grid: upload, rename, delete; also the image picker
            ├── PreviewPane.jsx ← the live preview beside the editor
            ├── ui.jsx         ← buttons, dialogs, messages (toasts), confirm questions
            └── format.js      ← dates, sizes, row titles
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
    pages |o--o{ chat_suggestions : "answers from (optional)"
    chat_leads ||--o{ chat_messages : "asked"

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
        text app_user "admin-portal user, if any"
    }
    admin_users {
        serial id PK
        text email UK "lowercase; the login name"
        text name
        text role "admin | editor"
        text password_hash "scrypt"
        int session_version "bumped to log out everywhere"
        bool is_active
        timestamptz last_login_at
        text password_reset_hash "SHA-256 of the reset-link token"
        timestamptz password_reset_expires_at
        timestamptz password_reset_sent_at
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
    chat_suggestions {
        serial id PK
        text label "button text"
        text question "what it asks (empty = label)"
        int page_id FK "answer from this page"
        int sort_order
        bool is_active
    }
    chat_leads {
        serial id PK
        text email UK "one row per visitor"
        text phone
        text source_page "where the chat started"
        text status "new, contacted, closed"
        text notes "for the team"
        timestamptz created_at
        timestamptz last_seen_at
    }
    chat_messages {
        bigserial id PK
        int lead_id FK
        text question
        text outcome "page, list, contact, handoff, smalltalk, none"
        text answer_slug "page it answered from"
        text answer_title
        timestamptz created_at
    }
```

Every content table also has an `updated_at` column, which a trigger keeps current whenever a row changes, and a second trigger that records the change in `change_history` (§ 5.8). `schema_migrations` lists the migration files already applied (§ 5.9).

`chat_suggestions` is content like the others. `chat_leads` and `chat_messages` are different: they hold visitors' personal details (email, phone, questions), so they have **no** history trigger, the DBeaver editor login can't read them, and deleting an enquiry removes it for good (its questions go with it: `ON DELETE CASCADE`). The answer is stored as `answer_slug` text, not a link to `pages`, so it stays readable after a page is renamed or deleted.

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
| `chat_suggestions` | The buttons the chat assistant offers after "How can I help you?": text, the question it asks, optionally the page to answer from | `GET /api/chat/suggestions`, `POST /api/chat/ask` |
| `chat_leads` | Visitors who left their email and phone number in the chat (one row per email), with a status (`new`, `contacted`, `closed`) and notes for the team | `POST /api/chat/leads`; the Chat enquiries page |
| `chat_messages` | Every question asked in the chat, and how it was answered (`outcome`: page, list, contact, handoff, smalltalk, none) | `POST /api/chat/ask`; the Chat enquiries page |
| `change_history` | Every addition, change and deletion in the 9 content tables, with old and new values, and who made it | Admin portal (Change history page); DBeaver (`recent_changes` view, undo functions) |
| `admin_users` | Admin-portal logins: email, name, role (`admin` or `editor`), password hash, active or not, the pending password-reset link (as a hash) | `/api/admin/login`, `/token`, `/password/*`, the Users page, `npm run admin:*` |
| `schema_migrations` | Which `db/migrations` files have been applied | `npm run db:migrate` |

### 5.4 Menus (`nav_links.menu`)

| Menu | Where it appears |
|---|---|
| `top` | Dark utility bar at the very top (Home, What's New, Testimonials ▾, Policies ▾, Annual Returns, Route Map, Contact Us) |
| `main` | Main white menu bar (About Us ▾, Facilities, Training Courses ▾, Certification ▾, …) |
| `sidebar` | Footer "Resources" column |
| `subnav_training` | Tab buttons on the four training pages, and the footer "Training Courses" column |
| `subnav_about` | Tab buttons on Promoters / Board of Directors |
| `footer` | Bottom footer bar (Sitemap), after the links in the `top` menu's dropdowns (Testimonial 1 and 2, the policies) |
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

**Formatting in `body`** (and in `home_highlights.summary`): `**bold**`, `*italic*`, `***both***` and `[link text](/page)` everywhere; in text, list, table, link and split blocks also paragraphs (a blank line), bulleted lists (lines starting with `- `) and numbered lists (`1. `). Hero, CTA, image and video blocks show one paragraph, so lists aren't used there. The admin portal's toolbar writes this; `client/src/components/RichText.jsx` draws it.

### 5.6 Rules the database enforces

- `pages.slug` must be lowercase-with-hyphens (`^[a-z0-9]+(-[a-z0-9]+)*$`) and unique.
- `section_type`, `column_position`, `contact_details.kind` only accept the listed values (CHECK constraints).
- `home_highlights.accent_color` must look like `#aabbcc`.
- Deleting a page deletes its sections and their items (`ON DELETE CASCADE`). Deleting a menu parent deletes its dropdown children. These foreign keys are `DEFERRABLE INITIALLY IMMEDIATE`: checked immediately as usual, but `undo_transaction()` can postpone the check to the end of an undo.
- **`is_active = false` hides a row** everywhere without deleting it. The seed uses this for content the original site kept but did not show. The chat assistant never answers from a hidden page.
- Chat: `chat_leads.email` is unique and lowercase (one row per visitor), `status` is `new`, `contacted` or `closed`, and a question is 1 to 500 characters; a suggestion button's text is 1 to 40 characters.

### 5.7 How the database is created

```mermaid
flowchart TD
    A["npm run db:setup"] --> B["run-sql.js ../db/schema.sql"]
    B --> C["DROP content tables + schema_migrations<br/>(change_history, admin_users and<br/>chat enquiries are kept)<br/>CREATE tables, triggers, view,<br/>undo functions, apply_grants()"]
    C --> D["migrate.js"]
    D --> E["apply every file in db/migrations<br/>(each in its own transaction)"]
    E --> F["run-sql.js ../db/seed.sql"]
    F --> G["BEGIN<br/>SET LOCAL hatsoff.skip_history = on"]
    G --> H["TRUNCATE content tables<br/>INSERT settings, menus, pages, sections,<br/>items, highlights, news, contact details,<br/>chat suggestions"]
    H --> I["COMMIT → ✔ database ready<br/>(nothing recorded in change_history)"]
```

`run-sql.js` reads a file and sends it to PostgreSQL in one call, using `DATABASE_URL` from `server/.env`. The seed runs inside a transaction, so it either loads everything or nothing. With `NODE_ENV=production`, `run-sql.js` refuses to run unless `--force` is given (`npm run db:setup:force`).

> ⚠️ `db:setup` and `db:seed` **replace all content**. Any edits made directly in the database are lost. Back up first (see §14). On servers, they are used once, to create an empty database.

### 5.8 Change history and undo

Two triggers fire on every content row that is saved:

```mermaid
sequenceDiagram
    participant E as Editor (admin portal or DBeaver)
    participant T as Content table
    participant U as set_updated_at (BEFORE)
    participant R as record_change (AFTER)
    participant H as change_history

    E->>T: UPDATE contact_details SET value = '080-…' WHERE id = 2
    T->>U: row about to change
    U-->>T: updated_at = now()
    T->>R: row changed (OLD, NEW)
    R->>R: which columns really changed?<br/>(none → record nothing)
    R->>H: INSERT table, row key, action, changed columns,<br/>old_row, new_row, db_user, app_user, txid, client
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
    D & F & H --> I["recorded too, with note<br/>'undo of change #35;id'"]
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
| `hatsoff.app_user` | Session setting the admin API sets inside each save (the portal user's email); recorded as `app_user`, so the history shows *who* even though the portal always uses the same database login |
| `apply_grants()` | Gives `hatsoff_web` / `hatsoff_admin` / `hatsoff_editor` (from `db/roles.sql`) their permissions; re-run by `schema.sql`, the admin migration and `roles.sql` |

Not recorded: the seed, `TRUNCATE`, structure changes, and media files.

### 5.9 Migrations: changing the structure of a live database

`schema.sql` re-creates the tables, so it can only build a database from nothing. After launch, structure changes are numbered SQL files in `db/migrations/` (rules in its `README.md`). `npm run db:migrate` applies the ones not yet listed in `schema_migrations`, in name order, each in its own transaction. A failing file is rolled back and stops the run. Migrations never delete content, so they run on every deploy: first on staging, then on production.

Some migrations also add the content a new feature needs: 0003 the chat's settings and buttons, 0004 the Privacy Policy page and its links. They add it only where it's missing, so nothing someone has edited is overwritten, and `seed.sql` holds the same content for new databases.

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

With `NODE_ENV=production`, the server also warns at startup (`⚠` in the log) about settings it misses: no `JWT_SECRET` (the admin portal and the chat assistant are off), no `SMTP_HOST` or `SITE_URL` ("Forgot your password?" emails are off), and `CHAT_NOTIFY_EMAIL` without `SMTP_HOST` (chat enquiries aren't emailed, but are still in the portal).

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
    CO --> AD{"/api/admin/* ?"}
    AD -- yes --> ADR["admin router (§ 6.8)<br/>header check, login, roles,<br/>edits, uploads, history"]
    AD -- no --> MG{"GET / HEAD / OPTIONS?"}
    MG -- no --> E405["405 Method not allowed"]
    MG -- yes --> CC["Cache-Control header"]
    CC --> DC{"/api/docs or<br/>/api/openapi.json?"}
    DC -- "yes (API_DOCS_ENABLED)" --> SW["Swagger UI / OpenAPI file (§ 6.9)"]
    DC -- no --> RT["routes/api.js"]
    RT -- "no route matched" --> E404["404 JSON"]

    P -- "/media/*" --> ST["express.static(server/public/media)<br/>7-day cache, range requests for video"]
    P -- "/robots.txt" --> RB["robotsHandler"]
    P -- "/sitemap.xml" --> SM["sitemapHandler<br/>(active pages from DB)"]
    P -- "/something.html" --> RD["301 redirect → /something"]

    P -- "anything else" --> SPA{"client/dist exists?<br/>(production)"}
    SPA -- "/assets/*" --> AS["hashed JS/CSS/fonts<br/>cached 1 year (immutable)"]
    SPA -- "page URL" --> PH["createPageHandler (seo.js)<br/>index.html + real title, description,<br/>canonical, Open Graph, image preload<br/>200, or 404 + noindex"]
    SPA -- "/admin/*" --> APG["index.html titled 'Admin · HATSOFF'<br/>noindex, no-store"]
    SPA -- "no build (dev)" --> N404["404, use Vite on :5173"]

    RT -- "thrown error" --> ERR["errorHandler → JSON {error:{status,message}}"]
    ADR -- "thrown error" --> ERR
    ST -- "file missing" --> ERR
    SM -- "DB error" --> ERR
    PH -- "DB error" --> ERR
```

### 6.3 API endpoints

The public endpoints below are read-only and return JSON. Changes go through the admin endpoints (§ 6.8). The chat assistant has three endpoints of its own, which store visitors' details and questions but never change content (§ 6.10). Every endpoint is also described, with parameters and examples, at `/api/docs` (§ 6.9).

| Method & path | Returns | Built from |
|---|---|---|
| `GET /api/health` | `{status:"ok", database:"ok"}` or 503 | `SELECT 1` |
| `GET /api/site` | `{settings, navigation, contact, news}` | site_settings, nav_links, contact_details, news_items |
| `GET /api/home` | home page + `sections` + `highlights` | pages (slug `home`), page_sections, section_items, home_highlights |
| `GET /api/pages` | `[{slug, title}]` | pages |
| `GET /api/pages/:slug` | one page + `sections[]` (+ `items[]` each) | pages, page_sections, section_items |
| `GET /api/settings` / `navigation` / `contact` / `news` | the separate parts of `/api/site` | as above |
| `GET /api/chat/suggestions` | the chat's suggestion buttons | chat_suggestions (§ 6.10) |
| `POST /api/chat/leads` | a visitor's email + phone → a chat token | stores chat_leads |
| `POST /api/chat/ask` | a question → an answer from the website | all visible content; stores chat_messages |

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

`getSettings()`, `getNavigation()`, `getContactDetails()` and `getNews()` run at the same time, each on its own pooled connection. Settings come back as one flat object, e.g. `{ "logo_url": "/media/images/logo.jpg", "header_cta_label": "Book Your Training", … }`.

The admin preview (§ 6.8) calls the same functions on its single connection, inside a transaction that is rolled back. One connection runs one query at a time, so there `lookups()` in `content.js` runs them one after another.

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

### 6.8 The admin API (`/api/admin`)

The admin portal talks to these endpoints. They are the only part of the API that changes anything.

| Method & path | Who | Does |
|---|---|---|
| `POST /api/admin/login` | anyone | Checks email and password, puts a JWT in the session cookie (10 attempts per 15 minutes per IP) |
| `POST /api/admin/token` | anyone | The same check, but returns the JWT for API tools to send as `Authorization: Bearer …` (shares the login limit) |
| `POST /api/admin/logout` | anyone | Ends every token of that user (on every device) and clears the cookie |
| `POST /api/admin/password/forgot` | anyone | Emails a reset link if the address has an account; always the same answer (5 per 15 minutes per IP) |
| `POST /api/admin/password/reset` | anyone with a link | Sets a new password with the token from the link; logs the user out everywhere |
| `GET /api/admin/me` | logged in | The user and the environment |
| `POST /api/admin/me/password` | logged in | Change your own password (needs the current one); your other devices are logged out |
| `GET /api/admin/summary` | logged in | Row counts and the latest changes (dashboard) |
| `GET /api/admin/tables` | logged in | Every editable table: columns, labels, help, kind of field, choices |
| `GET /api/admin/tables/:table/rows` | logged in | All rows of a table, plus the options for its drop-downs |
| `POST /api/admin/tables/:table/rows` | logged in | Add a row (201) |
| `PUT /api/admin/tables/:table/rows/:id` | logged in | Change the fields sent, nothing else (`site_settings` uses its `key` as `:id`) |
| `DELETE /api/admin/tables/:table/rows/:id` | logged in | Delete; returns the `txid` that undoes it |
| `GET /api/admin/history` | logged in | Change history; filters `table`, `rowKey`, `before`, `limit` |
| `POST /api/admin/history/:id/undo` | logged in | `undo_change(id)` |
| `POST /api/admin/history/transactions/:txid/undo` | logged in | `undo_transaction(txid)` |
| `POST /api/admin/tables/:table/reorder` | logged in | New order for one whole group (e.g. every section of a page): `sort_order` 10, 20, 30 … in one undoable save |
| `POST /api/admin/preview` | logged in | What a public endpoint would return with an unsaved change (applied, then rolled back) |
| `GET` / `POST /api/admin/media` | logged in | List files with how often each is used / upload one (form field `file`) |
| `GET /api/admin/media/usage?path=` | logged in | Where one file is used |
| `POST /api/admin/media/rename` | logged in | Rename a file; links to it change in the same save |
| `DELETE /api/admin/media?path=` / `POST /api/admin/media/restore` | logged in | Delete an unused file to the trash (30 days) / bring it back |
| `POST /api/admin/media/optimize` | admins | Make existing images web-sized (`apply: false` reports only) |
| `GET` / `POST /api/admin/users`, `PUT /api/admin/users/:id`, `POST /api/admin/users/:id/password` | admins | List and add portal users, change their name, role or active state, set a new password |
| `GET /api/admin/chat/leads` | logged in | Chat enquiries, most recent first, 50 per page; filters `status`, `q` (email, phone or notes), `page` |
| `GET` / `PUT /api/admin/chat/leads/:id` | logged in | One enquiry with every question and how it was answered / change its `status` or `notes` |
| `DELETE /api/admin/chat/leads/:id` | admins | Delete an enquiry and its questions for good (e.g. when the person asks) |
| `GET /api/admin/chat/export` | logged in | The enquiries as a spreadsheet (CSV), with the same filters |

Logging in, then saving a change:

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser (admin portal)
    participant A as /api/admin router
    participant DB as PostgreSQL

    B->>A: POST /login {email, password}<br/>+ X-Hatsoff-Admin: 1
    A->>A: header present? (else 403)<br/>under the rate limit? (else 429)
    A->>DB: SELECT … FROM admin_users WHERE email = $1
    A->>A: verify the scrypt hash<br/>(a dummy hash for unknown emails,<br/>so both cases take the same time)
    A-->>B: Set-Cookie hatsoff_admin = JWT {sub, sv, iat, exp, iss, aud} signed HS256<br/>HttpOnly · SameSite=Strict · Secure · Path=/api/admin · 12 h
    B->>A: PUT /tables/contact_details/rows/8 {value}<br/>cookie + X-Hatsoff-Admin
    A->>A: JWT genuine? (HS256 only, issuer, audience, expiry, else 401)
    A->>DB: user still active, same session_version? (else 401)
    A->>A: known table? valid input? (else 404, or 400 per field)
    A->>DB: BEGIN · set_config('hatsoff.app_user', email)<br/>UPDATE … RETURNING * · COMMIT
    Note over DB: triggers: updated_at, and change_history<br/>with app_user = the email
    A-->>B: the saved row (JSON)
```

- **The forms come from the database.** `GET /tables` reads the columns from `information_schema` and adds labels, help texts, choices and the kind of field (text, long text, switch, number, drop-down, image, link, colour, list) from `server/src/admin/tables.js`. A new column shows up in the portal without code changes.
- **Only what changed is sent.** `PUT` updates only the fields in the request, so two people editing different fields of one row don't overwrite each other.
- **Database rules become sentences.** A duplicate slug or an unknown block type is refused by the database, and `errors.js` turns the constraint name into a message such as "Another page already uses this slug".
- **JSON Web Tokens.** A login produces a standard JWT (RFC 7519), signed with `JWT_SECRET` (HS256). Its claims: `sub` (user id), `sv` (the user's `session_version`), `iat`/`exp` (issued, expires after 12 hours), `iss`/`aud` (this site). Only HS256 is accepted (no `alg: none`, no algorithm switching), and no email, role or password is inside. The portal keeps it in an HttpOnly cookie that page scripts can't read; API tools get it from `POST /token` and send `Authorization: Bearer <token>`. Requests with a Bearer token don't need the `X-Hatsoff-Admin` header, because a browser never adds that token by itself; a `Basic` login added by a proxy (staging) is ignored.
- **Logging out everywhere.** Logging out, changing a password, changing someone's role or deactivating them increases `session_version`. Every request compares the token's `sv` with the database, so all older tokens stop working at once, cookies and Bearer tokens alike.
- **Uploads** (`media.js`): JPG, PNG, WebP, GIF, PDF, MP4 and WebM only. The first bytes must match the type, so a renamed script is refused, and SVG is never accepted because it can contain scripts. Names are cleaned (`My Photo.JPG` → `my-photo.jpg`), an existing file is never overwritten (`-2`, `-3` … is added), and `MAX_UPLOAD_MB` limits the size.
- **Photos are made web-sized** (`images.js`, with sharp). JPG, PNG and WebP images are turned upright (phones often store photos sideways with an orientation tag), scaled down to fit `IMAGE_MAX_PX` (2000 px by default, never enlarged), stripped of hidden data such as camera details and GPS location, and re-compressed. An image that needs none of this and wouldn't get at least 10 % smaller is kept byte for byte, so nothing is recompressed for no gain. GIFs and animated images are kept as uploaded. The answer says what happened, e.g. 4000×3000, 8.1 MB → 2000×1500, 650 KB.
- **Reordering** (`POST …/reorder`): the ids must be one complete group, as `orderGroup` in `GET /tables` defines it (sections of one page, items of one section, links of one menu level). Mixed groups are refused (400), and so is a list that changed meanwhile (409), so a stale screen can't scramble the order.
- **Preview** (`POST /preview`): opens a transaction, sets `hatsoff.skip_history`, applies the change exactly as a save would (same validation, so it fails the same way), builds the JSON with the same code as the public API (`contentFor()` in `services/content.js`), and always rolls back. It is exempt from the general API rate limit because it reloads while someone types; it needs a login.
- **Renaming a file** checks every text value of the content tables for its path (whole paths only: `a.jpg` doesn't match `a.jpg.bak`), renames the file, and changes those values in one save noted "file renamed: … → …". If that save fails, the file is renamed back.
- **Deleting a file** is refused while anything uses it (409, with the list). Otherwise the file moves to `media/.trash` for 30 days; `/media/restore` puts it back. Dot-folders such as `.trash` and `.originals` are never served.
- **Rules for users:** there is always at least one active admin; nobody can deactivate themselves or remove their own admin role; users are deactivated, never deleted.
- **Switched off** (503) when `NODE_ENV=production` and `JWT_SECRET` isn't set.

"Forgot your password?":

```mermaid
sequenceDiagram
    autonumber
    participant U as Browser
    participant A as /api/admin
    participant DB as PostgreSQL
    participant M as Mail server (SMTP)

    U->>A: POST /password/forgot {email}
    A-->>U: 200 {ok} straight away, whether or not the email has an account
    A->>DB: UPDATE admin_users SET reset hash, expiry (+60 min), sent_at<br/>WHERE email = … AND is_active AND no email in the last minute
    alt a row was updated
        A->>A: random 256-bit token, only its SHA-256 is stored
        A->>M: email with SITE_URL/admin/reset-password#35;token=…
    end
    Note over U: the user opens the link, and the page takes the token<br/>out of the address bar (it comes after the #35;, so it is never sent to a server or logged)
    U->>A: POST /password/reset {token, new password}
    A->>DB: hash matches, not expired, user active? (else 400)
    A->>DB: new password hash, session_version + 1, reset fields cleared
    A->>M: "Your password was changed" to the account's address
    A-->>U: 200 → log in with the new password
```

- **No account fishing:** the answer is the same, and comes at once, for every address; the email is sent afterwards, so its timing reveals nothing either.
- **Links can't be redirected:** on servers the link always starts with `SITE_URL`, never with the request's `Host` header, which an attacker could forge to receive someone's link.
- **Single use, short life:** 60 minutes; using it, asking for a new one, or changing the password any other way ends it. At most one email per minute per account.
- **Without a mail server** (`SMTP_HOST` empty), development prints the email in the API log, and servers answer 503 "not set up". Tests (`NODE_ENV=test`) never send real email.

Preview before saving:

```mermaid
sequenceDiagram
    autonumber
    participant E as Editor (RowEditor + PreviewPane)
    participant F as Frame: the real page with ?preview
    participant A as /api/admin/preview
    participant DB as PostgreSQL

    E->>F: open /facilities?preview=1 in an iframe (same site only)
    F->>E: postMessage "request /site", "request /pages/facilities"
    E->>A: POST {path, table, id, values: the unsaved change}
    A->>DB: BEGIN · skip history · UPDATE … (as a save would)
    A->>DB: SELECT … (the same queries as the public API)
    A->>DB: ROLLBACK (nothing is stored)
    A-->>E: the JSON the page would get
    E-->>F: postMessage response → the page draws it
    Note over E,F: after each pause in typing: "refresh",<br/>and the frame asks again (scroll position kept)
```

### 6.9 API documentation (Swagger)

`server/src/openapi.js` describes every endpoint, public and admin, in OpenAPI 3.1: parameters, request bodies, answers and examples.

| Address | What |
|---|---|
| `/api/docs` | Swagger UI: read the documentation and **Try it out** in the browser |
| `/api/openapi.json` | The same description as a file, for Postman, Insomnia or code generators |

- To try the admin endpoints in Swagger UI: run `POST /admin/token`, copy `access_token`, then **Authorize** → `bearerAuth` → paste. (Or log in at `/admin` in the same browser and enter `1` for `adminHeader`.)
- `API_DOCS_ENABLED=false` switches both addresses off (404).
- `server/test/openapi.test.js` checks that the description is valid and that every documented endpoint exists, so the documentation can't quietly drift away from the code. Add new endpoints to `openapi.js` too.

### 6.10 The chat assistant (`/api/chat`)

The helicopter button on every page opens a chat (§ 7.8). It asks for an email address and a phone number, then answers questions **from the website's own content**. No outside service is used: nothing leaves the server, nothing costs money per question, and it never makes up facts, because every answer is text from a page, with a link to it.

```mermaid
sequenceDiagram
    autonumber
    participant V as Visitor (chat window)
    participant C as /api/chat
    participant K as knowledge.js
    participant DB as PostgreSQL
    participant M as Mail server
    V->>C: POST /leads {email, phone, page}
    C->>DB: chat_leads: find by email, or INSERT
    C-->>M: new visitor → CHAT_NOTIFY_EMAIL (if set)
    C-->>V: {token, suggestions}
    V->>C: POST /ask {token, question, slug?}
    C->>C: check the token (audience hatsoff-chat)
    C->>K: the content (cached 30 s)
    K->>DB: visible pages, sections, items, contact details, menus, chat settings
    C->>C: answer.js picks the answer
    C->>DB: INSERT chat_messages (question, outcome, page)
    C-->>V: {kind, text, points, items, contact, links, suggestions}
```

**Endpoints**

| Method & path | What it does |
|---|---|
| `GET /api/chat/suggestions` | The buttons offered after "How can I help you?" (`chat_suggestions`, in order) |
| `POST /api/chat/leads` | `{email, phone, page}` → `{token, expiresInDays: 30, suggestions}`. 201 for a new visitor, 200 for a known email (the same row, the new phone number) |
| `POST /api/chat/ask` | `{token, question, slug?}` → the answer. `slug` comes from a suggestion button that names a page: the answer then comes from that page |

**How an answer is found** (`server/src/chat/`)

1. `knowledge.js` reads every **visible** page (not the sitemap) with its visible sections and items, the contact details, the menus and the `chat_*` settings, and keeps them for `KNOWLEDGE_SECONDS` (30): an edit in the portal is answered within half a minute. For each page it collects words from the title (and the menu labels and home-page cards that point to it), the headings, the description, and the text and items.
2. `text.js` turns the question into topic words: lowercase, without stopwords ("what", "do", "you" …), roughly stemmed ("simulators" → "simulator", "facilities" → "facility"). A word the website doesn't use is translated to the website's words (`SYNONYM_GROUPS`: "hostel", "room", "lodging" → accommodation; "gym" → gymnasium; "sim" → simulator …).
3. `answer.js` first looks for a few kinds of question:

| The question | The answer (`kind`) | Stored `outcome` |
|---|---|---|
| hello, good morning / thanks, bye | a greeting, "How can I help you?" (`smalltalk`) | `smalltalk` |
| "call me", "talk to someone", prices, fees, booking, admission, dates | "Our team will get in touch with you at {email}" (`chat_handoff`), contact numbers, and a link to the page named in the question | `handoff` |
| privacy, cookies, GDPR, consent, "personal data", or "my email / my phone / my data …" with use, share, keep, delete, safe, why … | the best-matching section of the **Privacy Policy** page and a link to it (`page`) | `page` |
| jobs, careers, vacancies | contact details (`contact`) | `contact` |
| where, address, directions, route, map | the address, links to the route map and Contact Us (`contact`) | `contact` |
| contact, phone, email, enquiry | all contact details and a link to Contact Us (`contact`) | `contact` |
| "who are you", "what is HATSOFF", "who owns" | the page about the HAL–CAE joint venture (`page`) | `page` |
| only course words ("which training courses do you offer?") | the training courses, from the `subnav_training` menu, each with a link (`list`) | `list` |

   The Privacy Policy is the page `chat_privacy_url` points to (else the page `privacy-policy`). Its text mentions email, phone numbers, the route map and security, so it would match many questions that aren't about personal data ("what is your phone number?"): it answers only the privacy questions above, and is left out of everything below.

   Otherwise every visible page gets a score: each matching word counts more when it is rare on the site (inverse document frequency) and when it is in the title (×6), a heading (×3), the description (×2) or the text (×1); the visitor's own words count fully, the website's words for them 0.8, related words 0.3; pages that match more of the question are preferred; the home page, which sums up the others, counts half. Then:
   - nothing reaches 2 → `none`: `chat_no_answer` ("passed your question to our team, they'll reply to {email}") with the contact numbers;
   - several pages within 75 % of the best, and the question doesn't name one → `list` of up to 5 pages, each with its description and a link;
   - otherwise `page`: from the best-matching section of the best page, its text (at most about 380 characters), up to 6 points (list rows, table rows, cards; "…and 3 more on the page"), a link to the page, and buttons for the next question (other good matches first, then the usual suggestions).

**Security and privacy**

- Only `POST /api/chat/leads` and `/ask` write to the database, and only to `chat_leads` and `chat_messages`. On servers the website's database login (`hatsoff_web`) may insert there and update a visitor's phone number and last activity, but it can't read phone numbers, notes or questions back (column permissions in `apply_grants()`, migration 0003). Content stays read-only.
- The chat token is a JWT signed with `JWT_SECRET`, with a different audience (`hatsoff-chat`) from the admin token, so neither is accepted in place of the other. It holds only the visitor's row id and expires after 30 days. Deleting the enquiry makes it useless (401 → the chat asks for the details again).
- Limits per IP address: 10 attempts an hour to leave details, 60 questions per 10 minutes (on top of the general API limit). A hidden form field catches spam robots. Questions are at most 500 characters; answers are plain text (no HTML), and links are only the site's own pages, `tel:` and `mailto:`.
- Without `JWT_SECRET` in production, the chat answers 503 (like the admin portal). With `chat_enabled` not `true`, it answers 404 and the button isn't shown.
- **New visitor email:** with `CHAT_NOTIFY_EMAIL` set (and the email settings), the team gets an email with the visitor's email, phone and the page they started on, and a link to **Chat enquiries**. Sending never delays or breaks the chat. A returning email doesn't send another one.
- **The Privacy Policy page** (`/privacy-policy`, migration 0004) tells visitors all of this; the chat links to it under its privacy note. Keep the two in step: a change to what the chat collects or keeps belongs in the policy too (§ 15).

---

## 7. The frontend (React + Tailwind)

### 7.1 Component tree

```mermaid
flowchart TD
    main["main.jsx<br/>BrowserRouter"] --> App["App.jsx"]
    App --> EB["ErrorBoundary"]
    EB --> RT["Routes"]
    RT -- "/admin/*" --> ADM["AdminApp<br/>(separate bundle, § 7.7)"]
    RT -- "everything else" --> SP["SiteProvider<br/>(loads /api/site once)"]
    SP --> L["Layout"]

    L --> STT["ScrollToTop"]
    L --> HD["Header"]
    L --> OUT["&lt;Outlet/&gt; (current page)"]
    L --> EX["ExtrasBand<br/>(news / job ad, if switched on)"]
    L --> FT["Footer"]
    L --> CL["ChatLauncher<br/>(helicopter button, § 7.8)"]
    CL -. "first open" .-> CW["ChatWindow<br/>(separate bundle)"]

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
| `/admin`, `/admin/…` | The admin portal (§ 7.7). Its code is downloaded only now |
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
- **What covers what** (`z-index`, highest on top): the "Skip to content" link `z-[100]`, the chat window `z-[80]` and its button `z-[75]`, the staging badge `z-[70]`, the phone menu `z-[60]`, the utility bar `z-[55]`, the sticky main bar `z-50`. The utility bar sits above the main bar so that its dropdowns (Testimonials, Policies), which hang down over the main bar, stay visible and clickable. A browser test checks this (§ 13.1).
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

### 7.7 The admin portal (`/admin`)

```mermaid
flowchart TD
    AA["AdminApp<br/>(lazy-loaded)"] --> PR["ToastProvider · ConfirmProvider"]
    PR --> AP["AuthProvider<br/>GET /api/admin/me, then /tables"]
    AP --> R{"route"}
    R -- "/admin/login" --> LP["LoginPage"]
    R -- "/admin/forgot-password" --> FP["ForgotPasswordPage"]
    R -- "/admin/reset-password#35;token=…" --> RP["ResetPasswordPage"]
    R -- "anything else" --> RL{"logged in?"}
    RL -- no --> LP
    RL -- yes --> AL["AdminLayout<br/>sidebar · top bar · phone menu"]
    AL --> D["Dashboard"]
    AL --> TPG["TablePage /admin/t/:table<br/>search, filters, list"]
    TPG --> RE["RowEditor (side panel)<br/>one Field per column"]
    TPG --> DND["drag and drop<br/>(one whole group shown)"]
    RE --> PV["PreviewPane<br/>the real page, unsaved change applied"]
    RE --> F["fields.jsx<br/>text · switch · drop-down · image · link …<br/>formatting toolbar"]
    F --> ML["MediaLibrary (picker)"]
    AL --> H["HistoryPage<br/>grouped by save, Undo"]
    AL --> M["MediaPage → MediaLibrary"]
    AL --> U["UsersPage (admins only)"]
    AL --> CE["ChatLeadsPage /admin/chat<br/>enquiries, questions, status, export"]
    AL --> AC["AccountPage"]
```

- **One screen for every table.** `TablePage` and `RowEditor` are generic: they draw the list and the form from `GET /api/admin/tables`. The sidebar groups the tables as Content, Navigation, Site and Chat. `/admin/t/<table>?q=…` opens a table with a search filled in (e.g. `site_settings?q=chat_`).
- **Navigation follows the data:** Pages → *Sections ›* → *Items ›*; Menus → *Dropdown links ›*. Filters live in the address (`/admin/t/page_sections?page_id=4`), so a filtered list can be bookmarked. A new row gets the current filter and the next *Order* number.
- **Forms that know the block type.** A page section shows only the fields its type uses (§ 5.5) and says what its items hold; **Show more fields** reveals the rest.
- **Hard to lose work:** closing a form with unsaved changes asks first; deleting asks first and says what else goes with it; the message after a delete has **Undo**; Escape closes only the top dialog; messages appear at the top so they never cover a Save button.
- **Site settings** choose their input from the key: `…_enabled` is a switch, `logo_url` and `…image_url` an image picker, other `…_url` keys a link field.
- **Sessions:** any 401 answer returns you to the login page, which then takes you back to where you were. The portal never sees its JWT: it lives in the HttpOnly cookie.
- **Forgot / reset password:** the login page links to `/admin/forgot-password`. The emailed link opens `/admin/reset-password#token=…`; the page keeps the token in memory, removes it from the address bar, and after saving sends you to the login page with a confirmation.
- **Uploads** report what happened to each photo, e.g. "resized from 4000×3000 to 2000×1500 (8.1 MB → 650 KB)".
- **Drag and drop:** when the list shows one whole group (e.g. *Page* filter set, no search), each row gets a handle. Drag it with the mouse or a finger, or focus it and press Space, the arrow keys and Space again; screen readers are told what happens. The new order is saved at once, with **Undo** in the message. Otherwise the list says which filter to set.
- **Preview:** the **Preview** button shows the real page with the unsaved change, beside the form on wide screens and over it on small ones. It follows your typing, can switch between desktop, tablet and phone widths and between pages, and says when a change can't be shown (for the same reasons it couldn't be saved). Links inside the preview keep the change applied.
- **Formatting toolbar** on text the site shows formatted (`format` in the table description): **B**, *I*, link (a small box that only accepts site pages, `https://`, `mailto:` and `tel:`), and for full text blocks bulleted and numbered lists; Ctrl/⌘ + B, I, K. Pressing a button again removes it. What it writes is plain text (`**bold**`, `*italic*`, `[text](/page)`, `- item`), drawn by `RichText.jsx`, so DBeaver users can type it too.
- **Media library:** each file shows how many places use it. **Rename** changes the links too; **Delete** is offered only for files nothing uses (otherwise it lists where the file is used); both have **Undo**. Admins also get **Make existing images web-sized**: a report of what would change, then one click to apply.
- **Chat enquiries** (`ChatLeadsPage`, `/admin/chat`, in the Chat group above *Chat suggestions*): everyone who left their details in the chat, most recent first, with tabs per status (New, Contacted, Closed), a search over email, phone and notes, and **Export (Excel)**. A row shows the phone number, how many questions, the latest one, and **For the team: N** when the assistant passed questions on (no answer, prices, bookings). Opening one shows the email and phone as links, where the chat started, the status buttons, notes, and every question with how it was answered (and the page). Admins can delete an enquiry for good. The dashboard shows how many are new.
- **Accessibility:** every field has a label (hints linked with `aria-describedby`), errors are announced (`role="alert"`), messages use an `aria-live` region, dialogs are `aria-modal`, and everything works with the keyboard.

### 7.8 The chat assistant on the website (`components/chat`)

- **`ChatLauncher`** (in `Layout`, so on every page; not in the admin portal's preview): the round lime button with the helicopter at the bottom right, and an **Ask us** label beside it on larger screens (`chat_launcher_label`). It is shown when `chat_enabled` is `true`. The rotors turn when it's pointed at or focused, and for a moment when the page loads.
- **`ChatWindow`** is a separate file, downloaded the first time someone opens the chat (or points at the button), so visitors who never use it don't load it. On a computer it is a panel above the button; on a phone it fills the screen, and a link in an answer closes it so the page shows.
- **The conversation:** greeting (`chat_greeting`) → email question with the privacy note and a link to the Privacy Policy (`chat_ask_email`, `chat_privacy_note`, `chat_privacy_url`, `chat_privacy_label`) → phone question (`chat_ask_phone`) → `POST /api/chat/leads` → "How can I help you?" (`chat_ask_help`) with the suggestion buttons. The chat checks the email and phone itself and explains a mistake in words. Each answer shows its text, points (✓), several pages as cards, contact details (phone and email as `tel:` / `mailto:` links), link buttons, and buttons for the next question. While it looks up an answer, the helicopter's rotors turn and three dots show.
- **What it remembers in the browser:** the chat token and the email for 30 days (`localStorage`), so a returning visitor is greeted with "Welcome back!" and not asked again; the conversation for the browser session (`sessionStorage`, last 60 messages), so reloading or changing page keeps it. If the token stops working (expired, or the enquiry was deleted), it asks for the details again. **Start over** (↻) forgets both. Without storage (private windows), it still works and just forgets.
- **Accessibility:** a labelled `dialog` (not modal: the page stays usable), the messages in a `role="log"` live region so screen readers read each answer, labelled inputs, Escape closes it and returns the keyboard focus to the button, and no animation for people who ask their system for less motion.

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
    participant O as Owner (admin portal)
    participant AA as /api/admin
    participant DB as PostgreSQL
    participant API as /api (public)
    participant V as Visitor's browser

    O->>AA: Contact details › Board No › Save "080-25120199"
    AA->>DB: BEGIN · app_user = owner's email<br/>UPDATE contact_details … · COMMIT
    Note over DB: triggers update updated_at and<br/>record the change in change_history
    AA-->>O: "Saved. It's live on the site now."
    V->>API: next page load → GET /api/site
    API->>DB: SELECT … (fresh read, no server cache)
    DB-->>API: new value
    API-->>V: JSON with new number (Cache-Control: no-store)
    Note over V: header bar, footer, Contact Us<br/>and CTA band all show the new number
```

An edit made in DBeaver (`UPDATE contact_details SET value='080-25120199' WHERE label='Board No';`) follows the same path from the database onwards; its history entry shows the database login instead of a portal user.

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

### 8.5 A visitor asks the chat assistant, and the team follows up

```mermaid
flowchart TD
    A["Visitor clicks the helicopter"] --> B["Greeting + 'what's your email address?'<br/>+ privacy note"]
    B -. "Read our privacy policy" .-> PP["Privacy Policy page<br/>(on a computer the chat stays open)"]
    B --> C{"valid email?"}
    C -- no --> B
    C -- yes --> D["'And your phone number?'"]
    D --> E{"7–15 digits?"}
    E -- no --> D
    E -- yes --> F["POST /api/chat/leads<br/>→ chat_leads, token in the browser"]
    F -. "CHAT_NOTIFY_EMAIL set" .-> N["Email to the team"]
    F --> G["'How can I help you?' + suggestion buttons"]
    G --> H["Question (typed or a button)"]
    H --> I["POST /api/chat/ask → answer from the website<br/>question stored in chat_messages"]
    I --> J{"kind"}
    J -- "page / list / contact" --> K["Text, points, link → the page opens"]
    J -- "handoff / none" --> L["'Our team will get in touch at {email}'<br/>+ contact numbers"]
    K --> H
    L --> H
    N --> P["Admin portal → Chat enquiries:<br/>questions, 'For the team', status, notes, export"]
    I --> P
```

---

## 9. Media files (images, PDFs, video)

- Stored on disk in `server/public/media/{images,pdf,video}` and served at `/media/...`.
- **The database stores only the path** (e.g. `/media/images/logo.jpg`). Full `https://…` URLs also work in any image or link column.
- **Uploads:** the admin portal's media library saves new files into the same folders, by type, and never overwrites an existing file. Photos are resized to fit `IMAGE_MAX_PX` (2000 px), turned upright and stripped of camera/GPS data on the way in (§ 6.8). On servers the folder must be writable by the website (user id 1000) and backed up, because uploaded files exist only there.
- **Rename and delete** in the portal: links follow a rename; a delete is refused while something uses the file, and goes to `media/.trash` for 30 days.
- **Existing images:** `npm run media:optimize` lists the images that are too large or would shrink a lot (at least 30 % and 100 KB); `npm run media:optimize -- --apply` changes them, keeping the originals in `media/.originals`. Names don't change, so no link breaks. The same is in the portal for admins. Small logos are left alone so they stay sharp.
- **`MEDIA_DIR`** moves the whole folder elsewhere (the browser tests use a throwaway one).
- They are not in git or the code zip because they are large (about 120 MB). `scripts/fetch-media.sh` downloads them from the original site, and on macOS (with `sips`) or with ImageMagick it shrinks the gallery photos to 1600 px.
- The video was converted from a 71 MB GIF to `video/tv-documentary.mp4` (8 MB, 320×240, no sound, as in the original) with a cover image `tv-documentary-poster.jpg`. These two files are not on the original site, so they are shipped separately.

```mermaid
flowchart LR
    A["Original site<br/>hatsoff-training.com"] -- "scripts/fetch-media.sh (curl)" --> B["server/public/media"]
    B -- "sips / ImageMagick" --> C["gallery resized ≤1600px"]
    D["tv-documentary.gif"] -- "ffmpeg (done once)" --> E["tv-documentary.mp4 + poster.jpg"]
    E --> B
    B -- "express.static /media" --> F["Browser"]
    G["Admin portal<br/>Media library"] -- "POST /api/admin/media<br/>(type + content checks,<br/>photos resized)" --> B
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
| `JWT_SECRET` | empty | Signs the admin login tokens (JWT, HS256; 32+ characters). Required when `NODE_ENV=production`, otherwise the portal is off (503). In development a secret is derived from `DATABASE_URL` |
| `ADMIN_DATABASE_URL` | empty | Database login of the admin API; empty = `DATABASE_URL`. `hatsoff_admin` on servers |
| `MAX_UPLOAD_MB` | `25` | Largest file the media library accepts |
| `IMAGE_MAX_PX` | `2000` | Uploaded photos are scaled down to fit this many pixels; `0` keeps them as uploaded |
| `MEDIA_DIR` | empty | The media folder (served at `/media`); empty = `server/public/media` |
| `LOGIN_LIMIT_PER_15_MIN` | `10` | Login attempts per 15 minutes per IP address (portal and `POST /api/admin/token`) |
| `API_DOCS_ENABLED` | `true` | Serve `/api/docs` and `/api/openapi.json` |
| `SMTP_HOST`, `SMTP_PORT` (`587`), `SMTP_SECURE` (`false`), `SMTP_USER`, `SMTP_PASS` | empty | Mail server for password-reset emails. Empty host: emails are printed in the log (development) or the feature is off (servers) |
| `MAIL_FROM` | `SMTP_USER` | Sender of those emails |
| `CHAT_NOTIFY_EMAIL` | empty | Who is emailed when a visitor leaves their details in the chat (several: commas). Needs the SMTP settings. Empty = no email; the enquiries are always in the portal |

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
| `chat_enabled` | `'true'` shows the chat assistant (the helicopter button); anything else hides it, and `/api/chat` answers 404 |
| `chat_bot_name`, `chat_launcher_label` | The chat's name, and the text beside the button (empty = the button only) |
| `chat_greeting`, `chat_ask_email`, `chat_privacy_note`, `chat_ask_phone`, `chat_ask_help` | What the chat says, in order |
| `chat_no_answer`, `chat_handoff` | When nothing on the website matches / for prices, bookings and "call me". `{email}` becomes the visitor's email address |
| `chat_privacy_url`, `chat_privacy_label` | The link after the privacy note (`/privacy-policy`, "Read our privacy policy"); an empty URL shows no link. The page it points to answers the chat's privacy questions (§ 6.10) |

---

## 11. Error handling

| Layer | Mechanism |
|---|---|
| Config | zod validation at startup; clear message + exit code 1 |
| Routes | `asyncHandler` forwards rejected promises to the error middleware |
| Input | `validate({ params })` → 400 with a `details[]` list of field errors |
| Not found | `HttpError(404)` for missing pages; `notFoundApi` for unknown API paths |
| Wrong method | 405 with an `Allow: GET, HEAD` header (public API) |
| Admin input | 400 with one message per field in `details[]`; database rule violations get plain-language messages (`FRIENDLY` in `errors.js`) |
| Admin access | 401 without a valid token (a Bearer request also gets `WWW-Authenticate: Bearer error="invalid_token"`); 403 without the `X-Hatsoff-Admin` header (cookie requests), or for an editor on an admins-only action |
| Password reset | 400 for an invalid, used or expired link; 503 when email isn't set up on the server |
| Undo refused | 409 with the reason from the database ("… was changed after it. Undo the later changes first.") |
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
| Abuse | The public API is read-only (405 for writes); only `/api/admin`, behind a login, changes content; the chat writes only visitors' details and questions (`/api/chat`, 10 detail attempts an hour and 60 questions per 10 minutes per IP, a hidden field for spam robots); rate limit per IP; request timeouts on the database |
| Third parties | None at runtime except the Google Maps embed on Route Map (fonts are self-hosted) |
| Least privilege | `db/roles.sql` creates a database login for the website that reads content and may only add chat enquiries (it can't read phone numbers or questions back), and a content-only one for the admin portal (no structure changes, can't alter the history or delete users); the Docker image runs as the non-root `node` user |
| Admin passwords | scrypt with a random salt each; at least 12 characters; the same answer and timing for an unknown email and a wrong password; 10 login attempts per 15 minutes per IP |
| Admin sessions | A JWT (HS256 only; issuer, audience and expiry checked) in a cookie that is `HttpOnly`, `SameSite=Strict`, `Secure` in production and sent only to `/api/admin`; valid 12 hours. Its `sv` claim is checked against the database on every request, so logging out, deactivating someone or changing a password ends every token at once |
| API tokens | The same JWT from `POST /api/admin/token`, sent as `Authorization: Bearer`; shares the login rate limit; nothing about the user except the id is inside |
| Password reset | Random 256-bit tokens, only their SHA-256 stored; 60 minutes, single use, one email a minute; the same answer for unknown addresses, with the email sent afterwards; links built only from `SITE_URL` (no Host-header poisoning); token after `#` (never in server logs) and removed from the address bar; the owner is told when it was used; the user is logged out everywhere |
| Cross-site requests | Every `/api/admin` request must carry the `X-Hatsoff-Admin` header, which another website's form or image can't send (on top of `SameSite=Strict`) |
| Roles | `editor`: content, media and history; `admin`: also users. The last active admin can't be removed |
| Uploads | Allowed types only, content must match the type, no SVG or HTML, cleaned names, no overwriting, size limit; photos lose their camera/GPS data |
| Media files | Rename/delete/restore accept only paths inside the media folders (no `..`, no dot-folders); deleted files and kept originals sit in `.trash` / `.originals`, which `/media` never serves (`dotfiles: 'ignore'`) |
| Formatted text | `RichText.jsx` never inserts HTML: `**`, `*`, links and lists become React elements, and link targets pass `safeHref` (site paths, `https://`, `mailto:`, `tel:` only) |
| Preview | The change is applied in a transaction that is always rolled back. The page frame and the portal talk only through `postMessage` with the site's own origin, checked on both sides; the site may frame only itself (`frame-src` and `frame-ancestors` `'self'`) |
| Chat assistant | Answers only from the site's visible content, as plain text, with links only to the site's pages, `tel:` and `mailto:`; its token (30 days) has its own audience, so it opens nothing in the admin portal; visitors' details are not in the change history and are deleted for good on request; the team's spreadsheet export neutralises cells starting with `=`, `+`, `-` or `@` (no formulas run in Excel) |
| Admin pages | `noindex` (meta tag and `X-Robots-Tag`), `Cache-Control: no-store`, a bundle visitors never download |
| Accidents | `db:setup` / `db:seed` refuse to run in production without `--force` |
| Secrets | Only in `server/.env` (git-ignored, excluded from Docker builds): database passwords, `JWT_SECRET` and `SMTP_PASS` |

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
    ED["Editors"] -- "admin portal<br/>www…/admin" --> PW
    ED -- "DBeaver via SSH<br/>(optional)" --> PD
    PD -. "content copy before testing a release" .-> SD
```

- **Code** moves one way: laptop → `staging` branch → staging server → `main` branch → production. Each deploy builds the image, runs `db:migrate` as the owner, then restarts the website container (README § 6f).
- **Content** is edited on production only, in the admin portal (or DBeaver). Staging gets a copy of production's content and media when needed (README § 6g), so releases are tested against real content.
- **Admin-portal users** belong to one environment: each database has its own `admin_users`, and each server its own `JWT_SECRET`, so a staging login (or token) never works on production.
- **Chat enquiries** too: each database has its own `chat_leads`. Copying production's content to staging (README § 6g) copies content tables only, not visitors' details. Leave `CHAT_NOTIFY_EMAIL` empty on staging (or use a test address), so tests there don't email the team.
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
| Database login of the website | owner (local) | `hatsoff_web` (reads content, adds chat enquiries) | `hatsoff_web` (reads content, adds chat enquiries) |
| Database login of the admin portal | owner (local) | `hatsoff_admin` | `hatsoff_admin` |
| `JWT_SECRET` | not needed | its own | its own |
| Password-reset emails | printed in the API terminal | sent (its own SMTP settings), links to staging | sent, links to `www…` |
| Chat enquiry emails (`CHAT_NOTIFY_EMAIL`) | printed in the API terminal, if set | best left empty | sent to the team |
| Admin portal | http://localhost:5173/admin | `https://staging…/admin` | `https://www…/admin` |

---

## 13. Testing

`npm test` runs both kinds of tests: first the server tests (`npm run test:server`), then the browser tests (`npm run test:e2e`, § 13.1).

The server tests are 89 integration tests, run one file at a time against the database in `DATABASE_URL`, which must be migrated and seeded first (`npm run db:setup`). They run with `NODE_ENV=test` (`test/setup.js`), so no email is really sent: it goes to an in-memory outbox the tests read. They leave the content as they found it: test users are removed, and uploads go to a temporary folder. Test 8 also needs the media files (README § 4).

**`server/test/api.test.js`: the JSON API**
1. `/api/health` reports the database as ok.
2. `/api/site` returns the logo, menus (Testimonials has 2 children), contact email and `environment`.
3. `/api/home` returns a banner and 4 highlights.
4. `/api/pages/board-of-directors` returns 4 directors (the inactive one is hidden).
5. The Privacy Policy is a page, a same-tab link under **Policies** and on the Sitemap, and `chat_privacy_url` / `chat_privacy_label` point the chat to it.
6. Invalid slug → 400 with details.
7. Unknown page → 404.
8. Unknown API path → 404 JSON, and POST → 405.
9. `/media/images/logo.jpg` is served as an image.

**`server/test/history.test.js`: change history and undo**
10. An edit is recorded with old and new values, and `undo_change` restores it (the undo is recorded with a note).
11. A save without a real change, or with recording switched off, adds nothing.
12. Deleting a page records its sections and items; `undo_transaction` restores all of them with the same ids.
13. An old change can't be undone over a newer one, and nothing changes when refused.
14. A page and section added together: undoing only the page is refused; undoing the save removes both.
15. `recent_changes` gives a readable summary.

**`server/test/migrate.test.js`: migrations**
16. Pending migrations are applied once, in order, and recorded.
17. A failing migration is rolled back completely and not recorded.
18. Migration 0004 adds the Privacy Policy page (9 sections), its two links and the chat settings; run again, after the page and a setting were changed, it adds and overwrites nothing (all inside a transaction that is rolled back).

**`server/test/site.test.js`: the website server** (uses a small fake `index.html` in `test/fixtures/dist`)
19. Page HTML has the right title, description, canonical and `og:image`, and exactly one `<title>`.
20. The home page title is the site name.
21. Unknown pages return 404 with `noindex`.
22. Database text with `<script>` and quotes is escaped in the head.
23. `robots.txt` points to the sitemap; `sitemap.xml` lists exactly the active pages.
24. `/facilities.html` → 301 `/facilities`, `/index.html` → 301 `/`.
25. Security headers are present.
26. API responses carry rate-limit headers.
27. `run-sql.js` refuses to run the seed when `NODE_ENV=production` without `--force`.
28. Admin pages are served with `noindex` (meta tag and `X-Robots-Tag`) and `Cache-Control: no-store`.

**`server/test/staging.test.js`: `SITE_ENV=staging`**
29. `robots.txt` blocks everything.
30. Every response carries `X-Robots-Tag: noindex, nofollow`.
31. Pages carry a noindex meta tag.
32. `/api/site` reports `environment: staging` (the website shows the badge).

**`server/test/admin.test.js`: the admin API**
33. Changes need the `X-Hatsoff-Admin` header (403 without it).
34. A wrong password and an unknown email get the same answer.
35. Logging in sets an `HttpOnly`, `SameSite=Strict` cookie limited to `/api/admin`, holding a standard JWT (HS256, 12 hours, only `sub`, `sv`, `iat`, `exp`, `iss`, `aud`); no password hash is ever returned.
36. `POST /token` gives a Bearer JWT that works without the cookie or the header; roles still apply.
37. Tampered, `alg: none`, wrongly signed, expired and malformed tokens are refused (401 with `WWW-Authenticate: Bearer`).
38. Logging out with a Bearer token ends it and the user's other tokens.
39. A `Basic` login added by a proxy (staging) neither replaces the cookie nor skips the header check.
40. Forgot password: the same answer for unknown addresses; the email holds a one-time link; only a SHA-256 hash is stored, valid 60 minutes.
41. The link sets a new password once, logs out everywhere, and the owner gets a "password changed" email.
42. At most one email a minute; expired links, deactivated users and later password changes (by an admin) end a link.
43. Asking for reset links is rate-limited (5 per 15 minutes per IP).
44. After 10 attempts in 15 minutes, logging in is paused (429).
45. Without a valid session (none, or a forged cookie) everything else is refused (401).
46. `/me` returns the user; admin answers are never cached.
47. Logging out ends the session on the server: a copy of the cookie stops working.
48. `/tables` lists the 8 editable tables (not `admin_users` or `change_history`) with kinds of field, required fields and choices.
49. An edit is live on the public API at once, recorded with the user's email, and undone from the history.
50. Wrong input gets one message per field, without raw database names; unknown tables and rows give 404.
51. Site settings are addressed by their key.
52. A change without the header is refused even with a valid session.
53. Create a row, delete it, and undo the delete by its save (`txid`).
54. The dashboard summary counts rows and lists recent changes.
55. Uploads: a real image is stored, the same name again gets `-2`; a fake PNG, an SVG and an `.exe` are refused; a name can't climb out of the media folder.
56. Photos are made web-sized: a 3000×2400 photo stored sideways with camera data becomes an upright 1600×2000 JPEG without it.
57. Small photos, GIFs and PDFs are stored exactly as uploaded.
58. Editors can't manage users.
59. Admins add users; short passwords and duplicate emails are refused.
60. Admins can't deactivate themselves or drop their own admin role.
61. Deactivating someone, or changing their role, ends their open sessions.
62. Changing your password needs the current one and logs out your other devices.
63. An admin can set a new password for someone else.
64. The public API stays read-only.

**`server/test/content-tools.test.js`: reordering, preview, media**
65. Reordering a whole group is one save, visible on the website, and undone in one step.
66. Reordering refuses mixed groups, incomplete groups, repeated rows, tables without an order, and requests without the header.
67. Preview returns the page with an unsaved change, and stores and records nothing.
68. Preview of a new page and of a site setting; input that wouldn't save gets the same message; paths outside the public API are refused; it needs a login.
69. A used file shows where it is used and can't be deleted; renaming it (name cleaned, extension kept) moves its links in one save noted in the history; renaming back restores the exact old name.
70. Renaming onto an existing name, or with paths leaving the media folders, is refused.
71. Deleting an unused file moves it to the trash, which is never served; restoring works once.
72. Admins (not editors) make existing images web-sized: a report changes nothing, apply resizes and keeps the original (never served), and a second report finds nothing left.

**`server/test/chat.test.js`: the chat assistant and the chat enquiries**
73. The chat offers the suggestion buttons from the admin portal, in their order.
74. Details are checked (email, phone, the hidden field for spam robots); the same email again keeps one row, with the new phone number.
75. A new visitor is emailed to `CHAT_NOTIFY_EMAIL` when it is set; a returning one isn't.
76. Questions need a chat token: an admin token, a forged one, or one of a deleted visitor is refused; a chat token doesn't open the admin portal; questions over 500 characters are refused.
77. "I want to know about the accommodation": its text, points and a link to the page; the question is stored with how it was answered.
78. A visitor's own words find the right page ("hostel", "gym", "Where can I stay?", "flying training", "Who owns HATSOFF?" …); a suggestion button answers from its page.
79. The training courses as a list, contact details, the address with the route map, prices passed to the team (with the page named), no match passed to the team with the visitor's email, hello and thanks.
80. Questions about personal data ("What do you do with my phone number?", cookies, "Is my data safe?", "Please delete my data" …) are answered from the matching section of the Privacy Policy; "What is your phone number?", the address, the gym … never get that page, not even as a suggestion.
81. The assistant follows the content: an edit is answered, a hidden page never is, and with `chat_enabled` off there is no chat (404).
82. Leaving details is limited to 10 tries an hour per IP address.
83. The portal lists the enquiries with their questions and "for the team" counts; status and notes change (only with the header); the status filter; the spreadsheet export (formula-safe); the dashboard counts.
84. The portal shows 50 enquiries at a time, most recent first, and the next ones on request.
85. Only admins delete an enquiry; its questions go with it, nothing about it is in the change history, and the visitor's token stops working.
86. Chat suggestions are content: added in the portal, recorded in the history, offered at once, and undone.

**`server/test/openapi.test.js`: the API documentation**
87. The OpenAPI document is valid OpenAPI 3.1.
88. `/api/openapi.json` and the Swagger UI at `/api/docs` are served.
89. Every documented endpoint exists on the server (checked without changing anything).

### 13.1 Browser tests (`client/e2e`)

`npm run test:e2e` builds the site and runs 33 tests in a real browser (Chromium; desktop size, and two on a phone size). The first time, install the browser with `npm run test:setup`.

They never touch your content or media. `e2e/global-setup.js` asks `server/test/e2e-env.js` for a throwaway database named after yours plus `_e2e` (structure, migrations, the original content, three test users) and a temporary media folder with a few test images. It then starts the server for them on port 4400 (`E2E_PORT`), and removes it all afterwards. Creating that database needs the `CREATEDB` right (the Docker database user has it; otherwise `ALTER ROLE hatsoff CREATEDB`, or set `E2E_DATABASE_URL` to an empty database the tests may use). Without a mail server, password-reset emails go to the test server's log, where the test reads the link. Screenshots of any failure and an HTML report are written to `client/test-results/e2e/`.

| File | Checks |
|---|---|
| `login.setup.js` | Logs the test admin in once; the other tests start from that login (Playwright counts it as one of the 33) |
| `public.spec.js` | Pages load without errors; visitors never download the admin portal; the Testimonials and Policies dropdowns open over the main menu and their links take the click; the Privacy Policy opens from Policies, the footer and the Sitemap; formatted text (bold, italic, links, lists) shows, unsafe links don't |
| `auth.spec.js` | Login redirect and return, wrong password, cookie (HttpOnly, SameSite=Strict, a JWT), logout ends the session |
| `editing.spec.js` | A saved setting shows on the site and is undone from the history; image picker; unsaved-changes question; delete with items + Undo; field messages; a section edit and its **View** link |
| `ordering.spec.js` | Drag and drop with the mouse and with the keyboard changes the order on the site; Undo; the hint when the list mixes pages |
| `preview.spec.js` | The preview shows an unsaved change and follows typing; phone width; input that can't be saved is explained; nothing is saved |
| `formatting.spec.js` | Toolbar buttons and shortcuts (and pressing again to remove), link check, lists; the preview shows the result; one-paragraph blocks get no list buttons |
| `media.spec.js` | Uploads (real, fake, SVG, a 4000×3000 photo resized), delete refused while used, rename moves the link + Undo, delete and restore, making existing images web-sized |
| `users.spec.js` | Adding an editor, what editors can't do, deactivating ends access at once, reactivating; password-change checks |
| `password-reset.spec.js` | "Forgot your password?" by email: link, new password, old one refused, link works once |
| `chat.spec.js` | The chat asks for an email (a wrong one is explained), then a phone number, then answers a suggestion button (Accommodation: text, points, link) and a typed question (training courses, as links); the link opens the page; the privacy note links to the Privacy Policy, and a question about personal data is answered from it; Escape; the conversation survives a reload and a returning visitor gets "Welcome back"; questions with no answer and prices are passed to the team; the portal's Chat enquiries page: "For the team" count, questions, status, notes, filter, search, export; an admin deletes an enquiry, after which that visitor is asked for their details again, and **Start over** begins afresh; switching `chat_enabled` off hides the button |
| `phone.spec.js` | Phone menu, no sideways scrolling, the preview over the editor with "Back to editing"; the chat fills the screen and steps aside to show a page it links to |
| `swagger.spec.js` | Swagger UI gets a token and calls an admin endpoint with it |

**Quality checks done before release** (Lighthouse, production build):

| Page | Performance (desktop / mobile) | Accessibility | Best practices | SEO |
|---|---|---|---|---|
| Home | 98 / 89 | 100 | 100 | 100 |
| Facilities | — / 87 | 100 | 100 | 100 |
| Contact Us | — / 93 | 100 | 100 | 100 |

All 21 pages were also loaded in a real browser with no console errors and no broken images.

The admin portal is covered by the browser tests above. Sending through a real SMTP server (with a login) was checked separately, including that links use `SITE_URL` when a request forges its `Host` header.

---

## 14. How to make common changes

### Content (no code)

**In the admin portal** (`/admin`, README § 5a):

| To… | Go to |
|---|---|
| Change a phone number | **Contact details** → the row → **Value** → **Save changes** |
| Change the home headline | **Pages** → *home* → **Sections ›** → the *hero* block → **Heading** |
| Add a bullet to Flying Training | **Pages** → *flying-training* → **Sections ›** → the *list* block → **Items ›** → **Add new** |
| Hide something without deleting it | Its row → switch off **Visible on the site** |
| Add a page and put it in the menu | **Pages** → **Add new** (slug `careers`) → **Sections ›** → **Add new** (block type *text*); then **Menus & links** → **Add new** (menu `top`, link `/careers`) |
| Use a new photo | **Media library** → **Upload**, then **Choose…** in the image field |
| Undo a mistake | **Change history** → **Undo** (or **Undo all** for a whole save) |
| Forgot your password | **Forgot your password?** on the login page → email → link |
| Let someone else edit | **Users** → **Add user** (admins only) |
| Change what the chat assistant says | **Site settings** → the keys starting with `chat_` (`chat_greeting`, `chat_ask_email` …) |
| Change the chat's suggestion buttons | **Chat suggestions**: text, the question it asks, optionally the page to answer from; drag to reorder; switch one off with **Visible on the site** |
| Switch the chat assistant off | **Site settings** → `chat_enabled` → off |
| Follow up a chat enquiry | **Chat enquiries** → the visitor → call or email them → **Contacted** (and a note) |
| Delete someone's chat details (when they ask) | **Chat enquiries** → the visitor → **Delete this enquiry** (admins only; final) |
| Change the Privacy Policy | **Pages** → *privacy-policy* → **Sections ›** → the block to change; then the first block's *Last updated* date (its **Subheading**) |

**Or directly in the database.** Connect with any PostgreSQL client (TablePlus, pgAdmin, DBeaver), or:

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
| Add an API endpoint | Query in `services/content.js` → route in `routes/api.js` (wrap in `asyncHandler`, validate input) → test in `server/test/api.test.js` → describe it in `server/src/openapi.js` (shown at `/api/docs`) |
| Change a label or help text in the admin portal | `server/src/admin/tables.js` (`LABELS`, `HELP`, and `TABLES` for table names and descriptions) |
| Show a new column in the admin portal | Nothing: after its migration it appears in the form automatically. Give it a label and help text in `tables.js` |
| Make another table editable in the portal | Add it to `TABLES` in `server/src/admin/tables.js`; in its migration, grant `hatsoff_admin` access (update `apply_grants()`) |
| Change the password-reset emails | `server/src/admin/passwordReset.js` (`resetEmail`, `changedEmail`) |
| Change how uploaded photos are resized | `IMAGE_MAX_PX` in `server/.env`; quality settings in `server/src/admin/images.js` |
| Change how long a login lasts | `SESSION_HOURS` in `server/src/admin/session.js` |
| Teach the chat a word ("dorm" → accommodation) | `SYNONYM_GROUPS` in `server/src/chat/text.js`: the website's words first, then the visitor's words for the same thing. Add a question to `server/test/chat.test.js` |
| Change how the chat chooses an answer | `server/src/chat/answer.js`: the kinds of question (prices, contact, address …), `MIN_SCORE`, `MAX_POINTS`, the field weights. Try questions with `server/test/chat.test.js` |
| Change how the chat looks | `client/src/components/chat/` (`ChatWindow.jsx`, `ChatLauncher.jsx`, the drawing in `Helicopter.jsx`; animations at the end of `client/src/index.css`) |
| Change who gets the new-enquiry email | `CHAT_NOTIFY_EMAIL` in `server/.env` (needs the SMTP settings) |
| Let rows of another table be reordered by dragging | Give it a `sort_order` column (migration) and, if its rows form groups, `orderGroup` in `TABLES` (`server/src/admin/tables.js`) |
| Offer the formatting toolbar on another text field | Add it to `FORMATS` in `server/src/admin/tables.js` and show it with `RichText`/`RichInline` in its component |
| Add a browser test | A new `client/e2e/<area>.spec.js`; helpers in `client/e2e/helpers.js`. Run one file: `npx --prefix client playwright test <area>` |
| Change how the admin portal looks | `client/src/admin/` (`ui.jsx` for buttons and dialogs, `AdminLayout.jsx` for the frame) |
| Add a column or table | New file in `db/migrations/` (rules in its README), `npm run db:migrate`, select it in `services/content.js`, use it in the component. Deploy to staging, then production. **Don't** edit `schema.sql` for a live database. |
| Add a content table | As above, and in the same migration add its `updated_at` and history triggers and update `apply_grants()`, starting from its newest version (example and details in `db/migrations/README.md`) |

---

## 15. Content decisions and known limitations

- **Copy is kept word for word**, including the original's typos ("benn produced", "Utlity", "Cockipt", "Liquid Cystal", "Bord Of Directors"), so the owner decides what to fix.
- **Hidden original content is seeded as `is_active = false`:** a former director, the 2018 annual return, the EASA certificate links (so the **EASA page shows only its header**, as on the original), the news ticker, the job advert, and the original contact and certificate images.
- **Pictures of text became real data:** contact details, the certificates table and the menu labels.
- **New wording on the home page** (headline, key figures, card descriptions, CTA text) was put together from facts stated on the original site. Review it in `page_sections` for the `home` page.
- **The Privacy Policy is new** (the original site had none). It describes what this website really does: what the chat collects, the server's request log, what's stored in the browser, the Google map on the Route Map page, who can see enquiries. It is a starting point, not legal advice: **have it checked before going live**, and keep it true when something changes (analytics, a contact form, a set time for keeping enquiries …), with a new *Last updated* date.
- **Fixed:** Board of Directors column headers (they were swapped), broken sitemap links (`.aspx`, `.htm`, an unrelated external site).
- **Removed:** "Best viewed at 1024 × 768", the SiteLock badge, and the old site's empty `bid/index.php` link.
- **Limitations:**
  - The preview shows one unsaved change (the row being edited) at a time; changes saved earlier are of course included.
  - Formatting is limited to what the site's design uses: bold, italic, links, lists and paragraphs (no colours, sizes or tables inside text).
  - Logging out logs you out on every device, because logins are signed tokens (JWT) rather than stored sessions.
  - "Forgot your password?" needs a mail server on staging and production (`SMTP_HOST`); without one, an admin sets new passwords.
  - Deleted media files stay in `media/.trash` for 30 days, and kept originals in `media/.originals` until you delete that folder: both take disk space and are part of backups.
  - A rename changes links inside the site's content, not links elsewhere (other websites, old emails) to the old address.
  - The change history doesn't cover structure changes, the seed, `TRUNCATE` or media files; keep daily backups for those.
  - Old inner-page header photos are only 730 px wide, so they appear behind a dark overlay to hide the low resolution. Larger photos can be swapped in through `pages.banner_image_url`.
  - The video is low resolution (320×240) because the source was.
  - GIFs and animated images are never resized. Files put into the media folder by hand or by `fetch-media.sh` are resized only when someone runs "Make existing images web-sized" (or `npm run media:optimize -- --apply`).
  - The page *content* is drawn in the browser. Titles, descriptions and preview images are in the server's HTML, and Google runs JavaScript so it indexes the content, but crawlers that don't run JavaScript only see the head tags.
  - The browser tests need a database user that may create databases (or `E2E_DATABASE_URL`) and a one-time browser download (`npm run test:setup`).
  - The chat assistant matches words, it doesn't understand sentences like a person (no AI service is used): it answers from the visible pages, so a question about something the website doesn't say (prices, dates, parking) is passed to the team. Teach it new words in `server/src/chat/text.js`. Answers are in English.
  - Chat enquiries are personal data. They are kept until someone deletes them (there is no automatic clean-up), and they are in the database backups. Delete enquiries you no longer need, and an enquiry whenever the person asks.
  - An answer can be up to 30 seconds behind an edit in the portal (the assistant reads the content again every 30 seconds).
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
| **Portal (React)** | Rendering a component somewhere else in the DOM (used for the mobile menu and dialogs) |
| **Admin portal** | The editing area of the website at `/admin` |
| **Editor / admin (roles)** | Admin-portal users: editors change content; admins can also manage users |
| **Chat assistant** | The helicopter button on every page; answers questions from the website's content (§ 6.10, § 7.8) |
| **Chat enquiry (lead)** | A visitor who left their email and phone number in the chat (`chat_leads`), with their questions (`chat_messages`) |
| **Chat token** | A JWT the chat keeps in the visitor's browser for 30 days, so they aren't asked for their details again; useless in the admin portal |
| **For the team** | A chat question the website couldn't answer, or about prices or bookings (`outcome` `none` or `handoff`) |
| **Session cookie** | `hatsoff_admin`: holds your JWT, sent only to `/api/admin`, unreadable by page scripts |
| **JWT (JSON Web Token)** | A small signed text (`header.payload.signature`) saying who you are and until when; the server can check it without storing it |
| **Bearer token** | A JWT sent in the `Authorization: Bearer …` header, as API tools do |
| **SMTP** | The standard way programs send email through a mail server |
| **Preview mode** | The site inside the admin portal's preview frame (`?preview`): its content comes from the portal, with the unsaved change applied |
| **Order group** | Rows that share one order, e.g. the sections of one page (`orderGroup`) |
| **Trash / originals** | `media/.trash` (deleted files, 30 days) and `media/.originals` (images before they were made web-sized); never served |
| **Playwright** | The tool that runs the browser tests (`client/e2e`) |
| **Throwaway test database** | `<your database>_e2e`, created and removed by each browser-test run |
| **`X-Hatsoff-Admin` header** | Sent by the admin portal with every request. Other websites can't send it, which blocks cross-site attacks |
| **OpenAPI / Swagger** | A standard description of an API (`/api/openapi.json`) and the page that displays it (`/api/docs`) |
| **Migration** | A numbered SQL file in `db/migrations` that changes the structure of a live database |
| **txid** | Transaction id: the same for every change saved together; used by `undo_transaction` |
| **Staging** | A private copy of the site where changes are checked before they go live |
| **is_active** | Show/hide switch on every content row |
