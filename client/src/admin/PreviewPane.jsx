import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { adminApi } from './api.js';
import { pagePath } from './format.js';
import { Badge } from './ui.jsx';

const DEVICES = [
  { key: 'desktop', label: 'Desktop', icon: 'monitor', width: 1280 },
  { key: 'tablet', label: 'Tablet', icon: 'tablet', width: 820 },
  { key: 'phone', label: 'Phone', icon: 'smartphone', width: 390 },
];

/**
 * The website as it will look with an unsaved change: the real page in a frame whose content
 * comes from POST /api/admin/preview (the server applies the change, reads the page, and
 * rolls the change back). See also client/src/lib/preview.js, the frame's side.
 *
 * draft: { table, id, values } — what would be saved.
 */
export default function PreviewPane({ draft, path, onClose }) {
  const frameRef = useRef(null);
  const boxRef = useRef(null);
  const draftRef = useRef(draft);
  const [src, setSrc] = useState(`${path}?preview=1`);
  const [shown, setShown] = useState(path);
  const [device, setDevice] = useState('desktop');
  const [problem, setProblem] = useState(null);
  const [pages, setPages] = useState([]);
  const [box, setBox] = useState({ width: 0, height: 0 });

  useEffect(() => {
    fetch('/api/pages')
      .then((r) => r.json())
      .then((list) => Array.isArray(list) && setPages(list))
      .catch(() => {});
  }, []);

  // The frame asks for content; answer with the draft applied.
  useEffect(() => {
    const onMessage = async (event) => {
      const frame = frameRef.current;
      if (!frame || event.source !== frame.contentWindow || event.origin !== window.location.origin) return;
      const msg = event.data || {};
      if (msg.type === 'hatsoff-preview:navigated' && typeof msg.path === 'string') setShown(msg.path);
      if (msg.type !== 'hatsoff-preview:request') return;
      const reply = (payload) => frame.contentWindow?.postMessage({ type: 'hatsoff-preview:response', id: msg.id, ...payload }, window.location.origin);
      try {
        const data = await adminApi.post('/preview', { path: msg.path, ...draftRef.current });
        setProblem(null);
        reply({ data });
      } catch (err) {
        setProblem(err.message);
        reply({ error: { status: err.status, message: err.message } });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // After each pause in typing, the frame loads its content again (keeping its scroll position).
  const draftKey = JSON.stringify(draft);
  useEffect(() => {
    draftRef.current = draft;
    const timer = setTimeout(() => {
      frameRef.current?.contentWindow?.postMessage({ type: 'hatsoff-preview:refresh' }, window.location.origin);
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  // Wide layouts are drawn at their real width and scaled down to fit the panel.
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(([entry]) => setBox({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const width = DEVICES.find((d) => d.key === device).width;
  const scale = box.width ? Math.min(1, (box.width - 32) / width) : 1;

  const options = pages.map((p) => [pagePath(p.slug), `${p.title} (${pagePath(p.slug)})`]);
  if (!options.some(([value]) => value === shown)) options.unshift([shown, shown]);

  return (
    <section aria-label="Preview of the website" className="flex h-full flex-col bg-slate-200">
      <header className="flex flex-wrap items-center gap-2 border-b border-slate-300 bg-white px-4 py-2.5">
        <span className="inline-flex items-center gap-2 font-display text-lg font-bold text-navy-950">
          <Icon name="eye" className="h-5 w-5" /> Preview
        </span>
        <Badge tone="amber">Not saved yet</Badge>
        <label className="flex min-w-0 items-center gap-2 text-sm">
          <span className="sr-only">Page shown</span>
          <select
            value={shown}
            onChange={(e) => {
              setShown(e.target.value);
              setSrc(`${e.target.value}?preview=1`);
            }}
            className="min-w-0 max-w-[15rem] rounded-lg border border-slate-300 bg-white py-1.5 pl-2 pr-7 text-sm"
          >
            {options.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div role="group" aria-label="Screen size" className="ml-auto flex rounded-lg bg-slate-100 p-1">
          {DEVICES.map((d) => (
            <button
              key={d.key}
              type="button"
              aria-pressed={device === d.key}
              title={`${d.label} (${d.width} px)`}
              onClick={() => setDevice(d.key)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-semibold ${device === d.key ? 'bg-white text-navy-950 shadow-sm' : 'text-slate-600'}`}
            >
              <Icon name={d.icon} className="h-4 w-4" />
              <span className="hidden 2xl:inline">{d.label}</span>
              <span className="sr-only 2xl:hidden">{d.label}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
        >
          <Icon name="close" className="h-4 w-4" strokeWidth={2} />
          <span className="lg:hidden">Back to editing</span>
          <span className="hidden lg:inline">Close preview</span>
        </button>
      </header>
      {problem && (
        <p role="alert" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
          This change can't be shown yet: {problem}
        </p>
      )}
      <div ref={boxRef} className="relative flex-1 overflow-hidden">
        <div
          className="absolute top-4 origin-top-left"
          style={{ width, height: (box.height - 16) / scale, left: Math.max(16, (box.width - width * scale) / 2), transform: `scale(${scale})` }}
        >
          <iframe ref={frameRef} src={src} title="Preview of the page with your changes" className="h-full w-full rounded-t-lg border-0 bg-white shadow-xl" />
        </div>
      </div>
    </section>
  );
}
