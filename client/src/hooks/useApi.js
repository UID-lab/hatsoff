import { useEffect, useState } from 'react';
import { apiGet } from '../lib/api.js';

/**
 * Fetch JSON from the API; re-fetches when `path` changes. Pass null to skip.
 * Returns { data, error, loading } for the *current* path only, so a page never
 * renders with stale or missing data while a new request is in flight.
 */
export function useApi(path) {
  const [state, setState] = useState({ path: null, data: null, error: null });

  useEffect(() => {
    if (!path) return undefined;
    const controller = new AbortController();
    apiGet(path, { signal: controller.signal })
      .then((data) => setState({ path, data, error: null }))
      .catch((error) => {
        if (error.name !== 'AbortError') setState({ path, data: null, error });
      });
    return () => controller.abort();
  }, [path]);

  if (!path) return { data: null, error: null, loading: false };
  if (state.path !== path) return { data: null, error: null, loading: true };
  return { data: state.data, error: state.error, loading: false };
}
