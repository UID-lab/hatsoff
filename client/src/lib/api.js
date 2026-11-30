import { inPreview, previewGet } from './preview.js';

const BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function apiGet(path, { signal } = {}) {
  // In the admin portal's preview frame the content comes from the portal (see preview.js).
  if (inPreview) {
    try {
      return await previewGet(path);
    } catch (err) {
      throw new ApiError(err.status || 0, err.message);
    }
  }
  let res;
  try {
    res = await fetch(`${BASE}/api${path}`, { signal, headers: { Accept: 'application/json' } });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError(0, 'Could not reach the server. Please check your connection.');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, body?.error?.message || `Request failed (${res.status})`);
  return body;
}

/** Turn a stored path ('/media/pdf/My File.pdf') into a safe URL. */
export function resolveUrl(url) {
  if (!url) return url;
  if (url.startsWith('/media/')) return BASE + encodeURI(url);
  return url;
}

/**
 * Only allow link targets that are safe to put in an href: site paths, in-page anchors,
 * http(s), mailto: and tel:. Anything else (javascript:, data:, …) is dropped.
 */
export function safeHref(url) {
  if (typeof url !== 'string') return null;
  const u = url.trim();
  if (/^(\/(?!\/)|#|https?:\/\/|mailto:|tel:)/i.test(u)) return u;
  return null;
}

/** Only https URLs may be embedded in an iframe (maps). */
export function safeEmbedUrl(url) {
  return typeof url === 'string' && /^https:\/\//i.test(url.trim()) ? url.trim() : null;
}

/** True for links handled by the React router (site pages, not files or other sites). */
export function isInternalRoute(url) {
  return typeof url === 'string' && url.startsWith('/') && !url.startsWith('/media/') && !url.startsWith('//');
}
