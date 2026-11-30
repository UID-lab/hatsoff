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

  // ---- Admin portal (/admin) ----
  // Signs the login tokens (JWT, HS256). Required on staging/production (32+ random characters,
  // e.g. `openssl rand -hex 32`); without it the admin portal is switched off there.
  // In development one is derived from DATABASE_URL.
  JWT_SECRET: z
    .string()
    .default('')
    .refine((v) => v === '' || v.length >= 32, 'JWT_SECRET must be at least 32 characters (try: openssl rand -hex 32)'),
  // Database login the admin portal writes with (hatsoff_admin on servers). Default: DATABASE_URL.
  ADMIN_DATABASE_URL: z.string().default(''),
  // Largest file the admin portal accepts for upload, in megabytes.
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(500).default(25),
  // Swagger API documentation at /api/docs (and the spec at /api/openapi.json).
  API_DOCS_ENABLED: bool('true'),
  // Uploaded JPG/PNG/WebP images larger than this (width or height, in pixels) are scaled
  // down to fit. 0 = keep every image as uploaded.
  IMAGE_MAX_PX: z.coerce.number().int().min(0).max(20000).default(2000),
  // Where images, PDFs and videos are stored and served from (/media). Empty = server/public/media.
  MEDIA_DIR: z.string().default(''),
  // Login attempts per 15 minutes per IP address (admin portal and POST /api/admin/token).
  LOGIN_LIMIT_PER_15_MIN: z.coerce.number().int().min(1).max(100000).default(10),

  // ---- Email (password-reset links) ----
  // Without SMTP_HOST, emails are printed in the server log instead (development), and
  // "Forgot your password?" is unavailable on staging/production.
  SMTP_HOST: z.string().default(''),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  // true = TLS from the start (usually port 465). false = upgrade with STARTTLS (port 587).
  SMTP_SECURE: bool('false'),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  // Sender, e.g. "HATSOFF Website <no-reply@hatsoff-training.com>". Default: SMTP_USER.
  MAIL_FROM: z.string().default(''),

  // ---- Chat assistant ----
  // Who is emailed when a visitor leaves their email and phone number in the chat, e.g.
  // "training@hatsoff-training.com" (several: separate with commas). Empty = no email; the
  // enquiries are always listed in the admin portal under "Chat enquiries".
  CHAT_NOTIFY_EMAIL: z
    .string()
    .default('')
    .refine(
      (v) => v.split(',').every((a) => !a.trim() || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a.trim())),
      'CHAT_NOTIFY_EMAIL must be one or more email addresses, separated by commas'
    ),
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
