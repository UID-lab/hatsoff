export function timeAgo(value) {
  if (!value) return '—';
  const date = new Date(value);
  const s = Math.round((Date.now() - date.getTime()) / 1000);
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)} d ago`;
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export const fullDate = (value) => (value ? new Date(value).toLocaleString() : '');

export function fileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const truncate = (text, n = 90) => {
  const s = String(text ?? '');
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
};

/** Best human title for a row, from the table's titleColumns. */
export function rowTitle(meta, row) {
  for (const c of meta.titleColumns || []) {
    if (row[c] !== null && row[c] !== undefined && String(row[c]).trim() !== '') return String(row[c]);
  }
  return `#${row[meta.pk]}`;
}

/** Public web address of a page row ('home' → '/'). */
export const pagePath = (slug) => (slug === 'home' ? '/' : `/${slug}`);
