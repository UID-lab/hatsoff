// One form field per column kind (text, textarea, toggle, select, relation, image, link…).
import { useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { resolveUrl } from '../lib/api.js';
import MediaLibrary from './MediaLibrary.jsx';
import { Button, Modal } from './ui.jsx';

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[15px] text-slate-900 shadow-sm placeholder:text-slate-400 disabled:bg-slate-50 disabled:text-slate-500';

/** Site addresses offered as suggestions in link fields. */
let pagePathsPromise = null;
function usePagePaths() {
  const [paths, setPaths] = useState([]);
  useEffect(() => {
    pagePathsPromise ||= fetch('/api/pages')
      .then((r) => r.json())
      .then((pages) => pages.map((p) => (p.slug === 'home' ? '/' : `/${p.slug}`)))
      .catch(() => []);
    pagePathsPromise.then(setPaths);
  }, []);
  return paths;
}

function MediaPickerButton({ only, onPick, label }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
      >
        <Icon name={only === 'images' ? 'image' : 'file'} className="h-4 w-4" /> {label}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={only === 'images' ? 'Choose an image' : 'Choose a file'} wide>
        <MediaLibrary
          mode="picker"
          only={only}
          onPick={(path) => {
            onPick(path);
            setOpen(false);
          }}
        />
      </Modal>
    </>
  );
}

const isImagePath = (v) => /\.(jpe?g|png|webp|gif)$/i.test(String(v || ''));

const BULLET = /^\s*[-*•]\s+/;
const NUMBER = /^\s*\d{1,3}[.)]\s+/;
const ANY_LIST = /^\s*([-*•]|\d{1,3}[.)])\s+/;
const SAFE_LINK = /^(\/(?!\/)|https?:\/\/|mailto:|tel:)/i;

/** Pure text edits behind the toolbar buttons: (text, selectionStart, selectionEnd) → { text, start, end }. */
export const formatting = {
  /** **bold** or *italic*: wraps the selection, or unwraps it when it is already wrapped. */
  mark(v, s, e, mark, placeholder) {
    const before = v.slice(s - mark.length, s);
    const after = v.slice(e, e + mark.length);
    // An italic star must not be half of a bold "**".
    const single = mark.length === 1 ? v[s - 2] !== '*' && v[e + 1] !== '*' : true;
    if (before === mark && after === mark && single) {
      return { text: v.slice(0, s - mark.length) + v.slice(s, e) + v.slice(e + mark.length), start: s - mark.length, end: e - mark.length };
    }
    const inner = v.slice(s, e);
    if (inner.length > 2 * mark.length && inner.startsWith(mark) && inner.endsWith(mark)) {
      const plain = inner.slice(mark.length, -mark.length);
      return { text: v.slice(0, s) + plain + v.slice(e), start: s, end: s + plain.length };
    }
    const content = inner || placeholder;
    return { text: v.slice(0, s) + mark + content + mark + v.slice(e), start: s + mark.length, end: s + mark.length + content.length };
  },
  /** Turns the selected lines into a bulleted or numbered list, or back into plain lines. */
  list(v, s, e, numbered) {
    const from = v.lastIndexOf('\n', s - 1) + 1;
    let to = v.indexOf('\n', Math.max(e - (e > s && v[e - 1] === '\n' ? 1 : 0), s));
    if (to === -1) to = v.length;
    const lines = v.slice(from, to).split('\n');
    const already = numbered ? NUMBER : BULLET;
    const undo = lines.every((l) => !l.trim() || already.test(l));
    let n = 0;
    const out = lines.map((l) => {
      if (!l.trim()) return l;
      const plain = l.replace(ANY_LIST, '');
      if (undo) return plain;
      n += 1;
      return `${numbered ? `${n}.` : '-'} ${plain}`;
    });
    const block = out.join('\n');
    return { text: v.slice(0, from) + block + v.slice(to), start: from, end: from + block.length };
  },
  /** [text](address): the selection becomes the link text. */
  link(v, s, e, url) {
    const text = v.slice(s, e) || 'link text';
    return { text: `${v.slice(0, s)}[${text}](${url})${v.slice(e)}`, start: s + 1, end: s + 1 + text.length };
  },
};

function ToolButton({ icon, label, onClick, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="grid h-8 w-8 place-items-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-navy-950 disabled:opacity-40"
    >
      <Icon name={icon} className="h-[18px] w-[18px]" strokeWidth={2} />
    </button>
  );
}

