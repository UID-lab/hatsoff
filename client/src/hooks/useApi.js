import { useEffect, useState } from 'react';
import { apiGet } from '../lib/api.js';
import { inPreview, onPreviewRefresh } from '../lib/preview.js';

/**
 * Fetch JSON from the API; re-fetches when `path` changes. Pass null to skip.
 * Returns { data, error, loading } for the *current* path only, so a page never
 * renders with stale or missing data while a new request is in flight.
 */
export function useApi(path) {
  const [state, setState] = useState({ path: null, data: null, error: null });
  // In the admin portal's preview, unsaved edits arrive as "refresh": load again, keeping the
  // current content on screen meanwhile.
  const [version, setVersion] = useState(0);
  useEffect(() => (inPreview ? onPreviewRefresh(() => setVersion((v) => v + 1)) : undefined), []);

  useEffect(() => {
    if (!path) return undefined;
    const controller = new AbortController();
    let current = true;
    apiGet(path, { signal: controller.signal })
      .then((data) => current && setState({ path, data, error: null }))
      .catch((error) => {
        if (current && error.name !== 'AbortError') setState({ path, data: null, error });
      });
    return () => {
      current = false;
      controller.abort();
    };
  }, [path, version]);

  if (!path) return { data: null, error: null, loading: false };
  if (state.path !== path) return { data: null, error: null, loading: true };
  return { data: state.data, error: state.error, loading: false };
}
