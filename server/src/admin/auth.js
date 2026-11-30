// Access checks for /api/admin.
import { adminPool } from '../db/pool.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { bearerToken, COOKIE, readCookie, readToken } from './session.js';

export const CSRF_HEADER = 'X-Hatsoff-Admin';

/** Changes must come from the admin portal itself: browsers can't add this header to
 *  cross-site requests, and the session cookie is SameSite=Strict as well.
 *  Requests with a Bearer token don't need it: a browser never adds that token by itself,
 *  so such a request can't be forged by another website. */
export function requireCsrfHeader(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (bearerToken(req)) return next();
  if (req.get(CSRF_HEADER) !== '1') return next(new HttpError(403, `Missing ${CSRF_HEADER} header`));
  next();
}

/** Loads the logged-in user into req.admin, or answers 401. The JWT comes from the
 *  Authorization: Bearer header if there is one, otherwise from the session cookie. */
export const requireLogin = asyncHandler(async (req, res, next) => {
  const bearer = bearerToken(req);
  const session = await readToken(bearer ?? readCookie(req, COOKIE));
  if (!session) {
    if (bearer) res.set('WWW-Authenticate', 'Bearer error="invalid_token"');
    throw new HttpError(401, bearer ? 'The token is invalid or has expired' : 'Please log in');
  }
  const { rows } = await adminPool.query(
    `SELECT id, email, name, role, session_version, last_login_at
       FROM admin_users WHERE id = $1 AND is_active`,
    [session.uid]
  );
  const user = rows[0];
  if (!user || user.session_version !== session.sv) {
    throw new HttpError(401, 'Your session has ended. Please log in again');
  }
  req.admin = user;
  next();
});

export const requireRole = (role) => (req, res, next) =>
  req.admin?.role === role ? next() : next(new HttpError(403, 'Only admins can do this'));

/** Runs fn(client) in a transaction that records the admin user in change_history. */
export async function asAdmin(admin, fn) {
  const client = await adminPool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('hatsoff.app_user', $1, true)`, [admin.email]);
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export const publicUser = (u) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  isActive: u.is_active ?? true,
  lastLoginAt: u.last_login_at ?? null,
});