/**
 * A text box with a formatting toolbar. format 'full': bold, italic, links and lists;
 * 'inline': bold, italic and links. What the buttons write is shown on the site by
 * client/src/components/RichText.jsx.
 */
function FormattedTextarea({ id, value, onChange, disabled, format, rows, describedBy, pagePaths }) {
  const ref = useRef(null);
  const [link, setLink] = useState(null); // { start, end, url, error } while the link box is open
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const key = mac ? '⌘' : 'Ctrl+';

  const apply = (result) => {
    onChange(result.text);
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(result.start, result.end);
    });
  };
  const edit = (fn) => {
    const ta = ref.current;
    if (ta) apply(fn(String(value ?? ''), ta.selectionStart, ta.selectionEnd));
  };
  const bold = () => edit((v, s, e) => formatting.mark(v, s, e, '**', 'bold text'));
  const italic = () => edit((v, s, e) => formatting.mark(v, s, e, '*', 'italic text'));
  const openLink = () => {
    const ta = ref.current;
    if (ta) setLink({ start: ta.selectionStart, end: ta.selectionEnd, url: '', error: null });
  };
  const insertLink = () => {
    const url = link.url.trim();
    if (!SAFE_LINK.test(url) || /\s/.test(url)) {
      setLink((l) => ({ ...l, error: 'Use a page of this site such as /contact-us, or a full address starting with https://, mailto: or tel:' }));
      return;
    }
    const { start, end } = link;
    setLink(null);
    apply(formatting.link(String(value ?? ''), start, end, url));
  };

  return (
    <div className={`overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm focus-within:border-lime-500 focus-within:ring-2 focus-within:ring-lime-500/40 ${disabled ? 'opacity-60' : ''}`}>
      <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 bg-slate-50 px-1.5 py-1">
        <ToolButton icon="bold" label={`Bold (${key}B)`} onClick={bold} disabled={disabled} />
        <ToolButton icon="italic" label={`Italic (${key}I)`} onClick={italic} disabled={disabled} />
        <ToolButton icon="link" label={`Link (${key}K)`} onClick={openLink} disabled={disabled} />
        {format === 'full' && (
          <>
            <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />
            <ToolButton icon="list" label="Bulleted list" onClick={() => edit((v, s, e) => formatting.list(v, s, e, false))} disabled={disabled} />
            <ToolButton icon="listNumber" label="Numbered list" onClick={() => edit((v, s, e) => formatting.list(v, s, e, true))} disabled={disabled} />
          </>
        )}
        <span className="ml-auto hidden pr-1.5 text-xs text-slate-500 sm:inline">
          {format === 'full' ? 'Leave a blank line for a new paragraph' : 'Shown on the site as formatted'}
        </span>
      </div>
      {link && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-sky-50 px-3 py-2">
          <label className="flex min-w-[14rem] flex-1 items-center gap-2 text-sm">
            <span className="shrink-0 font-semibold text-slate-700">Link to</span>
            <input
              autoFocus
              list={`${id}-links`}
              value={link.url}
              placeholder="/contact-us or https://…"
              onChange={(e) => setLink((l) => ({ ...l, url: e.target.value, error: null }))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  insertLink();
                }
                if (e.key === 'Escape') {
                  e.stopPropagation(); // closes only this box, not the editor
                  setLink(null);
                }
              }}
              className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm"
            />
          </label>
          <datalist id={`${id}-links`}>
            {pagePaths.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
          <Button size="sm" onClick={insertLink}>
            Insert link
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setLink(null)}>
            Cancel
          </Button>
          {link.error && (
            <p role="alert" className="w-full text-sm font-medium text-red-700">
              {link.error}
            </p>
          )}
        </div>
      )}
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        value={value ?? ''}
        disabled={disabled}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
          const k = e.key.toLowerCase();
          if (k === 'b') bold();
          else if (k === 'i') italic();
          else if (k === 'k') openLink();
          else return;
          e.preventDefault();
        }}
        className="block w-full resize-y border-0 px-3 py-2 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
      />
    </div>
  );
}

/** How to edit site_settings.value depends on the setting's key. */
export function settingKind(key) {
  if (/_enabled$/.test(key || '')) return 'switch';
  if (/(logo_url|image_url)$/.test(key || '')) return 'image';
  if (/_url$/.test(key || '')) return 'link';
  return 'textarea';
}

