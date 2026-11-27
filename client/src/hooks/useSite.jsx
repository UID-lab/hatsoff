import { createContext, useContext } from 'react';
import { useApi } from './useApi.js';

const SiteContext = createContext(null);

/** Loads settings, menus, contact details and news once for the whole app. */
export function SiteProvider({ children }) {
  const site = useApi('/site');
  return <SiteContext.Provider value={site}>{children}</SiteContext.Provider>;
}

export function useSite() {
  return useContext(SiteContext);
}
