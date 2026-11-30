// Talking to /api/admin. Every request carries the X-Hatsoff-Admin header the server
// requires for changes; the session itself is an HttpOnly cookie the browser sends.

export class AdminError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details || [];
  }
}

let onUnauthorized = () => {};
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

async function request(path, { method = 'GET', body, form } = {}) {
  const headers = { 'X-Hatsoff-Admin': '1', Accept: 'application/json' };
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(`/api/admin${path}`, { method, headers, body: payload, credentials: 'same-origin' });
  } catch {
    throw new AdminError(0, 'Could not reach the server. Check your connection and try again.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new AdminError(res.status, data?.error?.message || `Request failed (${res.status})`, data?.error?.details);
    if (res.status === 401 && path !== '/login' && path !== '/me') onUnauthorized();
    throw err;
  }
  return data;
}

export const adminApi = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body: body ?? {} }),
  put: (path, body) => request(path, { method: 'PUT', body }),
  del: (path) => request(path, { method: 'DELETE' }),
  upload: (file) => {
    const form = new FormData();
    form.append('file', file);
    return request('/media', { method: 'POST', form });
  },
};

/** Field-level messages from a 400 response, as { column: message }. */
export function fieldErrors(err) {
  const out = {};
  for (const d of err?.details || []) if (d.field && !out[d.field]) out[d.field] = d.message;
  return out;
}