export function Field({ col, value, onChange, error, options = [], suggestions = [], disabled = false, kindOverride, format = null }) {
  const pagePaths = usePagePaths();
  const kind = kindOverride || col.kind;
  const id = `f-${col.name}`;
  const v = value ?? '';

  let control;
  switch (kind) {
    case 'boolean':
    case 'switch': {
      const on = kind === 'switch' ? v === 'true' : Boolean(value);
      control = (
        <button
          id={id}
          type="button"
          role="switch"
          aria-checked={on}
          disabled={disabled}
          onClick={() => onChange(kind === 'switch' ? String(!on) : !on)}
          className={`relative inline-flex h-7 w-12 items-center rounded-full transition ${on ? 'bg-lime-500' : 'bg-slate-300'}`}
        >
          <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${on ? 'translate-x-6' : 'translate-x-1'}`} />
          <span className="sr-only">{on ? 'On' : 'Off'}</span>
        </button>
      );
      break;
    }
    case 'number':
      control = (
        <input id={id} type="number" step="1" className={`${inputClass} max-w-[10rem]`} value={v} disabled={disabled} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} />
      );
      break;
    case 'select':
      control = (
        <select id={id} className={inputClass} value={v} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
          {(col.nullable || v === '') && <option value="">— none —</option>}
          {(col.choices || []).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      );
      break;
    case 'relation':
      control = (
        <select id={id} className={inputClass} value={v} disabled={disabled} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}>
          <option value="">{col.nullable ? '— none —' : '— choose —'}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
      break;
    case 'list':
      control = (
        <input
          id={id}
          className={inputClass}
          value={Array.isArray(value) ? value.join(', ') : v}
          disabled={disabled}
          placeholder="First, Second, Third"
          onChange={(e) => onChange(e.target.value)}
        />
      );
      break;
    case 'color':
      control = (
        <div className="flex items-center gap-2">
          <input type="color" aria-label={`${col.label} picker`} value={/^#[0-9a-f]{6}$/i.test(v) ? v : '#000000'} disabled={disabled} onChange={(e) => onChange(e.target.value)} className="h-10 w-14 cursor-pointer rounded border border-slate-300" />
          <input id={id} className={`${inputClass} max-w-[9rem] font-mono`} value={v} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
        </div>
      );
      break;
    case 'textarea': {
      const rows = Math.min(14, Math.max(3, Math.ceil(String(v).length / 70) + String(v).split('\n').length));
      control = format ? (
        <FormattedTextarea
          id={id}
          rows={rows}
          value={v}
          onChange={onChange}
          disabled={disabled}
          format={format}
          pagePaths={pagePaths}
          describedBy={col.help ? `${id}-help` : undefined}
        />
      ) : (
        <textarea id={id} rows={rows} className={inputClass} value={v} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
      );
      break;
    }
    case 'image':
      control = (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input id={id} className={inputClass} value={v} disabled={disabled} placeholder="/media/images/…" onChange={(e) => onChange(e.target.value)} />
            {!disabled && <MediaPickerButton only="images" label="Choose…" onPick={onChange} />}
          </div>
          {v && (
            <img src={resolveUrl(v)} alt="" className="max-h-40 rounded-lg border border-slate-200 bg-slate-50 object-contain" onError={(e) => (e.currentTarget.style.display = 'none')} onLoad={(e) => (e.currentTarget.style.display = '')} />
          )}
        </div>
      );
      break;
    case 'link':
      control = (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input id={id} list={`${id}-pages`} className={inputClass} value={v} disabled={disabled} placeholder="/page, /media/pdf/file.pdf or https://…" onChange={(e) => onChange(e.target.value)} />
            {!disabled && <MediaPickerButton only="all" label="File…" onPick={onChange} />}
          </div>
          <datalist id={`${id}-pages`}>
            {pagePaths.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
          {isImagePath(v) && <img src={resolveUrl(v)} alt="" className="max-h-24 rounded border border-slate-200" />}
        </div>
      );
      break;
    default:
      control = (
        <>
          <input id={id} list={suggestions.length ? `${id}-list` : undefined} className={inputClass} value={v} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
          {suggestions.length > 0 && (
            <datalist id={`${id}-list`}>
              {suggestions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          )}
        </>
      );
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex items-center gap-1 text-sm font-semibold text-slate-800">
        {col.label}
        {col.required && <span className="text-red-600" aria-hidden="true">*</span>}
      </label>
      {control}
      {col.help && (
        <p id={`${id}-help`} className="mt-1 text-xs leading-relaxed text-slate-500">
          {col.help}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-1 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
