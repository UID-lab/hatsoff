import 'dotenv/config';
import { z } from 'zod';

const bool = (def) => z.enum(['true', 'false']).default(def).transform((v) => v === 'true');

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  // Which copy of the site this is. 'staging' hides it from search engines and shows a
  // "Staging" badge on every page. Use NODE_ENV=production on both staging and production.
  SITE_ENV: z.enum(['development', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().url({ message: 'DATABASE_URL must be a postgres:// connection string' }),
  DATABASE_SSL: bool('false'),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  // Public address of the site, e.g. https://www.hatsoff-training.com (used for canonical links,
  // social previews and sitemap.xml). Falls back to the request's own host when empty.
  SITE_URL: z
    .string()
    .default('')
    .refine((v) => v === '' || /^https?:\/\/[^/]+$/.test(v.replace(/\/$/, '')), 'SITE_URL must look like https://example.com')
    .transform((v) => v.replace(/\/$/, '')),
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean)),
  API_CACHE_SECONDS: z.coerce.number().int().min(0).default(0),
  // Requests per minute per IP address on /api (0 turns the limit off).
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(0).default(300),
  // Number of reverse proxies in front of the app (nginx, a load balancer, …) so the real client
  // IP and https scheme are used. 0 when the app is reached directly.
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  console.error('Copy server/.env.example to server/.env and fill it in.');
  process.exit(1);
}

export const config = parsed.data;
