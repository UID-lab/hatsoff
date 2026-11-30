import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { adminApi, fieldErrors } from './api.js';
import { Field, settingKind } from './fields.jsx';
import { pagePath, rowTitle, timeAgo } from './format.js';
import PreviewPane from './PreviewPane.jsx';
import { Badge, Button, ErrorBox, Modal, useConfirm } from './ui.jsx';

// Which fields each block type uses (PROJECT_GUIDE.md § 5.5). Others are hidden unless asked for.
const SECTION_FIELDS = {
  text: ['heading', 'subheading', 'body'],
  list: ['heading', 'subheading', 'body'],
  table: ['heading', 'subheading', 'column_headers'],
  image: ['heading', 'subheading', 'image_url', 'image_alt', 'body', 'link_url'],
  link: ['heading', 'subheading', 'body', 'link_url', 'link_label'],
  map: ['heading', 'subheading', 'link_url', 'link_label'],
  gallery: ['heading', 'subheading'],
  video: ['heading', 'subheading', 'link_url', 'link_label', 'image_url', 'body'],
  contact: ['heading', 'subheading'],
  sitemap: ['heading', 'subheading'],
  hero: ['subheading', 'heading', 'body', 'image_url', 'image_alt', 'link_url', 'link_label'],
  stats: ['heading'],
  highlights: ['heading', 'subheading'],
  split: ['heading', 'subheading', 'body', 'image_url', 'image_alt', 'link_url', 'link_label'],
  cards: ['heading', 'subheading'],
  cta: ['heading', 'body', 'image_url', 'image_alt', 'link_url', 'link_label'],
};
const ALWAYS = ['page_id', 'section_type', 'column_position', 'sort_order', 'is_active'];
const ITEM_HINTS = {
  list: 'Items: one bullet each (Text).',
  table: 'Items: one row each — Text, Second column, Third column.',
  gallery: 'Items: one photo each — Image, Image description, Text = caption.',
  stats: 'Items: one figure each — Text = the figure, Second column = its caption.',
  cards: 'Items: one card each — Text = title, Second column = description, Link, Image.',
  hero: 'Items (optional): extra buttons — Text = label, Link.',
};

// Blocks that show their text as one paragraph: bold, italic and links, but no lists.
const INLINE_BODY = new Set(['hero', 'cta', 'image', 'video']);

/** Which page the preview opens on for a row of this table. */
function previewPath(table, values, options) {
  const slugOf = (column, id) => (options[column] || []).find((o) => String(o.value) === String(id))?.slug;
  const valid = (slug) => typeof slug === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug);
  if (table === 'pages') return valid(values.slug) ? pagePath(values.slug) : '/';
  if (table === 'page_sections') return slugOf('page_id', values.page_id) ? pagePath(slugOf('page_id', values.page_id)) : '/';
  if (table === 'section_items') return slugOf('section_id', values.section_id) ? pagePath(slugOf('section_id', values.section_id)) : '/';
  if (table === 'contact_details') return '/contact-us';
  return '/';
}

const CASCADE = {
  pages: 'This also deletes all sections on this page and their items.',
  page_sections: 'This also deletes all items in this section.',
  nav_links: 'This also deletes any dropdown links under it.',
};

