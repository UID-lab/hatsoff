// What the admin portal can edit, and how each field is presented.
// Column types, required/optional and defaults are read from the database itself.
import { adminPool } from '../db/pool.js';
import { HttpError } from '../middleware/errors.js';

export const TABLES = {
  pages: {
    label: 'Pages',
    group: 'Content',
    order: 'slug',
    titleColumns: ['title', 'slug'],
    listColumns: ['slug', 'subnav_menu'],
    help: 'One row per web address. The slug "facilities" is the page /facilities; "home" is the home page.',
    children: { table: 'page_sections', column: 'page_id', label: 'Sections' },
  },
  page_sections: {
    label: 'Page sections',
    group: 'Content',
    order: 'page_id, sort_order, id',
    titleColumns: ['heading', 'link_label', 'subheading', 'section_type'],
    listColumns: ['section_type', 'column_position', 'sort_order'],
    filters: ['page_id', 'section_type'],
    orderGroup: ['page_id'],
    help: 'The blocks of content on each page, shown top to bottom by "Order". The block type decides how it looks.',
    children: { table: 'section_items', column: 'section_id', label: 'Items' },
  },
  section_items: {
    label: 'Section items',
    group: 'Content',
    order: 'section_id, sort_order, id',
    titleColumns: ['text', 'image_alt', 'image_url', 'url'],
    listColumns: ['col2', 'sort_order'],
    filters: ['section_id'],
    orderGroup: ['section_id'],
    help: 'Rows inside a section: list bullets, table rows, gallery photos, key figures, cards and buttons.',
  },
  home_highlights: {
    label: 'Home training cards',
    group: 'Content',
    order: 'sort_order, id',
    titleColumns: ['title'],
    listColumns: ['link_url', 'sort_order'],
    help: 'The four training-course cards on the home page.',
  },
  nav_links: {
    label: 'Menus & links',
    group: 'Navigation',
    order: 'menu, parent_id NULLS FIRST, sort_order, id',
    titleColumns: ['label'],
    listColumns: ['menu', 'url', 'sort_order'],
    filters: ['menu', 'parent_id'],
    orderGroup: ['menu', 'parent_id'],
    help:
      'Menu "top" is the dark bar at the very top, "main" the main menu, "sidebar" the footer Resources column, ' +
      '"subnav_training"/"subnav_about" the tab strips, "footer" the bottom bar, "sitemap" the Sitemap page. ' +
      'Set "Dropdown under" to place a link inside another link\'s dropdown.',
    children: { table: 'nav_links', column: 'parent_id', label: 'Dropdown links' },
  },
  site_settings: {
    label: 'Site settings',
    group: 'Site',
    order: 'key',
    pk: 'key',
    titleColumns: ['key'],
    listColumns: ['value', 'description'],
    help: 'Site-wide texts and switches: logo, footer, header button, news box and job advert on/off. The description says what each one does.',
  },
  contact_details: {
    label: 'Contact details',
    group: 'Site',
    order: 'sort_order, id',
    titleColumns: ['label'],
    listColumns: ['kind', 'value'],
    help: 'Address, phone numbers, fax, email and website. Shown in the header bar, footer and Contact Us page.',
  },
  news_items: {
    label: 'News items',
    group: 'Site',
    order: 'sort_order, id',
    titleColumns: ['title'],
    listColumns: ['source', 'sort_order'],
    help: 'Press links. Shown only when the site setting news_ticker_enabled is "true".',
  },
  chat_suggestions: {
    label: 'Chat suggestions',
    group: 'Chat',
    order: 'sort_order, id',
    titleColumns: ['label'],
    listColumns: ['question', 'page_id', 'sort_order'],
    help:
      'The buttons the chat assistant offers after "How can I help you?". A button asks its question; ' +
      'with a page chosen, the answer comes from that page. The chat texts are under Site settings (keys starting with chat_).',
  },
};

// Fixed choices (mirror the CHECK constraints in db/schema.sql).
const CHOICES = {
  'page_sections.section_type': ['text', 'list', 'table', 'image', 'link', 'map', 'gallery', 'video', 'contact', 'sitemap',
    'hero', 'stats', 'highlights', 'split', 'cards', 'cta'],
  'page_sections.column_position': ['main', 'aside'],
  'contact_details.kind': ['address', 'phone', 'fax', 'email', 'website'],
};

// Foreign keys → how to label the options in a drop-down.
// Text the website shows with formatting (bold, italic, links; 'full' also lists and paragraphs).
// The admin portal offers a formatting toolbar for these. See client/src/components/RichText.jsx.
const FORMATS = {
  'page_sections.body': 'full', // hero, cta, image and video blocks show it inline (the editor knows)
  'home_highlights.summary': 'inline',
};

