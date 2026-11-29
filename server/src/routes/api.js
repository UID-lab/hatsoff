import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { validate } from '../middleware/validate.js';
import * as content from '../services/content.js';
import { pool } from '../db/pool.js';
import { config } from '../config.js';

export const api = Router();

const slugSchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'slug may only contain lowercase letters, numbers and single hyphens'),
});

/** Liveness + database connectivity. */
api.get(
  '/health',
  asyncHandler(async (req, res) => {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'ok' });
  })
);

/** Everything the site shell needs: settings, menus, contact details, news ticker. */
api.get(
  '/site',
  asyncHandler(async (req, res) => {
    const [settings, navigation, contact, news] = await Promise.all([
      content.getSettings(),
      content.getNavigation(),
      content.getContactDetails(),
      content.getNews(),
    ]);
    res.json({ settings, navigation, contact, news, environment: config.SITE_ENV });
  })
);

api.get('/settings', asyncHandler(async (req, res) => res.json(await content.getSettings())));
api.get('/navigation', asyncHandler(async (req, res) => res.json(await content.getNavigation())));
api.get('/contact', asyncHandler(async (req, res) => res.json(await content.getContactDetails())));
api.get('/news', asyncHandler(async (req, res) => res.json(await content.getNews())));

/** Home page: the 'home' page row plus the four training highlight boxes. */
api.get(
  '/home',
  asyncHandler(async (req, res) => {
    const [page, highlights] = await Promise.all([content.getPage('home'), content.getHighlights()]);
    if (!page) throw new HttpError(404, 'Home page is not configured (pages.slug = home)');
    res.json({ ...page, highlights });
  })
);

api.get('/pages', asyncHandler(async (req, res) => res.json(await content.listPages())));

api.get(
  '/pages/:slug',
  validate({ params: slugSchema }),
  asyncHandler(async (req, res) => {
    const { slug } = req.validated.params;
    const page = await content.getPage(slug);
    if (!page) throw new HttpError(404, `Page "${slug}" not found`);
    res.json(page);
  })
);