/** Side panel to create or edit one row. */
export default function RowEditor({ meta, row, defaults = {}, options = {}, suggestions = {}, onClose, onSaved, onDeleted }) {
  const confirm = useConfirm();
  const isNew = !row;
  const initial = useMemo(() => {
    if (row) return { ...row };
    const v = {};
    for (const c of meta.columns) if (!c.readOnly) v[c.name] = c.default ?? (c.kind === 'boolean' ? false : '');
    return { ...v, ...defaults };
  }, [row, meta, defaults]);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [preview, setPreview] = useState(false);

  const set = (name) => (v) => {
    setValues((s) => ({ ...s, [name]: v }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  };

  const sectionType = meta.name === 'page_sections' ? values.section_type : null;
  const visible = meta.columns.filter((c) => {
    if (c.readOnly) return false;
    if (!sectionType || showAll || ALWAYS.includes(c.name)) return true;
    return (SECTION_FIELDS[sectionType] || []).includes(c.name);
  });
  const hiddenCount = meta.columns.filter((c) => !c.readOnly).length - visible.length;
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);

  // What a save would send: new rows send every field; existing rows only what changed
  // (so other people's edits to other fields aren't overwritten).
  function changes() {
    const payload = {};
    for (const c of meta.columns) {
      if (c.readOnly) continue;
      const now = values[c.name];
      if (isNew ? now !== '' && now !== undefined : JSON.stringify(now ?? null) !== JSON.stringify(initial[c.name] ?? null)) {
        payload[c.name] = now;
      }
    }
    return payload;
  }

  const formatFor = (c) =>
    meta.name === 'page_sections' && c.name === 'body' ? (INLINE_BODY.has(values.section_type) ? 'inline' : 'full') : c.format;

  // Closing with unsaved edits (Escape, ×, Cancel, clicking outside) asks first.
  async function requestClose() {
    if (busy) return;
    if (
      dirty &&
      !(await confirm({
        title: 'Discard your changes?',
        message: 'You have changes that are not saved yet. Close without saving them?',
        confirmLabel: 'Discard changes',
        danger: true,
      }))
    ) {
      return;
    }
    onClose();
  }

  async function save() {
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const payload = changes();
      if (!isNew && !Object.keys(payload).length) {
        onClose();
        return;
      }
      const path = `/tables/${meta.name}/rows`;
      const saved = isNew
        ? await adminApi.post(path, payload)
        : await adminApi.put(`${path}/${encodeURIComponent(row[meta.pk])}`, payload);
      onSaved(saved, { created: isNew });
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const ok = await confirm({
      title: `Delete “${rowTitle(meta, row)}”?`,
      message: `${CASCADE[meta.name] ? `${CASCADE[meta.name]} ` : ''}You can undo it afterwards from the message that appears, or from Change history. To hide it from the site without deleting it, switch off "Visible on the site" instead.`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await adminApi.del(`/tables/${meta.name}/rows/${encodeURIComponent(row[meta.pk])}`);
      onDeleted({ txid: res.txid, title: rowTitle(meta, row) });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      side
      onClose={requestClose}
      aside={
        preview ? (
          <PreviewPane
            draft={{ table: meta.name, id: isNew ? null : row[meta.pk], values: changes() }}
            path={previewPath(meta.name, values, options)}
            onClose={() => setPreview(false)}
          />
        ) : null
      }
      title={isNew ? `New: ${meta.label.replace(/s$/, '').toLowerCase()}` : rowTitle(meta, row)}
      footer={
        <>
          {!isNew && (
            <Button variant="danger" className="mr-auto" onClick={remove} disabled={busy}>
              <Icon name="trash" className="h-4 w-4" /> Delete
            </Button>
          )}
          <Button variant="secondary" onClick={() => setPreview((p) => !p)} aria-pressed={preview} title="See the page with this change before saving">
            <Icon name="eye" className="h-4 w-4" /> {preview ? 'Hide preview' : 'Preview'}
          </Button>
          <Button variant="secondary" onClick={requestClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="accent" onClick={save} busy={busy}>
            {isNew ? 'Create' : 'Save changes'}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="space-y-5"
      >
        {!isNew && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Badge tone="slate">
              {meta.pk === 'id' ? `ID ${row.id}` : row[meta.pk]}
            </Badge>
            {row.updated_at && <span>Last changed {timeAgo(row.updated_at)}</span>}
            <Link
              to={`/admin/history?table=${meta.name}&rowKey=${encodeURIComponent(row[meta.pk])}`}
              className="inline-flex items-center gap-1 font-semibold text-navy-600 hover:underline"
            >
              <Icon name="clock" className="h-3.5 w-3.5" /> History of this row
            </Link>
          </div>
        )}

        {error && !Object.keys(errors).length && <ErrorBox error={error} />}

        {sectionType && ITEM_HINTS[sectionType] && (
          <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">{ITEM_HINTS[sectionType]}</p>
        )}

        {visible.map((c) => (
          <Field
            key={c.name}
            col={c}
            value={values[c.name]}
            onChange={set(c.name)}
            error={errors[c.name]}
            options={options[c.name] || []}
            suggestions={suggestions[c.name] || []}
            disabled={meta.name === 'site_settings' && c.name === 'key' && !isNew}
            kindOverride={meta.name === 'site_settings' && c.name === 'value' ? settingKind(values.key) : undefined}
            format={formatFor(c)}
          />
        ))}

        {sectionType && hiddenCount > 0 && (
          <button type="button" onClick={() => setShowAll(true)} className="text-sm font-semibold text-navy-600 hover:underline">
            Show {hiddenCount} more field{hiddenCount === 1 ? '' : 's'} (not used by a “{sectionType}” block)
          </button>
        )}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}
