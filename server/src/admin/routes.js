// /api/admin — the admin portal's API. Apart from logging in and password resets, every
// route needs a valid JWT (session cookie, or "Authorization: Bearer"); changes made with
// the cookie also need the X-Hatsoff-Admin header; edits are recorded in change_history
// under the logged-in user's email.
import fs from 'node:fs/promises';
import express, { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { adminPool } from '../db/pool.js';
import { config } from '../config.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { asAdmin, publicUser, requireCsrfHeader, requireLogin, requireRole } from './auth.js';
import { bearerToken, COOKIE, cookieOptions, createToken, readCookie, readToken, SESSION_HOURS, sessionsEnabled } from './session.js';
import { resetLinkBase, resetPassword, sendResetLink } from './passwordReset.js';
import { mailAvailable } from '../mail.js';
import { DUMMY_HASH, hashPassword, passwordProblem, verifyPassword } from './passwords.js';
import { coerceRow, describeTables, relationOptions, tableMeta, TABLES } from './tables.js';
import { createMediaHandlers, listMediaFiles, renameMediaFile, resolveMediaFile, restoreMediaFile, trashMediaFile } from './media.js';
import { countMediaUses, findMediaUses, replaceMediaPath } from './mediaUsage.js';
import { optimizeLibrary } from './optimizeMedia.js';
import { createChatLeadsRouter } from './chatLeads.js';
import { contentFor } from '../services/content.js';

const ident = (s) => `"${String(s).replace(/"/g, '""')}"`;

function parse(schema, data) {
  const result = schema.safeParse(data ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    throw new HttpError(400, details[0].message, details);
  }
  return result.data;
}

async function insertRow(db, meta, values) {
  const cols = Object.keys(values);
  const { rows } = await db.query(
    `INSERT INTO ${ident(meta.name)} (${cols.map(ident).join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
    cols.map((c) => values[c])
  );
  return rows[0];
}

async function updateRow(db, meta, id, values) {
  const cols = Object.keys(values);
  const { rows } = await db.query(
    `UPDATE ${ident(meta.name)} SET ${cols.map((c, i) => `${ident(c)} = $${i + 1}`).join(', ')}
      WHERE ${ident(meta.pk)}::text = $${cols.length + 1} RETURNING *`,
    [...cols.map((c) => values[c]), String(id)]
  );
  return rows[0] || null;
}

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(200);
const name = z.string().trim().min(1, 'Enter a name').max(120);
const role = z.enum(['admin', 'editor']);

export function createAdminRouter({ mediaDir }) {
  const r = Router();

  r.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!sessionsEnabled) {
      return next(Object.assign(new HttpError(503, 'The admin portal is switched off: set JWT_SECRET on this server'), { expose: true }));
    }
    next();
  });
  r.use(express.json({ limit: '1mb' }));

  // ---------------------------------------------------------------- logging in
  const limited = (limit, message) =>
    rateLimit({ windowMs: 15 * 60_000, limit, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: { status: 429, message } } });
  const loginLimit = limited(config.LOGIN_LIMIT_PER_15_MIN, 'Too many login attempts. Please wait 15 minutes and try again.');
  const credentials = z.object({ email, password: z.string().min(1, 'Enter your password').max(200) });

  async function checkCredentials(body) {
    const { rows } = await adminPool.query(
      'SELECT id, email, name, role, password_hash, session_version, is_active, last_login_at FROM admin_users WHERE email = $1',
      [body.email]
    );
    const user = rows[0];
    // Unknown emails are checked against a dummy hash, so both answers take the same time.
    const ok = await verifyPassword(body.password, user?.password_hash || DUMMY_HASH);
    if (!user || !ok || !user.is_active) throw new HttpError(401, 'Wrong email or password');
    await adminPool.query('UPDATE admin_users SET last_login_at = now() WHERE id = $1', [user.id]);
    return user;
  }

  // For API tools (Swagger, Postman, scripts): email + password → a JWT to send as
  // "Authorization: Bearer <token>". Nothing is stored in the browser, so no X-Hatsoff-Admin
  // header is needed here.
  r.post(
    '/token',
    loginLimit,
    asyncHandler(async (req, res) => {
      const user = await checkCredentials(parse(credentials, req.body));
      res.json({ access_token: await createToken(user), token_type: 'Bearer', expires_in: SESSION_HOURS * 3600, user: publicUser(user) });
    })
  );

  r.use(requireCsrfHeader);

  // The admin portal: the JWT goes into an HttpOnly cookie that JavaScript can't read.
  r.post(
    '/login',
    loginLimit,
    asyncHandler(async (req, res) => {
      const user = await checkCredentials(parse(credentials, req.body));
      res.cookie(COOKIE, await createToken(user), cookieOptions(req)).json({ user: publicUser(user) });
    })
  );

  r.post(
    '/logout',
    asyncHandler(async (req, res) => {
      // Ends the session on the server too, so a copy of the token stops working.
      // (Tokens are signed, not stored, so this logs the user out on every device.)
      const session = await readToken(bearerToken(req) ?? readCookie(req, COOKIE));
      if (session) {
        await adminPool.query('UPDATE admin_users SET session_version = session_version + 1 WHERE id = $1 AND session_version = $2', [
          session.uid,
          session.sv,
        ]);
      }
      const { maxAge, ...opts } = cookieOptions(req);
      res.clearCookie(COOKIE, opts).json({ ok: true });
    })
  );

  // ---------------------------------------------------------------- forgot password
  r.post(
    '/password/forgot',
    limited(5, 'Too many requests. Please wait 15 minutes and try again.'),
    asyncHandler(async (req, res) => {
      const body = parse(z.object({ email }), req.body);
      const base = resetLinkBase(req);
      if (!mailAvailable || !base) {
        const why = 'Password reset by email is not set up on this server. Ask an admin to set a new password for you.';
        throw Object.assign(new HttpError(503, why), { expose: true });
      }
      // The same answer, straight away, whether or not the address belongs to someone:
      // nobody can use this to find out who has an account.
      res.json({ ok: true });
      sendResetLink(body.email, base).catch((err) => console.error('Password-reset email failed:', err.message));
    })
  );

  r.post(
    '/password/reset',
    limited(20, 'Too many attempts. Please wait 15 minutes and try again.'),
    asyncHandler(async (req, res) => {
      const body = parse(
        z.object({ token: z.string().trim().min(20, 'This reset link is incomplete. Copy the whole link from the email.').max(200), password: z.string().max(200) }),
        req.body
      );
      await resetPassword(body.token, body.password);
      res.json({ ok: true });
    })
  );

  r.use(requireLogin);

  r.get('/me', (req, res) => res.json({ user: publicUser(req.admin), environment: config.SITE_ENV }));

  r.post(
    '/me/password',
    asyncHandler(async (req, res) => {
      const body = parse(z.object({ currentPassword: z.string().max(200), newPassword: z.string().max(200) }), req.body);
      const { rows } = await adminPool.query('SELECT password_hash FROM admin_users WHERE id = $1', [req.admin.id]);
      if (!(await verifyPassword(body.currentPassword, rows[0]?.password_hash))) throw new HttpError(400, 'Your current password is not correct');
      const problem = passwordProblem(body.newPassword);
      if (problem) throw new HttpError(400, problem);
      const updated = await adminPool.query(
        `UPDATE admin_users SET password_hash = $2, session_version = session_version + 1,
                password_reset_hash = NULL, password_reset_expires_at = NULL
          WHERE id = $1
         RETURNING id, email, name, role, session_version`,
        [req.admin.id, await hashPassword(body.newPassword)]
      );
      // Other devices are logged out. This one gets a fresh token: a new cookie, or (when it
      // used a Bearer token) a new token in the answer.
      const token = await createToken(updated.rows[0]);
      if (bearerToken(req)) return res.json({ ok: true, access_token: token, token_type: 'Bearer', expires_in: SESSION_HOURS * 3600 });
      res.cookie(COOKIE, token, cookieOptions(req)).json({ ok: true });
    })
  );

  // ---------------------------------------------------------------- dashboard
  r.get(
    '/summary',
    asyncHandler(async (req, res) => {
      const counts = {};
      for (const t of Object.keys(TABLES)) {
        const { rows } = await adminPool.query(`SELECT count(*)::int AS n FROM ${ident(t)}`);
        counts[t] = rows[0].n;
      }
      const { rows: recent } = await adminPool.query(
        `SELECT id, changed_at, COALESCE(app_user, db_user) AS who, table_name, row_key, action, summary, note, txid
           FROM recent_changes LIMIT 8`
      );
      const { rows: chat } = await adminPool.query(
        `SELECT (count(*) FILTER (WHERE status = 'new'))::int AS new, count(*)::int AS total FROM chat_leads`
      );
      res.json({ counts, chat: chat[0], recentChanges: recent, environment: config.SITE_ENV });
    })
  );

  // ---------------------------------------------------------------- content tables
  r.get('/tables', asyncHandler(async (req, res) => res.json(Object.values(await describeTables()))));

  r.get(
    '/tables/:table/rows',
    asyncHandler(async (req, res) => {
      const meta = await tableMeta(req.params.table);
      const [{ rows }, options] = await Promise.all([
        adminPool.query(`SELECT * FROM ${ident(meta.name)} ORDER BY ${TABLES[meta.name].order}`),
        relationOptions(meta.name),
      ]);
      res.json({ rows, options });
    })
  );

  r.post(
    '/tables/:table/rows',
    asyncHandler(async (req, res) => {
      const meta = await tableMeta(req.params.table);
      const values = coerceRow(meta, req.body || {}, { forInsert: true });
      if (!Object.keys(values).length) throw new HttpError(400, 'Nothing to save');
      const row = await asAdmin(req.admin, (db) => insertRow(db, meta, values));
      res.status(201).json(row);
    })
  );

  r.put(
    '/tables/:table/rows/:id',
    asyncHandler(async (req, res) => {
      const meta = await tableMeta(req.params.table);
      const values = coerceRow(meta, req.body || {}, { forInsert: false });
      if (!Object.keys(values).length) throw new HttpError(400, 'Nothing to save');
      const row = await asAdmin(req.admin, (db) => updateRow(db, meta, req.params.id, values));
      if (!row) throw new HttpError(404, 'That row no longer exists');
      res.json(row);
    })
  );

  r.delete(
    '/tables/:table/rows/:id',
    asyncHandler(async (req, res) => {
      const meta = await tableMeta(req.params.table);
      const txid = await asAdmin(req.admin, async (db) => {
        const { rowCount } = await db.query(`DELETE FROM ${ident(meta.name)} WHERE ${ident(meta.pk)}::text = $1`, [req.params.id]);
        if (!rowCount) throw new HttpError(404, 'That row no longer exists');
        const { rows } = await db.query('SELECT txid_current() AS txid');
        return rows[0].txid;
      });
      // txid lets the portal offer "Undo" for everything this delete removed.
      res.json({ ok: true, txid: String(txid) });
    })
  );

  // Put rows in a new order (drag and drop). The ids must be one complete group, e.g. every
  // section of one page, in the new order. One save: "Undo" (by txid) restores the old order.
  r.post(
    '/tables/:table/reorder',
    asyncHandler(async (req, res) => {
      const meta = await tableMeta(req.params.table);
      if (!meta.sortable) throw new HttpError(400, `The order of ${meta.label.toLowerCase()} can't be changed`);
      const { ids } = parse(z.object({ ids: z.array(z.coerce.number().int().positive()).min(1).max(1000) }), req.body);
      if (new Set(ids).size !== ids.length) throw new HttpError(400, 'Each row may appear only once');
      const group = meta.orderGroup;
      const result = await asAdmin(req.admin, async (db) => {
        const cols = ['id', 'sort_order', ...group].map(ident).join(', ');
        const { rows: picked } = await db.query(`SELECT ${cols} FROM ${ident(meta.name)} WHERE id = ANY($1::int[]) FOR UPDATE`, [ids]);
        if (picked.length !== ids.length) throw new HttpError(409, 'Some of these rows no longer exist. Reload the list and try again.');
        const key = (row) => JSON.stringify(group.map((g) => row[g]));
        if (picked.some((row) => key(row) !== key(picked[0]))) {
          throw new HttpError(400, 'These rows belong to different groups (for example different pages), so they have no common order');
        }
        const where = group.map((g, i) => `${ident(g)} IS NOT DISTINCT FROM $${i + 1}`).join(' AND ') || 'true';
        const { rows: all } = await db.query(`SELECT count(*)::int AS n FROM ${ident(meta.name)} WHERE ${where}`, group.map((g) => picked[0][g]));
        if (all[0].n !== ids.length) throw new HttpError(409, 'The list has changed since you loaded it. Reload it and try again.');
        const before = new Map(picked.map((row) => [row.id, row.sort_order]));
        let changed = 0;
        for (const [i, id] of ids.entries()) {
          if (before.get(id) === (i + 1) * 10) continue;
          await db.query(`UPDATE ${ident(meta.name)} SET sort_order = $2 WHERE id = $1`, [id, (i + 1) * 10]);
          changed++;
        }
        const { rows } = await db.query('SELECT txid_current() AS txid');
        return { changed, txid: String(rows[0].txid) };
      });
      res.json({ ok: true, ...result });
    })
  );

  // ---------------------------------------------------------------- preview
  // What the public API would return for `path` if this unsaved change were saved. The change
  // is applied inside a transaction that is always rolled back: nothing is stored or recorded.
  r.post(
    '/preview',
    asyncHandler(async (req, res) => {
      const body = parse(
        z.object({
          path: z
            .string()
            .max(120)
            .regex(/^\/(site|home|pages|settings|navigation|contact|news|pages\/[a-z0-9]+(-[a-z0-9]+)*)$/, 'Not a page of the website'),
          table: z.string().max(60).optional(),
          id: z.union([z.string().max(200), z.number().int()]).nullable().optional(),
          values: z.record(z.string(), z.unknown()).optional(),
        }),
        req.body
      );
      const client = await adminPool.connect();
      try {
        await client.query('BEGIN');
        await client.query(`SET LOCAL hatsoff.skip_history = 'on'`);
        if (body.table) {
          const meta = await tableMeta(body.table);
          const isNew = body.id === null || body.id === undefined;
          const values = coerceRow(meta, body.values || {}, { forInsert: isNew });
          if (Object.keys(values).length) {
            if (isNew) await insertRow(client, meta, values);
            else if (!(await updateRow(client, meta, body.id, values))) throw new HttpError(404, 'That row no longer exists');
          }
        }
        res.json(await contentFor(body.path, client));
      } finally {
        await client.query('ROLLBACK').catch(() => {});
        client.release();
      }
    })
  );

  // ---------------------------------------------------------------- change history
  r.get(
    '/history',
    asyncHandler(async (req, res) => {
      const q = parse(
        z.object({
          table: z.string().max(60).optional(),
          rowKey: z.string().max(200).optional(),
          before: z.coerce.number().int().positive().optional(),
          limit: z.coerce.number().int().min(1).max(200).default(50),
        }),
        req.query
      );
      const { rows } = await adminPool.query(
        `SELECT r.id, r.changed_at, COALESCE(r.app_user, r.db_user) AS who, r.app_user, r.db_user, r.client,
                r.table_name, r.row_key, r.action, r.summary, r.note, r.txid,
                (SELECT count(*)::int FROM change_history c WHERE c.txid = r.txid) AS changes_in_save
           FROM recent_changes r
          WHERE ($1::text IS NULL OR r.table_name = $1)
            AND ($2::text IS NULL OR r.row_key = $2)
            AND ($3::bigint IS NULL OR r.id < $3)
          LIMIT $4`,
        [q.table ?? null, q.rowKey ?? null, q.before ?? null, q.limit]
      );
      res.json(rows);
    })
  );

  r.post(
    '/history/:id/undo',
    asyncHandler(async (req, res) => {
      const { id } = parse(z.object({ id: z.coerce.number().int().positive() }), req.params);
      const message = await asAdmin(req.admin, async (db) => (await db.query('SELECT undo_change($1) AS m', [id])).rows[0].m);
      res.json({ message });
    })
  );

  r.post(
    '/history/transactions/:txid/undo',
    asyncHandler(async (req, res) => {
      const { txid } = parse(z.object({ txid: z.coerce.number().int().positive() }), req.params);
      const message = await asAdmin(req.admin, async (db) => (await db.query('SELECT undo_transaction($1) AS m', [txid])).rows[0].m);
      res.json({ message });
    })
  );

  // ---------------------------------------------------------------- media
  const media = createMediaHandlers(mediaDir);
  const mediaPath = z.object({ path: z.string().min(1).max(500) });

  // Each file, with how many places in the content use it.
  r.get(
    '/media',
    asyncHandler(async (req, res) => {
      const files = await listMediaFiles(mediaDir);
      const uses = await countMediaUses(adminPool, files.map((f) => f.path));
      res.json(files.map((f) => ({ ...f, uses: uses.get(f.path) || 0 })));
    })
  );
  r.post('/media', media.create);

  // Where one file is used (page, field), so people know what a rename or delete affects.
  r.get(
    '/media/usage',
    asyncHandler(async (req, res) => {
      const { path } = parse(mediaPath, req.query);
      const file = await resolveMediaFile(mediaDir, path);
      res.json({ path: file.publicPath, uses: await findMediaUses(adminPool, file.publicPath) });
    })
  );

  // Rename a file. Links to it in the content are changed in the same save (recorded in the
  // change history); the type and folder stay the same.
  r.post(
    '/media/rename',
    asyncHandler(async (req, res) => {
      const body = parse(mediaPath.extend({ name: z.string().trim().min(1, 'Enter a name').max(150), exact: z.boolean().optional() }), req.body);
      const file = await resolveMediaFile(mediaDir, body.path);
      let renamed = null;
      let linksChanged = 0;
      try {
        linksChanged = await asAdmin(req.admin, async (db) => {
          renamed = await renameMediaFile(file, body.name, { exact: body.exact });
          if (renamed.path === file.publicPath) return 0;
          await db.query(`SELECT set_config('hatsoff.change_note', $1, true)`, [`file renamed: ${file.publicPath} → ${renamed.path}`]);
          return replaceMediaPath(db, file.publicPath, renamed.path);
        });
      } catch (err) {
        // The links weren't changed, so put the file back under its old name.
        if (renamed && renamed.path !== file.publicPath) await fs.rename(renamed.full, file.full).catch(() => {});
        throw err;
      }
      res.json({ path: renamed.path, name: renamed.name, previousPath: file.publicPath, previousName: file.name, linksChanged });
    })
  );

  // Delete a file: refused while the content still uses it. The file goes to the trash for
  // 30 days; POST /media/restore with the returned id puts it back.
  r.delete(
    '/media',
    asyncHandler(async (req, res) => {
      const { path } = parse(mediaPath, req.query);
      const file = await resolveMediaFile(mediaDir, path);
      const uses = await findMediaUses(adminPool, file.publicPath);
      if (uses.length) {
        const where = uses.slice(0, 3).map((u) => `${u.tableLabel} › ${u.title} (${u.columnLabel})`).join('; ');
        throw new HttpError(409, `${file.name} is still used in ${uses.length} place${uses.length === 1 ? '' : 's'}: ${where}${uses.length > 3 ? ' …' : ''}. Change those first.`, uses.map((u) => ({ field: u.column, message: `${u.tableLabel} › ${u.title}` })));
      }
      const trashId = await trashMediaFile(mediaDir, file);
      res.json({ ok: true, trashId, path: file.publicPath });
    })
  );

  r.post(
    '/media/restore',
    asyncHandler(async (req, res) => {
      const { trashId } = parse(z.object({ trashId: z.string().max(60) }), req.body);
      res.json(await restoreMediaFile(mediaDir, trashId));
    })
  );

  // Make the images already in the library web-sized (admins only, as it changes many files).
  // apply: false only reports what would change.
  r.post(
    '/media/optimize',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const { apply } = parse(z.object({ apply: z.boolean().default(false) }), req.body);
      if (!config.IMAGE_MAX_PX) throw new HttpError(400, 'IMAGE_MAX_PX is 0 on this server, so images are kept as they are');
      res.json(await optimizeLibrary(mediaDir, { apply }));
    })
  );

  // ---------------------------------------------------------------- chat enquiries
  r.use('/chat', createChatLeadsRouter());

  // ---------------------------------------------------------------- admin users (admins only)
  const users = Router();
  users.use(requireRole('admin'));

  const activeAdmins = async (exceptId) =>
    (await adminPool.query(`SELECT count(*)::int AS n FROM admin_users WHERE role = 'admin' AND is_active AND id <> $1`, [exceptId])).rows[0].n;

  users.get(
    '/',
    asyncHandler(async (req, res) => {
      const { rows } = await adminPool.query(
        'SELECT id, email, name, role, is_active, last_login_at, created_at FROM admin_users ORDER BY is_active DESC, name'
      );
      res.json(rows.map((u) => ({ ...publicUser(u), createdAt: u.created_at })));
    })
  );

  users.post(
    '/',
    asyncHandler(async (req, res) => {
      const body = parse(z.object({ email, name, role: role.default('editor'), password: z.string().max(200) }), req.body);
      const problem = passwordProblem(body.password);
      if (problem) throw new HttpError(400, problem);
      const { rows } = await adminPool.query(
        `INSERT INTO admin_users (email, name, role, password_hash) VALUES ($1, $2, $3, $4)
         RETURNING id, email, name, role, is_active, last_login_at`,
        [body.email, body.name, body.role, await hashPassword(body.password)]
      );
      res.status(201).json(publicUser(rows[0]));
    })
  );

  users.put(
    '/:id',
    asyncHandler(async (req, res) => {
      const { id } = parse(z.object({ id: z.coerce.number().int().positive() }), req.params);
      const body = parse(z.object({ name: name.optional(), role: role.optional(), isActive: z.boolean().optional() }), req.body);
      const { rows: found } = await adminPool.query('SELECT id, role, is_active FROM admin_users WHERE id = $1', [id]);
      const target = found[0];
      if (!target) throw new HttpError(404, 'No such user');
      const losesAdmin = (body.role && body.role !== 'admin') || body.isActive === false;
      if (id === req.admin.id && losesAdmin) throw new HttpError(400, "You can't deactivate yourself or remove your own admin role");
      if (target.role === 'admin' && losesAdmin && (await activeAdmins(id)) === 0) {
        throw new HttpError(400, 'There must always be at least one active admin');
      }
      // Changing someone's role or deactivating them logs them out everywhere.
      const logout = (body.role && body.role !== target.role) || (body.isActive !== undefined && body.isActive !== target.is_active);
      const { rows } = await adminPool.query(
        `UPDATE admin_users SET name = COALESCE($2, name), role = COALESCE($3, role), is_active = COALESCE($4, is_active),
                session_version = session_version + $5
          WHERE id = $1 RETURNING id, email, name, role, is_active, last_login_at`,
        [id, body.name ?? null, body.role ?? null, body.isActive ?? null, logout ? 1 : 0]
      );
      res.json(publicUser(rows[0]));
    })
  );

  users.post(
    '/:id/password',
    asyncHandler(async (req, res) => {
      const { id } = parse(z.object({ id: z.coerce.number().int().positive() }), req.params);
      const { password } = parse(z.object({ password: z.string().max(200) }), req.body);
      const problem = passwordProblem(password);
      if (problem) throw new HttpError(400, problem);
      const { rowCount } = await adminPool.query(
        `UPDATE admin_users SET password_hash = $2, session_version = session_version + 1,
                password_reset_hash = NULL, password_reset_expires_at = NULL
          WHERE id = $1`,
        [id, await hashPassword(password)]
      );
      if (!rowCount) throw new HttpError(404, 'No such user');
      res.json({ ok: true });
    })
  );

  r.use('/users', users);

  r.use((req, res, next) => next(new HttpError(404, `No admin API route for ${req.method} ${req.originalUrl}`)));
  return r;
}
