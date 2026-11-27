import { useEffect } from 'react';

export function useDocumentMeta(title, siteName, description) {
  useEffect(() => {
    if (!siteName && !title) return;
    document.title = title && title !== 'Home' ? `${title} | ${siteName || ''}` : siteName || title;
    if (description) {
      document.querySelector('meta[name="description"]')?.setAttribute('content', description);
    }
  }, [title, siteName, description]);
}