const RELATIONS = {
  'page_sections.page_id': {
    table: 'pages',
    sql: `SELECT id AS value, title || '  (/' || CASE WHEN slug = 'home' THEN '' ELSE slug END || ')' AS label, slug
            FROM pages ORDER BY slug = 'home' DESC, title`,
  },
  'section_items.section_id': {
    table: 'page_sections',
    sql: `SELECT s.id AS value,
                 p.title || ' › ' || s.sort_order || '. ' || s.section_type ||
                 COALESCE(' — ' || left(COALESCE(s.heading, s.link_label, s.subheading), 50), '') AS label,
                 p.slug, s.section_type AS "sectionType"
            FROM page_sections s JOIN pages p ON p.id = s.page_id
           ORDER BY p.slug = 'home' DESC, p.title, s.sort_order, s.id`,
  },
  'chat_suggestions.page_id': {
    table: 'pages',
    sql: `SELECT id AS value, title || '  (/' || CASE WHEN slug = 'home' THEN '' ELSE slug END || ')' AS label, slug
            FROM pages ORDER BY slug = 'home' DESC, title`,
  },
  'nav_links.parent_id': {
    table: 'nav_links',
    sql: `SELECT id AS value, menu || ' › ' || label AS label FROM nav_links
           WHERE parent_id IS NULL ORDER BY menu, sort_order, id`,
  },
};

const LABELS = {
  id: 'ID',
  slug: 'Slug (web address)',
  title: 'Title',
  subtitle: 'Line under the title',
  meta_description: 'Search-engine description',
  banner_image_url: 'Header photo',
  banner_image_alt: 'Header photo description (alt text)',
  subnav_menu: 'Tab strip under the title',
  page_id: 'Page',
  section_id: 'Section',
  section_type: 'Block type',
  column_position: 'Column',
  heading: 'Heading',
  subheading: 'Subheading',
  body: 'Text',
  image_url: 'Image',
  image_alt: 'Image description (alt text)',
  link_url: 'Link',
  link_label: 'Link text',
  column_headers: 'Column headings',
  text: 'Text',
  col2: 'Second column / caption',
  col3: 'Third column',
  url: 'Link',
  sort_order: 'Order',
  is_active: 'Visible on the site',
  menu: 'Menu',
  parent_id: 'Dropdown under',
  label: 'Label',
  open_in_new_tab: 'Open in a new tab',
  key: 'Key',
  value: 'Value',
  description: 'What it does',
  summary: 'Text',
  accent_color: 'Accent colour',
  kind: 'Type',
  source: 'Source (bold heading)',
  question: 'Question it asks',
  updated_at: 'Last changed',
};

const HELP = {
  'pages.slug': 'Lowercase letters, numbers and hyphens: "facilities" → /facilities. Changing it breaks existing links to the page.',
  'pages.subnav_menu': 'Optional: subnav_training or subnav_about shows that tab strip under the title.',
  'pages.meta_description': 'Shown by Google under the page title. If empty, the line under the title is used.',
  'page_sections.section_type':
    'text, list, table, image, link (download card), map, gallery, video, contact, sitemap; ' +
    'full-width blocks: hero, stats, highlights, split, cards, cta. See PROJECT_GUIDE.md § 5.5.',
  'page_sections.column_position': '"aside" puts the block in the right-hand column (used for photos).',
  'page_sections.column_headers': 'For tables: the headings, separated by commas.',
  'page_sections.link_url': 'Button or download link; for a map, the Google Maps embed address; for a video, the .mp4 file.',
  'section_items.text': 'Bullet text, first table column, photo caption, card title or key figure, depending on the section.',
  'section_items.col2': 'Second table column, card description or key-figure caption.',
  'nav_links.url': 'A page such as /facilities, a file such as /media/pdf/brochure.pdf, or a full https:// address. Empty = opens a dropdown only.',
  'nav_links.menu': 'top, main, sidebar, footer, sitemap, subnav_training or subnav_about.',
  'home_highlights.summary': 'A line break starts a new line.',
  'site_settings.key': 'Used by the website code to find this setting. Don\'t rename existing keys.',
  'contact_details.value': 'For the address, put each line on its own line.',
  'chat_suggestions.label': 'The button text, e.g. "Accommodation" (at most 40 characters).',
  'chat_suggestions.question': 'What the button asks the assistant. Empty = the button text.',
  'chat_suggestions.page_id': 'Optional: answer from this page. Empty = the assistant looks for the best page.',
  body: 'A blank line starts a new paragraph; **text** makes text bold.',
  sort_order: 'Lower numbers come first.',
  is_active: 'Switch off to hide it from the site without deleting it.',
  image_alt: 'Describes the picture for people using screen readers, and for Google.',
};

const TEXTAREA = new Set(['body', 'summary', 'value', 'description', 'meta_description', 'subheading', 'text', 'col2', 'col3']);

