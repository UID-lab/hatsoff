// Server-side page metadata for the React single-page app.
//
// The browser renders content with JavaScript, but search engines and link previews
// (WhatsApp, LinkedIn, Slack…) read the first HTML response. For every page request we
// therefore put the page's real <title>, description, canonical URL and Open Graph tags
// into index.html, and answer unknown pages with a real 404 status.
import fs from 'node:fs';
import { query } from './db/pool.js';
import { config } from './config.js';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const escapeHtml = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function siteOrigin(req) {
  return config.SITE_URL || `${req.protocol}://${req.get('host')}`;
}

function absolute(origin, url) {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  return origin + encodeURI(url);
}

async function loadMeta(slug) {
  const [rows, settings] = await Promise.all([
    query(
      `SELECT title, subtitle, meta_description, banner_image_url
         FROM pages WHERE slug = $1 AND is_active`,
      [slug]
    ),
    query(`SELECT key, value FROM site_settings WHERE key IN ('site_name','default_meta_description','logo_url')`),
  ]);
  return { page: rows[0] || null, settings: Object.fromEntries(settings.map((r) => [r.key, r.value])) };
}

/** Returns an Express handler that serves index.html with page-specific <head> tags. */
export function createPageHandler(indexHtmlPath) {
  const template = fs.readFileSync(indexHtmlPath, 'utf8');

  return async (req, res, next) => {
    try {
      const pathname = req.path.replace(/\/+$/, '') || '/';
      // The admin portal: never indexed, never cached.
      if (pathname === '/admin' || pathname.startsWith('/admin/')) {
        const html = template
          .replace(/<title>[\s\S]*?<\/title>/, '<title>Admin · HATSOFF</title>')
          .replace('</head>', '    <meta name="robots" content="noindex, nofollow" />\n  </head>');
        return res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' }).type('html').send(html);
      }
      const slug = pathname === '/' ? 'home' : pathname.slice(1).toLowerCase();
      const { page, settings } = SLUG.test(slug) ? await loadMeta(slug) : { page: null, settings: {} };

      const origin = siteOrigin(req);
      const siteName = settings.site_name || 'HATSOFF Helicopter Training';
      const title = page ? (slug === 'home' ? siteName : `${page.title} | ${siteName}`) : `Page not found | ${siteName}`;
      const description = page?.meta_description || page?.subtitle || settings.default_meta_description || '';
      const image = absolute(origin, page?.banner_image_url || settings.logo_url);
      const canonical = page ? origin + (slug === 'home' ? '/' : `/${slug}`) : null;

      const tags = [
        `<title>${escapeHtml(title)}</title>`,
        `<meta name="description" content="${escapeHtml(description)}" />`,
        canonical && `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
        `<meta property="og:type" content="website" />`,
        `<meta property="og:site_name" content="${escapeHtml(siteName)}" />`,
        `<meta property="og:title" content="${escapeHtml(page ? page.title : title)}" />`,
        description && `<meta property="og:description" content="${escapeHtml(description)}" />`,
        canonical && `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
        image && `<meta property="og:image" content="${escapeHtml(image)}" />`,
        `<meta name="twitter:card" content="summary_large_image" />`,
        // Start downloading the page's main photo before the JavaScript runs (faster first paint).
        page?.banner_image_url &&
          `<link rel="preload" as="image" fetchpriority="high" href="${escapeHtml(
            /^https?:/i.test(page.banner_image_url) ? page.banner_image_url : encodeURI(page.banner_image_url)
          )}" />`,
        config.SITE_ENV === 'staging'
          ? `<meta name="robots" content="noindex, nofollow" />`
          : !page && `<meta name="robots" content="noindex" />`,
      ]
        .filter(Boolean)
        .join('\n    ');

      const html = template
        .replace(/<title>[\s\S]*?<\/title>/, '')
        .replace(/<meta name="description"[^>]*>/, '')
        .replace('</head>', `    ${tags}\n  </head>`);

      res.status(page ? 200 : 404).set('Cache-Control', 'no-cache').type('html').send(html);
    } catch (err) {
      next(err);
    }
  };
}

/** robots.txt — allow everything and point to the sitemap (staging: block everything). */
export function robotsHandler(req, res) {
  if (config.SITE_ENV === 'staging') return res.type('text/plain').send('User-agent: *\nDisallow: /\n');
  res.type('text/plain').send(`User-agent: *\nAllow: /\n\nSitemap: ${siteOrigin(req)}/sitemap.xml\n`);
}

/** sitemap.xml generated from the active pages in the database. */
export async function sitemapHandler(req, res, next) {
  try {
    const origin = siteOrigin(req);
    const pages = await query(`SELECT slug, updated_at FROM pages WHERE is_active ORDER BY slug = 'home' DESC, slug`);
    const urls = pages
      .map(
        (p) =>
          `  <url><loc>${escapeHtml(origin + (p.slug === 'home' ? '/' : `/${p.slug}`))}</loc>` +
          `<lastmod>${new Date(p.updated_at).toISOString().slice(0, 10)}</lastmod></url>`
      )
      .join('\n');
    res
      .type('application/xml')
      .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
  } catch (err) {
    next(err);
  }
}
