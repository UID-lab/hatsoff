# HATSOFF Admin Portal — Complete End-to-End User Guide

This is the complete, end-to-end handbook for the **HATSOFF Admin Portal** (`/admin`). It is written so that **anyone on the team** — even someone opening the portal for the very first time — can understand every screen, every button, every field, and every workflow without touching code.

> **Core principles of the portal:**
> 1. **Everything on the public website comes from here.** Change a row here and the website updates immediately (no developer or redeploy needed).
> 2. **Preview safely before saving.** Every editor includes a **Preview** button that renders your unsaved draft on the real website in Desktop, Tablet, and Phone views.
> 3. **Almost every action is reversible.** Every content edit, reorder, and delete is recorded in **Change history** with one-click **Undo**.
> 4. **Hide instead of delete.** Every content item has a **Visible on the site** switch so you can hide content temporarily without deleting it.

---

## Table of Contents

1. [Getting Started & Logging In](#1-getting-started--logging-in)
2. [Portal Layout & Complete Navigation Map](#2-portal-layout--complete-navigation-map)
3. [Common Controls Used Across Every Module](#3-common-controls-used-across-every-module)
4. [End-to-End Module Guide (All 15 Modules)](#4-end-to-end-module-guide-all-15-modules)
   - [Module 1: Dashboard](#module-1-dashboard-admin)
   - [Module 2: Pages](#module-2-pages-content---pages)
   - [Module 3: Page Sections (All 16 Block Types)](#module-3-page-sections-content---page-sections)
   - [Module 4: Section Items](#module-4-section-items-content---section-items)
   - [Module 5: Home Training Cards](#module-5-home-training-cards-content---home-training-cards)
   - [Module 6: Menus & Links (Dropdowns, Tabs, Footer, Sitemap)](#module-6-menus--links-navigation---menus--links)
   - [Module 7: Site Settings (All 34 Keys)](#module-7-site-settings-site---site-settings)
   - [Module 8: Contact Details](#module-8-contact-details-site---contact-details)
   - [Module 9: News Items](#module-9-news-items-site---news-items)
   - [Module 10: Chat Enquiries & Chat Suggestions](#module-10-chat-enquiries-chat---chat-enquiries--chat-suggestions)
   - [Module 11: Live Preview Pane](#module-11-live-preview-pane-safe-editing-before-saving)
   - [Module 12: Media Library](#module-12-media-library-tools---media-library)
   - [Module 13: Change History & Undo](#module-13-change-history--undo-tools---change-history)
   - [Module 14: Users (Admins Only) & Your Account](#module-14-users-tools---users-admins-only--your-account)
   - [Module 15: API Docs (Swagger)](#module-15-api-docs-swagger-tools---api-docs-swagger)
5. [10 Complete End-to-End Walkthroughs](#5-10-complete-end-to-end-walkthroughs)
6. [Safety Rules & Troubleshooting](#6-safety-rules--troubleshooting)

---

## 1. Getting Started & Logging In

### Where to Open the Portal
- **Local Docker:** `http://localhost/admin`
- **Staging / Production:** `https://<your-domain>/admin`

*(Visitors on the public website never download the Admin Portal code — it is only loaded when you visit `/admin`.)*

### Roles & Permissions

There are two account roles in the Admin Portal:

| Feature / Permission | Editor | Admin |
|---|:---:|:---:|
| View Dashboard & content counts | Yes | Yes |
| Add, edit, hide, reorder, and delete content across all 9 content tables | Yes | Yes |
| Use Live Preview (Desktop / Tablet / Phone) | Yes | Yes |
| Upload, browse, search, rename, and delete unused files in Media Library | Yes | Yes |
| View Change History and Undo changes (single row or full save) | Yes | Yes |
| View Chat Enquiries, update status/notes, export Excel CSV, edit Chat Suggestions | Yes | Yes |
| Change own password (**Your account**) | Yes | Yes |
| Bulk-optimize existing images (**Make existing images web-sized**) | No | **Yes** |
| Permanently delete a Chat Enquiry (GDPR / privacy deletion request) | No | **Yes** |
| Add, edit, reset passwords for, or deactivate portal **Users** | No | **Yes** |

### End-to-End Authentication & Password Reset Flow

```mermaid
flowchart TD
    Visit["Open /admin<br/>(or any deep link like /admin/media)"] --> LoggedIn{"Active 12-hour<br/>session cookie?"}
    LoggedIn -->|"Yes"| Portal["Opens requested Admin screen"]
    LoggedIn -->|"No"| LoginPage["Redirected to /admin/login"]

    LoginPage --> Submit["Enter Email + Password<br/>Click 'Log in'"]
    Submit -->|"Valid (max 10 tries / 15 min)"| RedirectBack["Cookie set (HttpOnly, SameSite=Strict)<br/>Returns to the page you tried to open"]
    Submit -->|"Wrong email or password"| GenericErr["Generic error message<br/>(never reveals if email exists)"]

    LoginPage -->|"Click 'Forgot your password?'"| ForgotPage["Enter Email -> Click 'Send the link'"]
    ForgotPage --> HasSMTP{"SMTP configured<br/>on server?"}
    HasSMTP -->|"Yes"| SendMail["Sends one-time reset link<br/>(expires in 60 minutes;<br/>max 1 email/min, 5/15 min per IP)"]
    SendMail --> ResetPage["Open link -> Enter new password<br/>(12+ characters) -> Save"]
    ResetPage --> Revoke["All existing sessions signed out<br/>Owner emailed confirmation"]
    Revoke --> LoginPage
    HasSMTP -->|"No"| AskAdmin["Ask an Admin to set a password<br/>under Tools -> Users -> Password"]
```

### Creating the Very First Admin Account (One-Time CLI Setup)
If no users exist yet on a fresh server, run this in your terminal (it prompts securely for a 12+ character password):
```bash
# Inside Docker:
docker compose exec app npm run admin:create -- --email you@example.com --name "Your Name"

# Optional: create an Editor instead of an Admin:
docker compose exec app npm run admin:create -- --email editor@example.com --name "Editor Name" --role editor

# List all existing accounts:
docker compose exec app npm run admin:list
```

---

## 2. Portal Layout & Complete Navigation Map

Every screen inside `/admin` shares the same frame:

1. **Left Sidebar (dark navy):** Grouped navigation across all modules. On phones/tablets, tap the top-left menu icon to slide it open (press `Esc` or tap outside to close).
2. **Sticky Top Bar:**
   - **Environment Badge (left):**
     - **Red (`Live site`):** You are editing the public website. A red banner directly below the top bar reminds you: *"You are editing the live website. Changes appear to visitors as soon as you save."*
     - **Amber (`Staging`):** Testing environment, blocked from search engines.
     - **Blue (`Development`):** Local developer environment.
   - **View site (right):** Opens the public website (`/`) in a new browser tab.
   - **Avatar / Your Name (right):** Opens **Your account** (`/admin/account`) to view your role and change your password.
   - **Log out (right):** Ends your session on the server immediately (even a copied cookie stops working).

```mermaid
flowchart LR
    Top["Top Bar<br/>Env Badge · View site · Your account · Log out"]
    Sidebar["Admin Sidebar (/admin)"]

    Sidebar --> M1["Dashboard"]
    Sidebar --> GContent["Group: Content"]
    Sidebar --> GNav["Group: Navigation"]
    Sidebar --> GSite["Group: Site"]
    Sidebar --> GChat["Group: Chat"]
    Sidebar --> GTools["Group: Tools"]

    GContent --> M2["Pages"]
    GContent --> M3["Page sections"]
    GContent --> M4["Section items"]
    GContent --> M5["Home training cards"]

    GNav --> M6["Menus & links"]

    GSite --> M7["Site settings"]
    GSite --> M8["Contact details"]
    GSite --> M9["News items"]

    GChat --> M10a["Chat enquiries"]
    GChat --> M10b["Chat suggestions"]

    GTools --> M12["Media library"]
    GTools --> M13["Change history"]
    GTools --> M14["Users (Admin only)"]
    GTools --> M15["API docs (Swagger)"]
```

---

## 3. Common Controls Used Across Every Module

All 9 content tables (`Pages`, `Page sections`, `Section items`, `Home training cards`, `Menus & links`, `Site settings`, `Contact details`, `News items`, `Chat suggestions`) work in the exact same consistent way. Learn these controls once and you know every content screen:

### A. List Screen Controls
- **`+ Add new` (top right):** Opens a blank Row Editor panel on the right. If you already have filters active (e.g., filtered to the `Flying Training` page), the new row automatically pre-fills that parent page/section and sets `Order` to `(highest existing order) + 10` and `Visible on the site = ON`.
- **Search bar:** Instantly filters rows across every column in the current table.
- **Filter dropdowns:** Available on tables with groups (e.g., filter `Page sections` by `Page` and `Block type`; filter `Menus & links` by `Menu` and `Dropdown under`). Click **Clear filters** to reset.
- **Hidden rows:** Any row with **Visible on the site** switched OFF appears with struck-through text and an amber **`Hidden`** badge.
- **Row action buttons (right side of each row):**
  - **Child shortcut** (when applicable): `Sections >` on Pages, `Items >` on Page sections, `Dropdown links >` on top-level Menu links. Clicking jumps straight to that parent's children with the filter pre-applied!
  - **`View` (external arrow):** Opens that live page on the website in a new tab (available on `Pages` and `Page sections`).
  - **`Edit`:** Opens the side Row Editor panel (clicking anywhere on the row title also opens it).
  - **Relative timestamp:** Shows when the row was last changed (e.g., `2h ago`).

### B. Drag-and-Drop Reordering (Mouse, Touch & Keyboard)
Available on every table with an `Order` (`sort_order`) column (`Page sections`, `Section items`, `Home training cards`, `Menus & links`, `Contact details`, `News items`, `Chat suggestions`):
- **When handles appear:** Drag handles (6-dot grip icon on the left of each row) appear automatically when:
  1. The **Search box is empty**, AND
  2. You are viewing **one complete group** (e.g., all sections of one page, all items of one section, or all links in one menu/dropdown). If you are viewing mixed pages, the screen shows a helpful hint telling you which filter to select.
- **Mouse / Touch:** Grab the left grip handle and drag up or down.
- **Keyboard:** Focus the grip handle -> press **`Space`** to pick up -> use **Up / Down Arrow keys** -> press **`Space`** to drop (or **`Esc`** to cancel).
- **Saving & Undo:** Dropping a row saves the new order live immediately in a single transaction and pops up a 10-second banner with an **Undo** button.

### C. The Side Row Editor Panel
When you click **Edit** or **+ Add new**, a slide-over editor opens on the right:
- **Header metadata (existing rows):** Shows the row ID/key, when it was last changed, and a **`History of this row`** link that opens Change history filtered to just that row.
- **Smart partial saves:** Editing an existing row only sends the fields you actually changed, so two teammates editing different fields on the same row will not overwrite each other.
- **Unsaved changes guard:** If you press `Esc`, click `×`, click **Cancel**, or click outside with unsaved edits, a **"Discard your changes?"** prompt protects you from losing work.
- **Bottom toolbar buttons:**
  - **`Delete` (red, bottom-left, existing rows only):** Opens a confirmation modal explaining any cascading deletions (e.g., deleting a Page also deletes its Sections and Items) and reminding you that you can switch off **Visible on the site** instead, or **Undo** afterwards.
  - **`Preview`:** Opens the **Live Preview Pane** beside the editor without saving (see [Module 11](#module-11-live-preview-pane-safe-editing-before-saving)).
  - **`Cancel`:** Closes the editor.
  - **`Save changes` / `Create` (lime accent):** Validates all fields (showing red inline errors directly under any invalid field) and saves to the database immediately.

### D. Rich-Text Formatting Toolbar & Shortcuts
Available on **`Page sections -> Text`** and **`Home training cards -> Text`**:

| Button | Shortcut (Mac / Windows) | Markdown Written | Where Available |
|---|---|---|---|
| **Bold** | `Cmd+B` / `Ctrl+B` | `**bold text**` | All formatted text fields |
| **Italic** | `Cmd+I` / `Ctrl+I` | `*italic text*` | All formatted text fields |
| **Link** | `Cmd+K` / `Ctrl+K` | `[link text](/path)` | All formatted text fields |
| **Bulleted list** | Toolbar button | `- item` | Full-format blocks (`text`, `list`, `link`, `split`, etc.) |
| **Numbered list** | Toolbar button | `1. item` | Full-format blocks (`text`, `list`, `link`, `split`, etc.) |

- **Inline-only blocks:** `hero`, `cta`, `image`, `video` sections and `Home training cards` render text as a single paragraph, so they show **Bold**, **Italic**, and **Link** (no list buttons).
- **Inserting a link:** Select words -> click the Link icon (or `Cmd/Ctrl+K`) -> type or pick a site page from the autocomplete list (e.g., `/contact-us`, `https://...`, `mailto:...`, `tel:...`) -> press `Enter` (or click **Insert link**). Unsafe links (like `javascript:`) are blocked.
- **New paragraphs:** Press `Enter` twice (leave one blank line between paragraphs).

### E. Image Picker & File Picker Fields
- **Image fields (`Choose…` button):** Opens the Media Library picker filtered to images (you can upload a brand-new photo right inside the modal without leaving your edit!). Shows a live thumbnail preview below the input.
- **Link fields (`File…` button):** Includes autocomplete suggestions for every page URL on the site (`/facilities`, `/contact-us`, etc.) AND a **`File…`** button to pick or upload any PDF, video, or image from the Media Library.

---

## 4. End-to-End Module Guide (All 15 Modules)

### How Content Modules Fit Together (The 3-Level Hierarchy)

```mermaid
flowchart TD
    P["Module 2: PAGES<br/>Defines URL (/flying-training),<br/>title, SEO meta, banner photo, tab strip"]
    S["Module 3: PAGE SECTIONS<br/>Ordered vertical blocks on that page<br/>(text, list, table, gallery, video, hero, etc.)"]
    I["Module 4: SECTION ITEMS<br/>Individual bullets, table rows, photos,<br/>stat figures, cards, or hero buttons"]

    P -->|"Click 'Sections >' on any page"| S
    S -->|"Click 'Items >' on list / table / gallery / stats / cards / hero"| I
```

---

### Module 1: Dashboard (`/admin`)

**Purpose:** Your daily control center showing site health, pending visitor enquiries, total content counts, and recent team activity.

**What you see on this screen:**
1. **4 Quick-Link Cards (top row):**
   - **Edit a page** -> jumps to `Pages`
   - **Change the menus** -> jumps to `Menus & links`
   - **Site settings** -> jumps to `Site settings`
   - **Upload images & PDFs** -> jumps to `Media library`
2. **Chat Enquiries Status Card:**
   - Turns **lime green** when there are **New** unread chat enquiries (e.g., *"3 new chat enquiries"*).
   - Shows total visitors who have submitted their email & phone. Click it to go straight to `/admin/chat`.
3. **Content Panel (left):** Lists all 9 editable tables with their live row counts. Click any row to jump directly into that table.
4. **Recent Changes Panel (right):** Displays the latest edits across the website with action badge (`Added` / `Changed` / `Deleted`), table name, row summary, who made the edit, and when. Click **See all** to open full Change history.

---

### Module 2: Pages (`Content -> Pages`)

**Purpose:** Controls every web address (URL) on the HATSOFF website — currently 21 pages including `home`, `facilities`, `flying-training`, `board-of-directors`, `photo-gallery`, `video-gallery`, `contact-us`, `sitemap`, and `privacy-policy`.

#### Fields Reference
| Field | Required? | What It Controls | Example |
|---|:---:|---|---|
| **Slug (web address)** | Yes | URL path. Lowercase letters, numbers, hyphens only. `home` = `/`. **Do not rename existing slugs** unless intentional (breaks bookmarks/links). | `flying-training` -> `/flying-training` |
| **Title** | Yes | Browser tab title (`<title>`) and main heading on the page banner. | `Flying Training` |
| **Line under the title** (`subtitle`) | No | Optional short description under the banner title. Also used as fallback SEO description. | `Level D full-mission simulator courses` |
| **Search-engine description** (`meta_description`) | No | Text shown under your link in Google, WhatsApp, Slack, and LinkedIn previews. | `Explore HATSOFF's DGCA and EASA certified helicopter flying training...` |
| **Header photo** (`banner_image_url`) | No | Banner background photo at the top of the page. Click **`Choose…`** to pick/upload. | `/media/images/Innerpage4.jpg` |
| **Header photo description** (`banner_image_alt`) | No | Alt text for screen readers and Google image search. | `Bell 412 simulator cockpit during flight training` |
| **Tab strip under the title** (`subnav_menu`) | No | Optional menu name shown as clickable tabs under the banner. | `subnav_training` or `subnav_about` |
| **Visible on the site** (`is_active`) | Yes | Switch OFF to hide the page (visitors get a 404, and it disappears from `sitemap.xml`). | ON (`true`) |

#### How to Use It
- **Edit a page's content:** Click **`Sections >`** on the page row -> takes you directly to that page's sections.
- **Create a brand-new page:** Click **`+ Add new`**, fill Slug + Title + Header photo -> **Create** -> click **`Sections >`** to add content blocks -> add a link in **Menus & links** so visitors can find it.
- **Deleting a page:** Also deletes all its sections and items (shown in the confirmation warning), and can be reversed as one grouped save in **Change history**.

---

### Module 3: Page Sections (`Content -> Page sections`)

**Purpose:** Builds the actual layout of every page. A page is simply a stack of sections rendered top-to-bottom by **Order** (`sort_order`).

```mermaid
flowchart LR
    SelectPage["Filter by 'Page'<br/>(or click 'Sections >' from Pages)"] --> ChooseType["Click '+ Add new' or 'Edit'<br/>Pick a Block type"]
    ChooseType --> SmartForm["Editor automatically hides<br/>unused fields for that block type"]
    SmartForm --> EditFields["Fill Heading / Text / Image / Link<br/>(use Formatting Toolbar + Choose…)"]
    EditFields --> Preview["Click 'Preview'<br/>Check Desktop / Tablet / Phone"]
    Preview --> Save["Click 'Save changes'"]
    Save --> AddItems{"Block uses<br/>Section items?"}
    AddItems -->|"Yes (list, table, gallery,<br/>stats, cards, hero)"| Items["Click 'Items >' on the section<br/>to manage bullets / rows / photos"]
    AddItems -->|"No"| Done["Live on website!"]
```

#### Common Section Controls
- **Page (`page_id`):** Which page this block belongs to.
- **Block type (`section_type`):** Decides how the website draws the block (see all 16 types below).
- **Column (`column_position`):**
  - `main`: Main content area (default).
  - `aside`: Right-hand side column (used for side photos next to text on inner pages).
- **Order (`sort_order`):** Lower numbers appear first (e.g., `10`, `20`, `30`). Drag rows by the grip handle when filtered to a single page!
- **Visible on the site (`is_active`):** Toggle OFF to hide just this block.
- **Smart Field Hiding:** Only fields relevant to your chosen **Block type** are shown. If you ever need an extra field, click **`Show N more fields`** at the bottom of the form.

#### Complete Reference: All 16 Block Types

**A. Inner-Page & General Blocks (10 types):**

| Block Type | Visual Output | Fields Used | Items Table Used? | Real HATSOFF Example |
|---|---|---|---|---|
| `text` | Heading, subheading & formatted paragraphs | Heading, Subheading, Text (full toolbar) | No | About / Promoters / Facilities paragraphs |
| `list` | Heading, optional intro text & bulleted list | Heading, Subheading, Text (full toolbar) | **Yes** (`Text` = each bullet) | Flying Training course modules |
| `table` | Responsive data table | Heading, Subheading, Column headings (comma-separated, e.g. `Name, Designation`) | **Yes** (`Text` = col 1, `col2` = col 2, `col3` = col 3) | Board of Directors, Device Certificates |
| `image` | Single framed image + optional caption & click link | Heading, Subheading, Image, Alt text, Text (inline), Link | No | Side photos in `aside` column |
| `link` | Prominent download / external resource card | Heading, Subheading, Text (full), Link, Link text | No | DGCA / EASA PDF certificate downloads |
| `map` | Embedded interactive Google Map | Heading, Subheading, Link (Google Maps `embed` URL), Link text | No | Route Map page |
| `gallery` | Interactive photo grid & lightbox slideshow | Heading, Subheading | **Yes** (`Image`, `Alt text`, `Text` = caption) | Photo Gallery page |
| `video` | HTML5 video player with poster thumbnail | Heading, Subheading, Link (`.mp4`), Link text (accessible title), Image (poster `.jpg`), Text (caption, inline) | No | Video Gallery documentary |
| `contact` | Renders the entire **Contact details** directory | Heading, Subheading | Reads **Contact details** table | Contact Us page |
| `sitemap` | Renders the structured **Sitemap** links | Heading, Subheading | Reads **Menus & links** (`sitemap`) | Sitemap page |

**B. Full-Width Home Page Blocks (6 types):**

| Block Type | Visual Output | Fields Used | Items Table Used? |
|---|---|---|---|
| `hero` | Full-width hero banner with background photo, eyebrow line, headline, summary, primary CTA button & optional secondary buttons | Subheading (eyebrow), Heading, Text (inline), Image, Alt text, Link & Link text (primary button) | Optional (`Text` = extra button label, `Link` = URL) |
| `stats` | Horizontal strip of key figures & captions | Heading | **Yes** (`Text` = figure e.g. `Level D`, `col2` = caption) |
| `highlights` | Displays the 4 coloured training boxes | Heading, Subheading | Reads **Home training cards** table |
| `split` | Two-column text alongside a feature photo + optional button | Heading, Subheading, Text (full), Image, Alt text, Link, Link text | No |
| `cards` | Multi-column grid of photo cards with links | Heading, Subheading | **Yes** (`Text` = title, `col2` = description, `Link`, `Image`, `Alt text`) |
| `cta` | Full-width coloured call-to-action band | Heading, Text (inline), Image (optional background), Alt text, Link, Link text | No |

---

### Module 4: Section Items (`Content -> Section items`)

**Purpose:** Holds the individual repeating entries inside any `list`, `table`, `gallery`, `stats`, `cards`, or `hero` section.

**Best workflow:** Always open this via **`Pages -> Sections > -> Items >`** so it opens pre-filtered to one exact section (which also unlocks drag-and-drop ordering and auto-fills `Section` when you click **`+ Add new`**).

#### How Columns Map to Each Block Type

| Parent Block Type | `Text` | `Second column / caption` (`col2`) | `Third column` (`col3`) | `Link` (`url`) | `Image` & `Alt text` |
|---|---|---|---|---|---|
| **`list`** | Bullet point text | *(unused)* | *(unused)* | Optional link | *(unused)* |
| **`table`** | Column 1 cell | Column 2 cell | Column 3 cell | Optional link (e.g., PDF cert) | *(unused)* |
| **`gallery`** | Photo caption | *(unused)* | *(unused)* | *(unused)* | Photo + alt description |
| **`stats`** | Big figure (e.g., `2009`) | Short caption (e.g., `Established`) | *(unused)* | *(unused)* | *(unused)* |
| **`cards`** | Card title | Card description | Where card links | Card photo + alt text |
| **`hero`** | Extra button label | *(unused)* | *(unused)* | Button destination URL | *(unused)* |

- **Tip:** When editing a `table` section (like **Board of Directors** or **Device Certificate**), you can temporarily hide one row (e.g., a former director) by toggling **Visible on the site** OFF.

---

### Module 5: Home Training Cards (`Content -> Home training cards`)

**Purpose:** Manages the 4 highlighted training course boxes shown on the Home page (rendered by the `highlights` section).

#### Fields Reference
| Field | What It Controls |
|---|---|
| **Title** | Card heading (e.g., `Ground Training`, `Flying Training`). |
| **Text** (`summary`) | Card description. Supports **Bold**, **Italic**, **Links**, and line breaks (`Enter` starts a new line). |
| **Accent colour** (`accent_color`) | Coloured bar/accent on the card. Pick visually with the colour swatch or type a 6-digit hex code (e.g., `#b3cb15`). |
| **Link** (`link_url`) & **Link text** (`link_label`) | Where the card links (e.g., `/flying-training`) and button label (default `Know More`). |
| **Image** & **Image description** | Card photo (`Choose…`) and alt text. |
| **Order** & **Visible on the site** | Drag rows directly on this screen to reorder the cards left-to-right, or toggle visibility. |

---

### Module 6: Menus & Links (`Navigation -> Menus & links`)

**Purpose:** Controls every navigation menu, dropdown, footer link list, page tab strip, and the Sitemap page.

```mermaid
flowchart TD
    Nav["Menus & links (nav_links)"]
    Nav --> Top["menu = 'top'<br/>Dark bar at very top of header<br/>(Home, What's New, Testimonials dropdown, Policies dropdown...)"]
    Nav --> Main["menu = 'main'<br/>Main white header bar beside logo<br/>(About Us dropdown, Facilities, Training Courses dropdown...)"]
    Nav --> Sidebar["menu = 'sidebar'<br/>Footer 'Resources' column<br/>(Download Brochure dropdown, Video Gallery, Photo Gallery...)"]
    Nav --> Subnav["menu = 'subnav_training' / 'subnav_about'<br/>Tab strips under page banners"]
    Nav --> Footer["menu = 'footer'<br/>Bottom bar (Sitemap)"]
    Nav --> Sitemap["menu = 'sitemap'<br/>All links listed on /sitemap"]
```

#### Fields Reference
| Field | What It Controls |
|---|---|
| **Menu** (`menu`) | Which menu bar/area this link appears in (`top`, `main`, `sidebar`, `footer`, `sitemap`, `subnav_training`, `subnav_about`). |
| **Dropdown under** (`parent_id`) | Leave empty (`— none —`) for a top-level item. Choose a parent link to nest this item inside that parent's dropdown menu. |
| **Label** | Visible text of the link (e.g., `CSR Policy`). |
| **Link** (`url`) | Internal page (`/facilities`), uploaded file via **`File…`** (`/media/pdf/brochure_hatsoff.pdf`), external URL (`https://...`), OR **leave empty** for a parent that only opens a dropdown. |
| **Open in a new tab** | Turn ON for PDF downloads and external websites; leave OFF for internal pages. |
| **Order** & **Visible on the site** | Filter by one `Menu` + `Dropdown under` (`— none (top level) —` or a specific parent) to drag links into order. |

#### How to Add a Link Inside a Dropdown (e.g., under `Policies` or `Testimonials`)
1. Go to **Navigation -> Menus & links**.
2. Find the parent row (e.g., `Policies` in menu `top`) and click **`Dropdown links >`**.
3. Click **`+ Add new`** (`Menu` and `Dropdown under` are already pre-filled!).
4. Enter **Label**, click **`File…`** to pick/upload the PDF (or pick a page like `/privacy-policy`), toggle **Open in a new tab** if it's a PDF, and click **Create**.

---

### Module 7: Site Settings (`Site -> Site settings`)

**Purpose:** Stores 34 global key/value settings that control branding, header/footer text, optional homepage/sidebar widgets, and every piece of text in the Chat Assistant.

> **Important:** **Never rename or delete existing keys** — the website code looks them up by exact key name. Only edit the **Value** field.

#### Smart Input Types (Automatic)
The editor automatically picks the best control based on the key name:
- Keys ending in `_enabled` -> **On/Off toggle switch** (`true` / `false`)
- Keys ending in `logo_url` or `image_url` -> **Image picker (`Choose…`)** with thumbnail preview
- Other keys ending in `_url` -> **Link input (`File…`)** with page autocomplete
- All other keys -> **Multi-line text box**

#### All Site Settings Grouped by Area

| Group | Setting Keys | What They Control |
|---|---|---|
| **Branding & SEO** | `site_name`, `default_meta_description`, `logo_url`, `logo_alt` | Site name in browser tabs, default Google description, header/footer logo image & alt text. |
| **Header & Breadcrumbs** | `header_cta_label`, `header_cta_url`, `breadcrumb_home_label` | Right-side header CTA button (*"Book Your Training"* — empty label hides button), breadcrumb home text. |
| **Footer** | `footer_about`, `footer_training_title`, `footer_resources_title`, `footer_contact_title`, `footer_copyright`, `footer_credit_text`, `footer_credit_label`, `footer_credit_url` | About blurb, column titles, copyright line, and bottom credit (leave `footer_credit_text` empty to hide the credit). |
| **Contact Page** | `contact_phone_title` | Heading above the phone directory on `/contact-us`. |
| **News Ticker Switch** | `news_ticker_enabled`, `news_ticker_title` | Turn ON to display the scrolling press box powered by **News items**. |
| **Job Ad Switch** | `job_ad_enabled`, `job_ad_image_url`, `job_ad_image_alt`, `job_ad_link_url` | Turn ON to display a clickable job advertisement image. |
| **Chat Assistant** *(search `chat_`)* | `chat_enabled`, `chat_bot_name`, `chat_launcher_label`, `chat_greeting`, `chat_ask_email`, `chat_ask_phone`, `chat_ask_help`, `chat_handoff`, `chat_no_answer`, `chat_privacy_note`, `chat_privacy_label`, `chat_privacy_url` | Turn the helicopter chat button ON/OFF (`chat_enabled`) and customize every prompt. In `chat_handoff` and `chat_no_answer`, writing `{email}` automatically inserts the visitor's email address. |

---

### Module 8: Contact Details (`Site -> Contact details`)

**Purpose:** Manages HATSOFF's official address, phone numbers, fax, email, and website.

**Why this module is powerful:** Every edit here updates **three places at once**:
1. The **top header bar** (primary phone & email)
2. The **site-wide footer**
3. The **Contact Us** page (`/contact-us`)

#### Fields Reference
- **Type (`kind`):** `address`, `phone`, `fax`, `email`, or `website`.
- **Label:** Display label (e.g., `Board No`, `Training Scheduler`, `Email`, `Address`).
- **Value:** The number, email, URL, or multi-line street address (put each address line on its own line).
- **Order & Visible on the site:** Drag rows by the left handle to change display order, or hide a number temporarily.

---

### Module 9: News Items (`Site -> News items`)

**Purpose:** Press articles and external news headlines shown in the news ticker box.

- **Fields:** **Source (bold heading)** (e.g., `Flight Global`, `Times of India`), **Title**, **Link** (`url`), **Order** (drag-and-drop), **Visible on the site**.
- **Visibility toggle:** Even if items are active here, the news box only appears on the website when **`Site settings -> news_ticker_enabled`** is switched **ON** (`true`).

---

### Module 10: Chat Enquiries (`Chat -> Chat enquiries`) & Chat Suggestions

**Purpose:** Manages the website's floating helicopter chat assistant — both the **leads & conversations** it captures and the **quick-reply suggestion buttons** it offers visitors.

```mermaid
flowchart TD
    V["Visitor clicks helicopter button<br/>on any public page"] --> Lead["Enters Email + Phone<br/>(saved as 'New' in Chat enquiries;<br/>optional email sent to CHAT_NOTIFY_EMAIL)"]
    Lead --> Q["Clicks a Chat suggestion button<br/>or types their own question"]
    Q --> Engine{"Assistant searches<br/>live website content"}
    Engine -->|"Matched a page / contact / privacy"| Answered["Badge: 'Answered'<br/>(links visitor to the page)"]
    Engine -->|"Asked about pricing, bookings,<br/>or no page matched"| Team["Badge: 'For the team'<br/>(tells visitor the team will follow up)"]
    Answered --> Inbox["Admin Portal: Chat -> Chat enquiries"]
    Team --> Inbox
    Inbox --> Review["Click enquiry to open side panel:<br/>• Click Email / Phone to reply<br/>• Update status: New -> Contacted -> Closed<br/>• Save internal 'Notes for the team'<br/>• Review full Q&A log"]
    Inbox --> Export["Click 'Export (Excel)'<br/>Downloads filtered .csv spreadsheet"]
    Review -->|"Privacy request (Admin only)"| Del["'Delete this enquiry'<br/>Permanently removes PII & messages"]
```

#### A. Using Chat Enquiries (`/admin/chat`)
- **Status Tabs (top):** Quickly view **All**, **New**, **Contacted**, or **Closed** (with live counts on each tab).
- **Search Box:** Searches across visitor **Email**, **Phone**, and **Notes for the team**.
- **Export (Excel) button (top right):** Downloads `hatsoff-chat-enquiries-YYYY-MM-DD.csv` matching your active status filter and search query (opens directly in Excel/Google Sheets with columns: `Email`, `Phone`, `Status`, `Notes`, `First contact`, `Last activity`, `Started on`, `Questions`, `Questions asked`).
- **Detail Panel (click any row):**
  - **Contact cards:** One-click `mailto:` and `tel:` links, plus exact first chat date, which page they started on (`sourcePage`), and last active time.
  - **Status selector:** Switch between `New`, `Contacted`, and `Closed` (saves immediately).
  - **Notes for the team:** Internal notes up to 4,000 characters (e.g., *"Called Monday, sent Bell 412 brochure"*). Click **Save notes**.
  - **Questions asked:** Chronological list of every question with its outcome badge (`Answered` green, `For the team` amber, `Small talk` grey) and clickable link to the page the bot used.
  - **Delete this enquiry (Admins only):** Permanently deletes the visitor's email, phone, and messages. **Cannot be undone** — intended for privacy/deletion requests.

#### B. Using Chat Suggestions (`Chat -> Chat suggestions`)
Controls the quick-reply buttons shown to visitors after *"How can I help you?"*:
- **Label:** Button text shown in chat (max 40 characters, e.g., `Accommodation`, `Flying Training`).
- **Question it asks:** Full question sent when clicked (leave empty to ask the button's label).
- **Page:** Optional — pick a specific page to guarantee the answer comes from that page, or leave empty (`— none —`) to let the assistant find the best page automatically.
- **Order:** Drag rows by the handle to reorder buttons in the chat window.

---

### Module 11: Live Preview Pane (Safe Editing Before Saving)

**Purpose:** Lets you see your exact unsaved edits rendered on the real HATSOFF website before visitors see anything.

```mermaid
sequenceDiagram
    participant E as Editor (RowEditor)
    participant P as PreviewPane (iframe)
    participant S as Server (/api/admin/preview)
    participant DB as PostgreSQL

    E->>P: Click "Preview" (and keep typing)
    Note over P: Waits 350ms after you pause typing
    P->>S: POST /api/admin/preview (table, id, unsaved values)
    S->>DB: BEGIN transaction -> apply draft -> read page JSON -> ROLLBACK
    Note over DB: Nothing saved! Zero history entries!
    DB-->>S: Preview JSON with draft applied
    S-->>P: Returns preview data
    P-->>E: Real site updates live (keeps scroll position)
```

#### How to Use Preview Effectively
1. Click **`Preview`** in the footer of any Row Editor. An amber **`Not saved yet`** badge confirms nothing is live.
2. **Switch screen sizes:** Click the **Desktop (`1280 px`)**, **Tablet (`820 px`)**, or **Phone (`390 px`)** icons in the preview header to verify mobile responsiveness.
3. **Switch pages:** Use the page dropdown in the preview header to inspect how global changes (menus, logo, footer, contact details) look on any page.
4. **Live updates:** Keep editing fields on the left — the preview automatically refreshes ~0.35 seconds after you pause typing while keeping your scroll position.
5. **Validation warning:** If an unsaved value is invalid (e.g., a malformed slug or missing required field), an amber alert bar explains *"This change can't be shown yet: ..."*.
6. Only when you click **`Save changes`** (or **`Create`**) does the edit go live.

---

### Module 12: Media Library (`Tools -> Media library`)

**Purpose:** Central storage and management for every image, PDF, and video served under `/media/...`.

```mermaid
flowchart TD
    Upload["Upload file(s)<br/>(drag & drop or file picker;<br/>max 25 MB; magic-byte verified)"] --> Type{"File type?"}
    Type -->|"JPG / PNG / WebP"| AutoOpt["Auto-oriented upright,<br/>EXIF/GPS stripped,<br/>scaled to max 2000 px"]
    Type -->|"GIF / PDF / MP4 / WebM"| KeepExact["Stored as-is<br/>(SVG blocked for security)"]
    AutoOpt --> CleanName["Filename cleaned<br/>'My Photo (1).JPG' -> 'my-photo-1.jpg'"]
    KeepExact --> CleanName
    CleanName --> Library["Available in Media Library<br/>& every 'Choose…' / 'File…' picker"]

    Library --> Rename["Rename file<br/>Atomically updates every DB link<br/>referencing this file!"]
    Library --> Delete{"Used anywhere<br/>on website?"}
    Delete -->|"Yes"| Block["Deletion BLOCKED<br/>Shows exact list of pages/sections using it"]
    Delete -->|"No"| Trash["Moved to media/.trash (30 days)<br/>Immediate 'Undo' restores it"]
```

#### Supported File Types & Automatic Processing
- **Images (`images/`):** `.jpg`, `.jpeg`, `.png`, `.webp`, `.gif` (SVG is blocked for security; renamed fake files are rejected by magic-byte inspection).
- **Documents (`pdf/`):** `.pdf`
- **Videos (`video/`):** `.mp4`, `.webm`
- **Max size:** `25 MB` by default (`MAX_UPLOAD_MB`).
- **Auto-optimization on upload:** Large JPG/PNG/WebP photos are automatically rotated upright, stripped of camera/GPS metadata, compressed, and scaled down to at most `2000 px` (`IMAGE_MAX_PX`). Small photos, GIFs, and PDFs are kept untouched.

#### Key Media Actions
1. **Filter & Search:** Filter by `All files`, `Images`, `PDFs`, or `Videos`, and search by filename.
2. **Copy path:** Copies `/media/images/...` (or `/media/pdf/...`) to your clipboard.
3. **Rename (Zero Broken Links):** Click Rename, type the new stem (extension stays fixed; spaces become hyphens). The server renames the file AND automatically rewrites **every** reference to it across all database tables in one transaction.
4. **Usage Tracking & Safe Delete:**
   - Every file shows how many places use it.
   - Trying to delete an in-use file opens a clickable list (e.g., `Pages › Facilities (Header photo)`) so you can swap it out first.
   - Deleting an unused file moves it to hidden `media/.trash` for **30 days** and offers an immediate **Undo** button.
5. **Make Existing Images Web-Sized (Admins Only):**
   - At the top of `/admin/media`, click **`Check images`** (dry run — changes nothing).
   - A modal reports exact before/after dimensions and total MB saved.
   - Click **`Make them web-sized`** to optimize them in place. Filenames never change, and untouched originals are preserved on the server in hidden `media/.originals`.

---

### Module 13: Change History & Undo (`Tools -> Change history`)

**Purpose:** Full audit trail of every `INSERT` (`Added`), `UPDATE` (`Changed`), and `DELETE` (`Deleted`) across all content tables — whether made in the Admin Portal or directly via SQL.

```mermaid
flowchart TD
    Hist["Open Tools -> Change history<br/>(or 'History of this row' in any editor)"] --> Filter["Optional: Filter by Table<br/>or inspect a single row"]
    Filter --> Grouped{"Single-row edit or<br/>multi-row save?"}
    Grouped -->|"Single row"| SingleUndo["Click 'Undo' on that row"]
    Grouped -->|"Multiple rows saved together<br/>(e.g. reorder or cascade delete)"| GroupUndo["Click 'Undo all N' on the save header"]
    SingleUndo --> Conflict{"Was this row modified<br/>again more recently?"}
    GroupUndo --> Conflict
    Conflict -->|"No"| Restored["Restored to exact prior state!<br/>(Undo itself is logged -> Undo the undo to redo)"]
    Conflict -->|"Yes"| Blocked["Refused safely with explanation<br/>so newer work is never overwritten"]
```

- **Pagination:** Loads 50 entries at a time; click **`Load older changes`** at the bottom to browse further back.
- **How to Redo:** Because every Undo creates a new history entry, clicking **Undo** on an undo entry cleanly re-applies the original change!

---

### Module 14: Users (`Tools -> Users`, Admins Only) & Your Account

**Purpose:** Manage who can access the Admin Portal while keeping an unbroken audit trail.

#### User Lifecycle & Safety Rules

```mermaid
flowchart LR
    Create["Admin clicks '+ Add user'<br/>Name + Email + Role + 12+ char password"] --> Active["Active User<br/>(logs in at /admin)"]
    Active --> Edit["Admin edits Name or Role<br/>(role change logs user out immediately)"]
    Active --> Reset["Admin clicks 'Password'<br/>Sets 12+ char password<br/>(logs user out on ALL devices)"]
    Active --> SelfPw["User opens 'Your account'<br/>Changes own password<br/>(logs out all OTHER devices)"]
    Active --> Deact["Admin clicks 'Deactivate'<br/>Access revoked immediately;<br/>past history preserved"]
    Deact --> React["Admin clicks 'Reactivate'<br/>User can log in again"]
```

- **Why users are never deleted:** Deactivating instead of deleting guarantees **Change history** always knows who made past edits.
- **Built-in lockout protection:** An Admin **cannot** deactivate themselves or demote/remove the last remaining active Admin.
- **Email cannot be edited:** Login email is fixed after creation; to change an email address, add a new user and deactivate the old one.
- **Your Account (`/admin/account`):** Click your name/avatar in the top-right bar to see your email, role, last login timestamp, and change your own password (requires your current password + repeating the new 12+ character password).

---

### Module 15: API Docs (Swagger) (`Tools -> API docs (Swagger)`)

**Purpose:** Interactive OpenAPI 3.1 documentation at `/api/docs` (raw spec at `/api/openapi.json`) for developers, QA, or integrations.

#### How to Test Admin Endpoints in Swagger UI
1. Click **Tools -> API docs (Swagger)** (opens `/api/docs` in a new tab).
2. Expand **`POST /api/admin/token`**, click **Try it out**, enter your Admin Portal `email` and `password`, and click **Execute**.
3. Copy the returned `access_token` string (valid for 12 hours).
4. Click the green **Authorize** button at the top right, paste it into `bearerAuth`, and click **Authorize**.
5. You can now execute any documented `/api/admin/*` endpoint directly from Swagger UI (Bearer requests do not require cookies or the `X-Hatsoff-Admin` header).

---

## 5. 10 Complete End-to-End Walkthroughs

### Walkthrough 1: Update Text & Photo on an Existing Page (with Preview)
1. Click **Content -> Pages** -> find the page (e.g., `Facilities`) -> click **`Sections >`**.
2. Click **`Edit`** on the section you want to update.
3. Update the text (use **`Cmd/Ctrl+B`** for bold, **`Cmd/Ctrl+K`** to insert links).
4. To swap a photo, click **`Choose…`** next to **Image**, drag-and-drop your new photo (or pick an existing one), and update **Image description (alt text)**.
5. Click **`Preview`** -> check **Desktop** and **Phone** views.
6. Click **`Save changes`**.

### Walkthrough 2: Create a New Page and Add It to Navigation
1. **Content -> Pages** -> **`+ Add new`** -> set `Slug = careers`, `Title = Careers`, pick a **Header photo** -> **`Create`**.
2. Click **`Sections >`** on `Careers` -> **`+ Add new`** -> set `Block type = text`, add **Heading** and **Text** -> **`Create`**.
3. **Navigation -> Menus & links** -> **`+ Add new`** -> `Menu = top` (or `main`), `Label = Careers`, `Link = /careers` -> **`Create`**.
4. Click **`View site`** in the top bar to see `Careers` live in the header!

### Walkthrough 3: Add or Update a Director on Board of Directors
1. **Content -> Pages** -> `Board of Directors` -> **`Sections >`** -> find the `table` section -> click **`Items >`**.
2. Click **`+ Add new`** -> enter Name in **`Text`**, Designation in **`Second column / caption`** -> **`Create`**.
3. Drag the left grip handle to place them in the right order.
4. To retire a former director without deleting their record, click **`Edit`** -> toggle **`Visible on the site`** OFF -> **`Save changes`**.

### Walkthrough 4: Upload a New Annual Return / Policy PDF and Link It
1. **Tools -> Media library** -> drag your `.pdf` file into the upload box.
2. **Navigation -> Menus & links** -> find `Policies` (or `Annual Returns`) -> click **`Dropdown links >`**.
3. Click **`+ Add new`** -> enter **Label**, click **`File…`** next to **Link**, pick your uploaded PDF, switch **`Open in a new tab`** ON -> **`Create`**.

### Walkthrough 5: Add Photos to the Photo Gallery
1. **Tools -> Media library** -> drag-and-drop your new photos (they resize automatically to web size!).
2. **Content -> Pages** -> `Photo Gallery` -> **`Sections >`** -> click **`Items >`** on the `gallery` section.
3. Click **`+ Add new`** -> click **`Choose…`** next to **Image**, fill **Image description (alt text)** and optional caption in **Text** -> **`Create`**.
4. Drag the grip handle to adjust where the photo appears in the gallery.

### Walkthrough 6: Change Phone Number, Email, or Office Address
1. **Site -> Contact details** -> click **`Edit`** on the row (e.g., `Board No`, `Email`, or `Address`).
2. Update **Value** (use Enter for multiple address lines).
3. Click **`Preview`** (opens `/contact-us`) -> click **`Save changes`**. Header, Footer, and Contact Us update everywhere automatically.

### Walkthrough 7: Turn the Helicopter Chat Assistant On/Off or Edit Its Messages
1. **Site -> Site settings** -> type `chat_` in the Search box.
2. Click **`chat_enabled`** -> flip the toggle switch ON or OFF -> **`Save changes`**.
3. Edit `chat_greeting`, `chat_handoff`, or `chat_privacy_note` as needed (keep `{email}` where you want the visitor's email inserted).
4. To change the quick-reply buttons, go to **Chat -> Chat suggestions**.

### Walkthrough 8: Triage & Export Chat Enquiries
1. Click the lime **Chat enquiries** banner on the **Dashboard** (or **Chat -> Chat enquiries**).
2. Click the **New** tab -> open each enquiry -> check any question marked **For the team**.
3. Email or call the visitor using the top cards, write a summary in **Notes for the team** -> **Save notes**, and set Status to **Contacted** (or **Closed**).
4. Click **`Export (Excel)`** whenever you need a spreadsheet of enquiries for reporting.

### Walkthrough 9: Rename an Image or PDF Without Breaking Any Links
1. **Tools -> Media library** -> find the file -> click **`Rename`**.
2. Enter the new name (keep it clean; spaces become hyphens) -> click **`Rename`**.
3. The portal renames the file and automatically updates every page, section, item, menu link, and setting referencing it.

### Walkthrough 10: Undo an Accidental Edit, Reorder, or Delete
- **Right away (within 10 seconds):** Click **`Undo`** on the toast banner at the bottom.
- **Anytime later:** Go to **Tools -> Change history**, locate the save (filter by Table if helpful), and click **`Undo`** (single row) or **`Undo all N`** (for a reorder or cascade delete).

---

## 6. Safety Rules & Troubleshooting

### Golden Rules for Editors & Admins
1. **Always check the Environment Badge** (`Live site` vs `Staging`) before saving.
2. **Never rename `Site settings` keys** or change live `Pages` slugs unless you intend to change the URL.
3. **Prefer hiding (`Visible on the site = OFF`) over deleting** whenever content might come back later.
4. **Always fill in Alt text** on uploaded images for accessibility and Google SEO.
5. **Use strong 12+ character passphrases** (e.g., 4 random words) and never share one login across multiple people — create separate accounts so Change history accurately tracks who made each change.

### Troubleshooting Reference

| Symptom | Cause | Fix |
|---|---|---|
| **Drag handles aren't visible** | Search box has text, or list contains multiple groups (e.g., sections from several pages). | Clear the Search box and select one `Page` (for sections), one `Section` (for items), or one `Menu` + `Dropdown under` (for nav links). |
| **Can't delete a file in Media Library** | One or more pages, sections, menus, or settings still point to it. | Click Delete to see the exact list of places using it -> swap/remove those references first -> delete the file. |
| **Undo is refused with an error** | Someone modified that same row *after* the change you are trying to undo. | Undo the newer change first, or edit the row directly to the value you want. |
| **Upload rejected ("invalid file type")** | SVG files or files whose contents don't match their extension are blocked. | Upload a genuine `.jpg`, `.png`, `.webp`, `.gif`, `.pdf`, `.mp4`, or `.webm` file under `25 MB`. |
| **Preview says "This change can't be shown yet"** | One of your unsaved fields violates a validation rule (e.g., invalid slug or empty required field). | Fix the issue named in the amber preview banner, then preview updates automatically. |
| **"Forgot your password?" unavailable or no email arrives** | `SMTP_HOST` is not set in `.env` (or email landed in spam). | Check spam first; otherwise ask an Admin to set a new password under **Tools -> Users -> Password**. |
| **Admin portal says it is switched off** | `JWT_SECRET` (32+ chars) is missing in `.env` in production mode. | Run `bash scripts/start.sh` / `.\scripts\start.ps1` (auto-generates `JWT_SECRET`), or add `JWT_SECRET=$(openssl rand -hex 32)` to `.env` and restart Docker. |
| **Locked out after too many failed logins** | Rate limit reached (`10` attempts per 15 minutes per IP). | Wait 15 minutes and try again, or ask an Admin to verify your email and reset your password. |
| **Visitors still see old content after saving** | Browser cache (or `API_CACHE_SECONDS > 0`). | Hard-refresh (`Cmd+Shift+R` / `Ctrl+Shift+R`); keep `API_CACHE_SECONDS=0` in `.env` for instant updates. |
