// Talking to /api/chat, and what the chat remembers in this browser.
//   localStorage   the visitor's chat token and email (so they aren't asked again; 30 days)
//   sessionStorage this conversation (it survives reloading a page, not closing the browser)
// Both can be unavailable (private windows, blocked storage): the chat then still works,
// it just forgets.
import { ApiError } from '../../lib/api.js';

const BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const VISITOR_KEY = 'hatsoff-chat-visitor';
const LOG_KEY = 'hatsoff-chat-log';

async function call(method, path, body) {
  let res;
  try {
    res = await fetch(`${BASE}/api/chat${path}`, {
      method,
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "I couldn't reach our server. Please check your connection and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error?.message || 'Something went wrong. Please try again.');
  return data;
}

export const getSuggestions = () => call('GET', '/suggestions');
export const saveDetails = (details) => call('POST', '/leads', details);
export const ask = (token, question, slug) => call('POST', '/ask', { token, question, ...(slug ? { slug } : {}) });

function read(storage, key) {
  try {
    return JSON.parse(storage.getItem(key) || 'null');
  } catch {
    return null;
  }
}
function write(storage, key, value) {
  try {
    if (value == null) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable: nothing is remembered */
  }
}

/** { token, email, expires } of a visitor who already left their details, or null. */
export function loadVisitor() {
  const v = typeof window === 'undefined' ? null : read(window.localStorage, VISITOR_KEY);
  return v && v.token && v.expires > Date.now() ? v : null;
}
export function saveVisitor(token, email, days) {
  write(window.localStorage, VISITOR_KEY, { token, email, expires: Date.now() + days * 86_400_000 });
}
export function forgetVisitor() {
  write(window.localStorage, VISITOR_KEY, null);
}

export function loadLog() {
  return typeof window === 'undefined' ? null : read(window.sessionStorage, LOG_KEY);
}
export function saveLog(log) {
  write(window.sessionStorage, LOG_KEY, log);
}
