// Admin login tokens: standard JSON Web Tokens (RFC 7519), signed with HS256.
//
// The admin portal keeps its token in an HttpOnly cookie (JavaScript can't read it).
// API tools (Swagger, Postman, scripts) can get one from POST /api/admin/token and send
// it as "Authorization: Bearer <token>" instead.
//
// Claims: sub = user id, sv = the user's session_version (raising it in the database
// ends every token issued before), iat/exp = issued/expires, iss/aud = this site.
import crypto from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { config } from '../config.js';

export const COOKIE = 'hatsoff_admin';
export const SESSION_HOURS = 12;
const ISSUER = 'hatsoff-website';
const AUDIENCE = 'hatsoff-admin';

// On staging/production JWT_SECRET must be set, otherwise the portal is switched off.
// Development without one derives a secret from DATABASE_URL, so that restarts of the
// dev server (node --watch) don't log you out.
const secret =
  config.JWT_SECRET ||
  (config.NODE_ENV === 'production' ? '' : crypto.createHash('sha256').update(`hatsoff-dev-jwt:${config.DATABASE_URL}`).digest('hex'));
export const sessionsEnabled = Boolean(secret);
const key = new TextEncoder().encode(secret);

/** A signed JWT for this user, valid for SESSION_HOURS (expiresAt, in epoch seconds, is for tests). */
export function createToken(user, { expiresAt } = {}) {
  return new SignJWT({ sv: user.session_version })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(String(user.id))
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(expiresAt ?? `${SESSION_HOURS}h`)
    .sign(key);
}

/** The token's user id and session version if it is genuine and unexpired, otherwise null.
 *  Only HS256 is accepted (no "alg": "none", no algorithm switching). */
export async function readToken(token) {
  if (!sessionsEnabled || typeof token !== 'string' || !token || token.length > 2048) return null;
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'], issuer: ISSUER, audience: AUDIENCE });
    const uid = Number(payload.sub);
    return Number.isInteger(uid) && Number.isInteger(payload.sv) ? { uid, sv: payload.sv, exp: payload.exp } : null;
  } catch {
    return null;
  }
}

// ---- Chat assistant ----
// A visitor who left their email and phone in the chat gets a token for their questions,
// so they aren't asked again (it's kept in their browser for CHAT_DAYS). Same key, but a
// different audience: a chat token is never accepted by the admin portal, nor the reverse.
const CHAT_AUDIENCE = 'hatsoff-chat';
export const CHAT_DAYS = 30;

export function createChatToken(leadId) {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(String(leadId))
    .setIssuer(ISSUER)
    .setAudience(CHAT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${CHAT_DAYS}d`)
    .sign(key);
}

/** The chat visitor (lead) id in a genuine, unexpired chat token, otherwise null. */
export async function readChatToken(token) {
  if (!sessionsEnabled || typeof token !== 'string' || !token || token.length > 2048) return null;
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'], issuer: ISSUER, audience: CHAT_AUDIENCE });
    const id = Number(payload.sub);
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

/** The token from an "Authorization: Bearer …" header, or null. Other schemes (e.g. the
 *  Basic login a proxy may add on staging) are ignored. */
export function bearerToken(req) {
  const match = /^Bearer\s+(\S+)$/i.exec(req.get('authorization') || '');
  return match ? match[1] : null;
}

export function readCookie(req, name) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function cookieOptions(req) {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: req.secure || config.SITE_URL.startsWith('https://'),
    path: '/api/admin',
    maxAge: SESSION_HOURS * 3600_000,
  };
}
