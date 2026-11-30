// What the chat assistant knows: the website's own content (visible pages, their sections
// and items, contact details, menus and the chat settings), read from the database and
// kept for KNOWLEDGE_SECONDS. A change made in the admin portal is answered within that time.
import { query } from '../db/pool.js';
import { niceHeading, paragraphsAndPoints, plain, snippet, terms } from './text.js';

export const KNOWLEDGE_SECONDS = 30;
let cached = null;

/** Forget the cached content (tests; the next question reads the database again). */
export function forgetKnowledge() {
  cached = null;
}

export function getKnowledge() {
  if (cached && Date.now() - cached.at < KNOWLEDGE_SECONDS * 1000) return cached.value;
  const value = loadKnowledge();
  const entry = { at: Date.now(), value };
  cached = entry;
  value.catch(() => {
    if (cached === entry) cached = null; // try again on the next question
  });
  return value;
}

const count = (list) => {
  const m = new Map();
  for (const t of list) m.set(t, (m.get(t) || 0) + 1);
  return m;
};

/** The text a section shows, as points (list rows, table rows, cards, key figures). */
function itemPoints(type, items) {
  const join = (...parts) => parts.map(plain).filter(Boolean).join(' — ');
  switch (type) {
    case 'list':
      return items.map((i) => join(i.text, i.col2));
    case 'table':
      return items.map((i) => join(i.text, i.col2, i.col3));
    case 'cards':
      return items.map((i) => (i.col2 ? `${plain(i.text)}: ${plain(i.col2)}` : plain(i.text)));
    case 'stats':
      return items.map((i) => [plain(i.text), plain(i.col2)].filter(Boolean).join(' '));
    default:
      return [];
  }
}

async function loadKnowledge() {
  const [pages, sections, items, contact, settings, suggestions, nav, highlights] = await Promise.all([
    query(`SELECT id, slug, title, subtitle, meta_description FROM pages WHERE is_active AND slug <> 'sitemap' ORDER BY id`),
    query(
      `SELECT s.id, s.page_id, s.section_type, s.heading, s.subheading, s.body, s.link_url, s.link_label
         FROM page_sections s JOIN pages p ON p.id = s.page_id
        WHERE s.is_active AND p.is_active
        ORDER BY s.page_id, s.sort_order, s.id`
    ),
    query(
      `SELECT i.section_id, i.text, i.col2, i.col3
         FROM section_items i JOIN page_sections s ON s.id = i.section_id JOIN pages p ON p.id = s.page_id
        WHERE i.is_active AND s.is_active AND p.is_active
        ORDER BY i.section_id, i.sort_order, i.id`
    ),
    query(`SELECT kind, label, value FROM contact_details WHERE is_active ORDER BY sort_order, id`),
    query(`SELECT key, value FROM site_settings WHERE key LIKE 'chat\\_%'`),
    query(
      `SELECT s.id, s.label, NULLIF(trim(s.question), '') AS question, p.slug
         FROM chat_suggestions s LEFT JOIN pages p ON p.id = s.page_id AND p.is_active
        WHERE s.is_active ORDER BY s.sort_order, s.id`
    ),
    query(
      `SELECT n.menu, n.label, n.url FROM nav_links n LEFT JOIN nav_links p ON p.id = n.parent_id
        WHERE n.is_active AND (n.parent_id IS NULL OR p.is_active) AND n.url LIKE '/%'
        ORDER BY n.menu, n.sort_order, n.id`
    ),
    query(`SELECT title, summary, link_url FROM home_highlights WHERE is_active ORDER BY sort_order, id`),
  ]);

  const itemsBySection = new Map();
  for (const i of items) (itemsBySection.get(i.section_id) || itemsBySection.set(i.section_id, []).get(i.section_id)).push(i);

  const urlOf = (slug) => (slug === 'home' ? '/' : `/${slug}`);
  const bySlug = new Map();
  const byUrl = new Map();
  const docs = pages.map((p) => {
    const doc = {
      slug: p.slug,
      url: urlOf(p.slug),
      title: plain(p.title),
      intro: plain(p.meta_description) || plain(p.subtitle) || '',
      sections: [],
      types: new Set(),
      galleryCount: 0,
      aliases: [],
      fields: { title: [], heading: [], meta: [], body: [] },
    };
    doc.fields.title.push(...terms(p.title));
    doc.fields.meta.push(...terms(p.meta_description), ...terms(p.subtitle));
    bySlug.set(p.slug, doc);
    byUrl.set(doc.url, doc);
    return doc;
  });
  const byId = new Map(pages.map((p) => [p.id, bySlug.get(p.slug)]));

  for (const s of sections) {
    const doc = byId.get(s.page_id);
    if (!doc) continue;
    const list = itemsBySection.get(s.id) || [];
    const { paragraphs, points: bodyPoints } = paragraphsAndPoints(s.body);
    const section = {
      type: s.section_type,
      heading: niceHeading(s.heading || s.link_label || ''),
      text: paragraphs.join(' '),
      points: [...bodyPoints, ...itemPoints(s.section_type, list)].filter(Boolean),
    };
    section.terms = count([
      ...terms(s.heading),
      ...terms(s.subheading),
      ...terms(s.link_label),
      ...terms(section.text),
      ...section.points.flatMap((x) => terms(x)),
    ]);
    doc.types.add(s.section_type);
    if (s.section_type === 'gallery') doc.galleryCount += list.length;
    doc.fields.heading.push(...terms(s.heading), ...terms(s.subheading), ...terms(s.link_label));
    doc.fields.body.push(...terms(section.text), ...section.points.flatMap((x) => terms(x)));
    if (section.text || section.points.length) doc.sections.push(section);
  }

  // Menu labels and home-page training cards describe the pages they link to.
  for (const n of nav) {
    const doc = byUrl.get(n.url.replace(/[?#].*$/, '').replace(/(.)\/$/, '$1'));
    if (doc && plain(n.label).toLowerCase() !== doc.title.toLowerCase()) {
      doc.aliases.push(plain(n.label));
      doc.fields.heading.push(...terms(n.label));
    }
  }
  for (const h of highlights) {
    const doc = byUrl.get((h.link_url || '').replace(/(.)\/$/, '$1'));
    if (!doc) continue;
    if (!doc.intro) doc.intro = plain(h.summary);
    doc.fields.heading.push(...terms(h.title));
    doc.fields.meta.push(...terms(h.summary));
  }

  for (const doc of docs) {
    if (!doc.intro) doc.intro = doc.sections.find((s) => s.text)?.text || '';
    doc.description = snippet(doc.intro, 160);
    doc.counts = Object.fromEntries(Object.entries(doc.fields).map(([k, v]) => [k, count(v)]));
    doc.allTerms = new Set(Object.values(doc.fields).flat());
  }

  // How many pages use each term: rare words count for more.
  const df = new Map();
  for (const doc of docs) for (const t of doc.allTerms) df.set(t, (df.get(t) || 0) + 1);
  const idf = (t) => Math.log((docs.length + 1) / (df.get(t) || 0.5));

  const menus = {};
  for (const n of nav) (menus[n.menu] ||= []).push({ label: plain(n.label), url: n.url });

  return {
    docs,
    bySlug,
    byUrl,
    idf,
    contact: contact.map((c) => ({ kind: c.kind, label: plain(c.label), value: c.value })),
    settings: Object.fromEntries(settings.map((r) => [r.key, r.value])),
    suggestions: suggestions.map((s) => ({ label: s.label, question: s.question || s.label, ...(s.slug ? { slug: s.slug } : {}) })),
    menus,
  };
}
