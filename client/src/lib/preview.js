// Preview mode. The admin portal shows a page of this site in an <iframe> with "?preview" in
// the address, while someone edits it. In that frame the content doesn't come from the API
// but from the portal (through postMessage), with the unsaved changes applied by the server
// in a transaction that is rolled back. Only the site's own pages can do this: messages from
// any other origin are ignored, and the server only lets the site frame itself.

function detect() {
  try {
    return (
      window.parent !== window &&
      window.parent.location.origin === window.location.origin && // throws for other origins
      new URLSearchParams(window.location.search).has('preview')
    );
  } catch {
    return false;
  }
}

/** True inside the admin portal's preview frame (decided once, when the page loads). */
export const inPreview = typeof window !== 'undefined' && detect();

const pending = new Map();
const listeners = new Set();
let nextId = 1;

if (inPreview) {
  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin || event.source !== window.parent) return;
    const msg = event.data || {};
    if (msg.type === 'hatsoff-preview:response' && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(Object.assign(new Error(msg.error.message), { status: msg.error.status }));
      else resolve(msg.data);
    }
    if (msg.type === 'hatsoff-preview:refresh') listeners.forEach((fn) => fn());
  });
  window.parent.postMessage({ type: 'hatsoff-preview:ready', path: window.location.pathname }, window.location.origin);
}

/** Asks the portal for what GET /api<path> would return with the unsaved changes. */
export function previewGet(path) {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    window.parent.postMessage({ type: 'hatsoff-preview:request', id, path }, window.location.origin);
  });
}

/** Calls fn whenever the portal says the unsaved changes have changed. */
export function onPreviewRefresh(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Tells the portal which page the frame shows now (after clicking a link inside it). */
export function reportPreviewPath(path) {
  if (inPreview) window.parent.postMessage({ type: 'hatsoff-preview:navigated', path }, window.location.origin);
}
