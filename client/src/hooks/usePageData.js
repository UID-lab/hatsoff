import { createContext, useContext } from 'react';

/** Extra data loaded with a page (e.g. home_highlights) for sections that need it. */
export const PageDataContext = createContext({});
export const usePageData = () => useContext(PageDataContext);
