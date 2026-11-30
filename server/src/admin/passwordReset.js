// "Forgot your password?": emailing a single-use reset link, and using it.
import crypto from 'node:crypto';
import { adminPool } from '../db/pool.js';
import { config } from '../config.js';
import { escapeHtml, sendMail } from '../mail.js';
import { HttpError } from '../middleware/errors.js';
import { hashPassword, passwordProblem } from './passwords.js';

export const RESET_MINUTES = 60;
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const INVALID = 'This reset link is invalid, has already been used or has expired. Ask for a new one.';

/** The address reset links start with. On staging/production only SITE_URL is used: the
 *  request's Host header could be forged to email someone a link to another website. */
export function resetLinkBase(req) {
  if (config.SITE_URL) return config.SITE_URL;
  if (config.NODE_ENV === 'production') return null;
  return `${req.protocol}://${req.get('host')}`; // development (through Vite this is :5173)
}

const prefix = config.SITE_ENV === 'staging' ? '[Staging] ' : config.SITE_ENV === 'development' ? '[Development] ' : '';

function resetEmail(user, link) {
  const text = `Hello ${user.name},

Someone (hopefully you) asked to reset the password of ${user.email} for the HATSOFF website admin portal.

Choose a new password here. The link works once, for ${RESET_MINUTES} minutes:
${link}

If you didn't ask for this, ignore this email: your password stays the same.

HATSOFF website`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1e293b;max-width:520px">
<p>Hello ${escapeHtml(user.name)},</p>
<p>Someone (hopefully you) asked to reset the password of <strong>${escapeHtml(user.email)}</strong> for the HATSOFF website admin portal.</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#17506f;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Choose a new password</a></p>
<p style="color:#475569">The link works once, for ${RESET_MINUTES} minutes. If the button doesn't work, copy this address into your browser:<br><span style="word-break:break-all">${escapeHtml(link)}</span></p>
<p style="color:#475569">If you didn't ask for this, ignore this email: your password stays the same.</p>
</div>`;
  return { to: user.email, subject: `${prefix}Reset your HATSOFF admin password`, text, html };
}

function changedEmail(user) {
  const text = `Hello ${user.name},

The password of ${user.email} for the HATSOFF website admin portal was just changed with a reset link, and every device using it was logged out.

If this was you, there's nothing to do. If it wasn't, ask an admin to deactivate the account (Users page) right away.

HATSOFF website`;
  return {
    to: user.email,
    subject: `${prefix}Your HATSOFF admin password was changed`,
    text,
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1e293b;max-width:520px">${text
      .split('\n\n')
      .map((p) => `<p>${escapeHtml(p)}</p>`)
      .join('')}</div>`,
  };
}

/**
 * Emails a reset link when the address belongs to an active user and no link was emailed to
 * them in the last minute. Returns whether an email was sent; callers must not reveal it.
 */
export async function sendResetLink(email, base) {
  const token = crypto.randomBytes(32).toString('base64url');
  const { rows } = await adminPool.query(
    `UPDATE admin_users
        SET password_reset_hash = $2,
            password_reset_expires_at = now() + make_interval(mins => $3),
            password_reset_sent_at = now()
      WHERE email = $1 AND is_active
        AND (password_reset_sent_at IS NULL OR password_reset_sent_at < now() - interval '1 minute')
      RETURNING id, name, email`,
    [email, sha256(token), RESET_MINUTES]
  );
  const user = rows[0];
  if (!user) return false;
  try {
    // The token goes after "#", so it is never sent to the server in a request or logged.
    await sendMail(resetEmail(user, `${base}/admin/reset-password#token=${token}`));
  } catch (err) {
    // Let them try again straight away instead of waiting a minute.
    await adminPool.query('UPDATE admin_users SET password_reset_sent_at = NULL WHERE id = $1', [user.id]);
    throw err;
  }
  return true;
}

/** Sets a new password with a reset token. Logs the user out everywhere. */
export async function resetPassword(token, password) {
  const hash = sha256(token);
  const { rows } = await adminPool.query(
    `SELECT id FROM admin_users WHERE password_reset_hash = $1 AND password_reset_expires_at > now() AND is_active`,
    [hash]
  );
  if (!rows[0]) throw new HttpError(400, INVALID);
  const problem = passwordProblem(password);
  if (problem) throw new HttpError(400, problem);

  const updated = await adminPool.query(
    `UPDATE admin_users
        SET password_hash = $3, session_version = session_version + 1,
            password_reset_hash = NULL, password_reset_expires_at = NULL
      WHERE id = $1 AND password_reset_hash = $2 AND password_reset_expires_at > now() AND is_active
      RETURNING name, email`,
    [rows[0].id, hash, await hashPassword(password)]
  );
  const user = updated.rows[0];
  if (!user) throw new HttpError(400, INVALID); // used by someone else a moment ago
  // Tell the account's owner, so a reset they didn't make doesn't go unnoticed.
  sendMail(changedEmail(user)).catch((err) => console.error('Could not send the "password changed" email:', err.message));
  return user;
}
