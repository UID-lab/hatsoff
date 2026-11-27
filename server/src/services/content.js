// Data access: every function returns plain JSON-ready objects built from Postgres rows.
import { query } from '../db/pool.js';

/** Build a nested tree from flat nav_links rows (one level of dropdowns). */
function buildTree(rows) {
  const byId = new Map(rows.map((r) => [r.id, { ...r, children: [] }]));
  const roots = [];
  for (const node of byId.values()) {
    if (node.parentId && byId.has(node.parentId)) byId.get(node.parentId).children.push(node);
    else if (!node.parentId) roots.push(node);
  }
  const strip = ({ parentId, ...rest }) => ({ ...rest, children: rest.children.map(strip) });
  return roots.map(strip);
}

export async function getSettings() {
  const rows = await query('SELECT key, value FROM site_settings ORDER BY key');
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

/** All active menus, keyed by menu name: { top: [...], main: [...], ... } */
export async function getNavigation() {
  const rows = await query(
    `SELECT n.id, n.menu, n.parent_id AS "parentId", n.label, n.url,
            n.open_in_new_tab AS "openInNewTab"
       FROM nav_links n
       LEFT JOIN nav_links p ON p.id = n.parent_id
      WHERE n.is_active AND (n.parent_id IS NULL OR p.is_active)
      ORDER BY n.menu, n.sort_order, n.id`
  );
  const menus = {};
  for (const row of rows) (menus[row.menu] ||= []).push(row);
  return Object.fromEntries(
    Object.entries(menus).map(([name, list]) => [name, buildTree(list.map(({ menu, ...r }) => r))])
  );
}

export async function getContactDetails() {
  return query(
    `SELECT id, kind, label, value FROM contact_details
      WHERE is_active ORDER BY sort_order, id`
  );
}

export async function getNews() {
  return query(
    `SELECT id, source, title, url FROM news_items
      WHERE is_active ORDER BY sort_order, id`
  );
}

export async function getHighlights() {
  return query(
    `SELECT id, title, summary, accent_color AS "accentColor", link_url AS "linkUrl",
            link_label AS "linkLabel", image_url AS "imageUrl", image_alt AS "imageAlt"
       FROM home_highlights WHERE is_active ORDER BY sort_order, id`
  );
}

export async function listPages() {
  return query(
    `SELECT slug, title FROM pages WHERE is_active ORDER BY slug`
  );
}

/** One page with its active sections and their active items, or null. */
export async function getPage(slug) {
  const [page] = await query(
    `SELECT id, slug, title, meta_description AS "metaDescription",
            banner_image_url AS "bannerImageUrl", banner_image_alt AS "bannerImageAlt", subtitle,
            subnav_menu AS "subnavMenu"
       FROM pages WHERE slug = $1 AND is_active`,
    [slug]
  );
  if (!page) return null;

  const sections = await query(
    `SELECT id, section_type AS "type", column_position AS "column", heading, subheading, body,
            image_url AS "imageUrl", image_alt AS "imageAlt", link_url AS "linkUrl",
            link_label AS "linkLabel", column_headers AS "columnHeaders"
       FROM page_sections WHERE page_id = $1 AND is_active
      ORDER BY sort_order, id`,
    [page.id]
  );

  const items = sections.length
    ? await query(
        `SELECT id, section_id AS "sectionId", text, col2, col3, url,
                image_url AS "imageUrl", image_alt AS "imageAlt"
           FROM section_items WHERE section_id = ANY($1::int[]) AND is_active
          ORDER BY sort_order, id`,
        [sections.map((s) => s.id)]
      )
    : [];

  const itemsBySection = new Map();
  for (const { sectionId, ...item } of items) {
    if (!itemsBySection.has(sectionId)) itemsBySection.set(sectionId, []);
    itemsBySection.get(sectionId).push(item);
  }

  const { id, ...rest } = page;
  return {
    ...rest,
    sections: sections.map((s) => ({ ...s, items: itemsBySection.get(s.id) || [] })),
  };
}