function kindFor(table, column, dataType) {
  const key = `${table}.${column}`;
  if (CHOICES[key]) return 'select';
  if (RELATIONS[key]) return 'relation';
  if (dataType === 'boolean') return 'boolean';
  if (dataType === 'integer') return 'number';
  if (dataType === 'ARRAY') return 'list';
  if (dataType.startsWith('timestamp')) return 'datetime';
  if (/image_url$/.test(column)) return 'image';
  if (column === 'link_url' || column === 'url') return 'link';
  if (column === 'accent_color') return 'color';
  if (TEXTAREA.has(column)) return 'textarea';
  return 'text';
}

let cache = null;

/** Column metadata for every editable table, read once from the database. */
export async function describeTables() {
  if (cache) return cache;
  const { rows } = await adminPool.query(
    `SELECT table_name, column_name, data_type, is_nullable = 'YES' AS nullable, column_default
       FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = ANY($1)
      ORDER BY table_name, ordinal_position`,
    [Object.keys(TABLES)]
  );
  const out = {};
  for (const [name, t] of Object.entries(TABLES)) {
    const pk = t.pk || 'id';
    const columns = rows
      .filter((r) => r.table_name === name)
      .map((r) => {
        const key = `${name}.${r.column_name}`;
        const generated = r.column_name === pk && /nextval/.test(r.column_default || '');
        const kind = kindFor(name, r.column_name, r.data_type);
        return {
          name: r.column_name,
          label: LABELS[r.column_name] || r.column_name,
          help: HELP[key] || HELP[r.column_name] || null,
          kind,
          required: !r.nullable && r.column_default == null && !generated,
          nullable: r.nullable,
          readOnly: generated || kind === 'datetime',
          default: r.data_type === 'boolean' && r.column_default ? r.column_default === 'true' : r.column_default === '0' ? 0 : null,
          choices: CHOICES[key] || null,
          relation: RELATIONS[key] ? RELATIONS[key].table : null,
          format: FORMATS[key] || null,
        };
      });
    out[name] = {
      name,
      label: t.label,
      group: t.group,
      help: t.help,
      pk,
      titleColumns: t.titleColumns,
      listColumns: t.listColumns,
      filters: t.filters || [],
      children: t.children || null,
      // Rows can be put in order (drag and drop) within groups sharing these columns' values.
      sortable: columns.some((c) => c.name === 'sort_order'),
      orderGroup: t.orderGroup || [],
      columns,
    };
  }
  cache = out;
  return out;
}

export async function tableMeta(name) {
  const all = await describeTables();
  if (!Object.hasOwn(all, name)) throw new HttpError(404, `Unknown table "${name}"`);
  return all[name];
}

export async function relationOptions(table) {
  const result = {};
  for (const [key, rel] of Object.entries(RELATIONS)) {
    if (!key.startsWith(`${table}.`)) continue;
    const { rows } = await adminPool.query(rel.sql);
    result[key.split('.')[1]] = rows;
  }
  return result;
}

/** Converts submitted form values to database values. Unknown and read-only fields are ignored. */
export function coerceRow(meta, body, { forInsert }) {
  const values = {};
  const problems = [];
  for (const col of meta.columns) {
    if (col.readOnly || !Object.hasOwn(body, col.name)) continue;
    let v = body[col.name];
    if (col.kind === 'boolean') v = v === true || v === 'true';
    else if (col.kind === 'number' || col.kind === 'relation') {
      v = v === '' || v == null ? null : Number(v);
      if (v !== null && !Number.isInteger(v)) problems.push({ field: col.name, message: `${col.label} must be a whole number` });
    } else if (col.kind === 'list') {
      v = Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean) : v ? String(v).split(',').map((x) => x.trim()).filter(Boolean) : null;
      if (Array.isArray(v) && !v.length) v = null;
    } else {
      v = v == null ? null : String(v);
      if (v === '' && col.nullable) v = null;
      if (v !== null && v.length > 20000) problems.push({ field: col.name, message: `${col.label} is too long` });
    }
    if (col.choices && v != null && !col.choices.includes(v)) {
      problems.push({ field: col.name, message: `${col.label} must be one of: ${col.choices.join(', ')}` });
    }
    if (!col.nullable && (v === null || v === '') && (forInsert || Object.hasOwn(body, col.name)) && col.kind !== 'boolean') {
      problems.push({ field: col.name, message: `${col.label} is required` });
    }
    values[col.name] = v;
  }
  if (forInsert) {
    for (const col of meta.columns) {
      if (col.required && !Object.hasOwn(values, col.name)) problems.push({ field: col.name, message: `${col.label} is required` });
    }
  }
  if (problems.length) throw new HttpError(400, problems[0].message, problems);
  return values;
}
