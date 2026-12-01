import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import { api } from './routes/api.js';
import { errorHandler, notFoundApi } from './middleware/errors.js';
import { createPageHandler, robotsHandler, sitemapHandler } from './seo.js';
import { createAdminRouter } from './admin/routes.js';
import { createChatRouter } from './chat/routes.js';
import swaggerUi from 'swagger-ui-express';
import { openapi } from './openapi.js';
import { MEDIA_DIR } from './paths.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const defaultMediaDir = MEDIA_DIR;
const defaultClientDist = path.resolve(here, '../../client/dist');

export function createApp({ clientDist = defaultClientDist, mediaDir = defaultMediaDir, chatLimits } = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (config.TRUST_PROXY) app.set('trust proxy', config.TRUST_PROXY);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          'img-src': ["'self'", 'data:', 'https:'],
          'media-src': ["'self'", 'https:'],
          // Google Maps embeds, and the site itself (the admin portal's preview of a page).
          'frame-src': ["'self'", 'https://www.google.com', 'https://maps.google.com'],
          'style-src': ["'self'", "'unsafe-inline'"],
          'font-src': ["'self'", 'data:'],
          // Only upgrade sub-resources to HTTPS when served over HTTPS;
          // leaving it on breaks asset loading over local HTTP (e.g. http://localhost) in Safari.
          'upgrade-insecure-requests': config.SITE_URL.startsWith('https://') ? [] : null,
        },
      },
      // Google Maps embeds need the referrer to show the map for this origin.
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      crossOriginEmbedderPolicy: false,
    })
  );
  // Staging must never appear in search results.
  if (config.SITE_ENV === 'staging') {
    app.use((req, res, next) => {
      res.set('X-Robots-Tag', 'noindex, nofollow');
      next();
    });
  }
  app.use(compression());
  if (config.NODE_ENV !== 'test') app.use(morgan(config.NODE_ENV === 'production' ? 'combined' : 'dev'));

  // ---- JSON API ---------------------------------------------------------------------------
  if (config.RATE_LIMIT_PER_MINUTE > 0) {
    app.use(
      '/api',
      rateLimit({
        windowMs: 60_000,
        limit: config.RATE_LIMIT_PER_MINUTE,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: { error: { status: 429, message: 'Too many requests, please slow down.' } },
        // The admin preview reloads while someone types; it needs a login anyway.
        skip: (req) => req.path === '/admin/preview',
      })
    );
  }
  if (config.CORS_ORIGINS.length) app.use('/api', cors({ origin: config.CORS_ORIGINS }));

  // Admin portal API (login, editing, uploads). Has its own 404 handling.
  app.use('/api/admin', createAdminRouter({ mediaDir }));
  // The chat assistant: visitors' questions and contact details (it never changes content).
  app.use('/api/chat', createChatRouter(chatLimits));

  // Everything else under /api is read-only content: only GET/HEAD are meaningful.
  app.use('/api', (req, res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      return res.status(405).set('Allow', 'GET, HEAD').json({ error: { status: 405, message: 'Method not allowed' } });
    }
    res.set('Cache-Control', config.API_CACHE_SECONDS ? `public, max-age=${config.API_CACHE_SECONDS}` : 'no-store');
    next();
  });
  // API documentation: Swagger UI at /api/docs, the OpenAPI file at /api/openapi.json.
  if (config.API_DOCS_ENABLED) {
    app.get('/api/openapi.json', (req, res) => res.json(openapi));
    app.use(
      '/api/docs',
      swaggerUi.serve,
      swaggerUi.setup(openapi, {
        customSiteTitle: 'HATSOFF API documentation',
        swaggerOptions: { persistAuthorization: true, docExpansion: 'none', tagsSorter: 'alpha' },
      })
    );
  }

  app.use('/api', api);
  app.use('/api', notFoundApi);

  // ---- Files referenced by database rows (/media/images/logo.jpg …) -------------------------
  // dotfiles 'ignore' also hides everything inside dot-folders: media/.trash (deleted files)
  // and media/.originals (images before they were made web-sized) are never served.
  app.use('/media', express.static(mediaDir, { maxAge: '7d', fallthrough: false, dotfiles: 'ignore' }));

  // ---- Search engines -----------------------------------------------------------------------
  app.get('/robots.txt', robotsHandler);
  app.get('/sitemap.xml', sitemapHandler);

  // ---- Old site URLs: /facilities.html → /facilities (permanent redirect) --------------------
  app.get(/^\/([A-Za-z0-9-]+)\.html?$/, (req, res) => {
    const slug = req.params[0].toLowerCase();
    res.redirect(301, slug === 'index' || slug === 'home' ? '/' : `/${slug}`);
  });

  // ---- Built React app (production). In development Vite serves the client. ----------------
  const indexHtml = path.join(clientDist, 'index.html');
  if (fs.existsSync(indexHtml)) {
    // Hashed asset files never change, so they can be cached for a year.
    app.use('/assets', express.static(path.join(clientDist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(clientDist, { index: false, maxAge: '1h' }));
    app.get('*', createPageHandler(indexHtml));
  }

  app.use(errorHandler);
  return app;
}
