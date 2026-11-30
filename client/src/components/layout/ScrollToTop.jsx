import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { reportPreviewPath } from '../../lib/preview.js';

export default function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
    reportPreviewPath(pathname); // inside the admin portal's preview: which page is shown
  }, [pathname]);
  return null;
}
