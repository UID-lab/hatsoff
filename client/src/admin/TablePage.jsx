import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import Icon from '../components/Icon.jsx';
import { adminApi } from './api.js';
import { useAuth } from './AuthContext.jsx';
import { pagePath, rowTitle, timeAgo, truncate } from './format.js';
import RowEditor from './RowEditor.jsx';
import { Badge, Button, ErrorBox, Loading, useToast } from './ui.jsx';

/** A list row that can be dragged by its handle (mouse, touch, or keyboard: Space, arrows, Space). */
function SortableRow({ id, title, className, children }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`${className} ${isDragging ? 'relative z-10 bg-white shadow-lift ring-2 ring-lime-400' : ''}`}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Move “${title}”`}
        title="Drag to change the order"
        className="-ml-2 grid h-9 w-7 shrink-0 cursor-grab touch-none place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing"
      >
        <Icon name="grip" className="h-5 w-5" />
      </button>
      {children}
    </li>
  );
}

/** List, filter, add, edit, delete and reorder the rows of one content table. */
export default function TablePage() {
  const { table } = useParams();
  const { tableMap, tables } = useAuth();
  const meta = tableMap[table];
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState(() => params.get('q') || '');
  const [editing, setEditing] = useState(null); // { row } | { row: null } for new
  const [order, setOrder] = useState(null); // ids in their new order while a reorder is saved
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await adminApi.get(`/tables/${table}/rows`));
    } catch (err) {
      setError(err);
    }
  }, [table]);

  useEffect(() => {
    setData(null);
    setSearch('');
    setEditing(null);
    load();
  }, [load]);

  const filters = meta?.filters || [];
  const active = Object.fromEntries(filters.filter((f) => params.get(f) !== null).map((f) => [f, params.get(f)]));

  const optionLabel = useCallback(
    (column, value) => (data?.options?.[column] || []).find((o) => String(o.value) === String(value))?.label,
    [data]
  );

  // Distinct values for free-text filters/suggestions (e.g. menu names).
  const distinct = useCallback((column) => [...new Set((data?.rows || []).map((r) => r[column]).filter(Boolean))].sort(), [data]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.rows.filter((r) => {
      for (const [f, v] of Object.entries(active)) {
        if (v === '' ? r[f] !== null : String(r[f]) !== v) return false;
      }
      if (!q) return true;
      return Object.values(r).some((x) => x !== null && String(x).toLowerCase().includes(q));
    });
  }, [data, search, active]);

  const rows = useMemo(() => {
    if (!order) return filtered;
    const byId = new Map(filtered.map((r) => [r.id, r]));
    return order.map((id) => byId.get(id)).filter(Boolean);
  }, [filtered, order]);

  // Drag and drop works when the list shows one whole group, e.g. every section of one page.
  const canSort = useMemo(() => {
    if (!meta?.sortable || !data || search.trim() || filtered.length < 2) return false;
    const key = (r) => JSON.stringify(meta.orderGroup.map((g) => r[g] ?? null));
    const first = key(filtered[0]);
    return filtered.every((r) => key(r) === first) && data.rows.filter((r) => key(r) === first).length === filtered.length;
  }, [meta, data, search, filtered]);

  if (!tables) return <Loading />;
  if (!meta) return <ErrorBox error={{ message: `Unknown table "${table}"` }} />;

  const columnByName = Object.fromEntries(meta.columns.map((c) => [c.name, c]));
  const display = (column, value) => {
    if (value === null || value === undefined || value === '') return '—';
    const col = columnByName[column];
    if (col?.kind === 'relation') return optionLabel(column, value) || `#${value}`;
    if (col?.kind === 'boolean') return value ? 'Yes' : 'No';
    if (Array.isArray(value)) return value.join(', ');
    return truncate(value, 60);
  };

  function newRowDefaults() {
    const d = {};
    for (const [f, v] of Object.entries(active)) if (v !== '') d[f] = columnByName[f]?.kind === 'relation' ? Number(v) : v;
    if (columnByName.sort_order) d.sort_order = (Math.max(0, ...filtered.map((r) => Number(r.sort_order) || 0)) || 0) + 10;
    if (columnByName.is_active) d.is_active = true;
    return d;
  }

  function setFilter(name, value) {
    const next = new URLSearchParams(params);
    if (value === undefined) next.delete(name);
    else next.set(name, value);
    setParams(next, { replace: true });
  }

  const viewUrl = (r) => {
    if (table === 'pages') return pagePath(r.slug);
    if (table === 'page_sections') {
      const page = (data?.options?.page_id || []).find((o) => o.value === r.page_id);
      return page?.slug ? pagePath(page.slug) : null;
    }
    return null;
  };

  const titleOf = (id) => truncate(rowTitle(meta, rows.find((r) => r.id === id) || { id }), 60);

  async function saveOrder({ active: dragged, over }) {
    if (!over || dragged.id === over.id) return;
    const ids = rows.map((r) => r.id);
    const next = arrayMove(ids, ids.indexOf(dragged.id), ids.indexOf(over.id));
    setOrder(next);
    try {
      const res = await adminApi.post(`/tables/${table}/reorder`, { ids: next });
      await load();
      toast({
        message: "New order saved. It's live on the site.",
        duration: 10000,
        action: res.changed
          ? {
              label: 'Undo',
              onClick: async () => {
                try {
                  await adminApi.post(`/history/transactions/${res.txid}/undo`);
                  toast({ message: 'Order put back' });
                  await load();
                } catch (err) {
                  toast({ message: err.message, tone: 'error' });
                }
              },
            }
          : undefined,
      });
    } catch (err) {
      toast({ message: err.message, tone: 'error', duration: 10000 });
      await load();
    } finally {
      setOrder(null);
    }
  }

  // Read out by screen readers while dragging with the keyboard.
  const position = (id) => `position ${rows.findIndex((r) => r.id === id) + 1} of ${rows.length}`;
  const accessibility = {
    screenReaderInstructions: {
      draggable: 'To change the order, press Space to pick this row up, use the up and down arrow keys to move it, then press Space to drop it, or Escape to cancel.',
    },
    announcements: {
      onDragStart: ({ active: a }) => `Picked up ${titleOf(a.id)}, ${position(a.id)}.`,
      onDragOver: ({ active: a, over }) => (over ? `${titleOf(a.id)} moved to ${position(over.id)}.` : `${titleOf(a.id)} is not over the list.`),
      onDragEnd: ({ active: a, over }) => (over ? `${titleOf(a.id)} dropped at ${position(over.id)}. Saving the new order.` : `${titleOf(a.id)} dropped.`),
      onDragCancel: ({ active: a }) => `Moving ${titleOf(a.id)} was cancelled.`,
    },
  };

  const rowClass = (r) => `group flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-slate-50 ${r.is_active === false ? 'bg-slate-50/70' : ''}`;
  const rowContent = (r) => {
    const url = viewUrl(r);
    return (
      <>
        <button type="button" onClick={() => setEditing({ row: r })} className="min-w-[14rem] flex-1 text-left">
          <span className="flex items-center gap-2">
            <span className={`truncate font-semibold ${r.is_active === false ? 'text-slate-400 line-through' : 'text-navy-950'}`}>
              {truncate(rowTitle(meta, r), 80)}
            </span>
            {r.is_active === false && <Badge tone="amber">Hidden</Badge>}
          </span>
          <span className="mt-0.5 block truncate text-sm text-slate-500">
            {table === 'page_sections' && !active.page_id && <>{display('page_id', r.page_id)} · </>}
            {table === 'section_items' && !active.section_id && <>{display('section_id', r.section_id)} · </>}
            {(meta.listColumns || [])
              .filter((c) => !meta.titleColumns.includes(c) || rowTitle(meta, r) !== String(r[c]))
              .map((c) => `${columnByName[c]?.label || c}: ${display(c, r[c])}`)
              .join(' · ')}
          </span>
        </button>
        <div className="flex shrink-0 items-center gap-1">
          {meta.children && !(table === 'nav_links' && r.parent_id !== null) && (
            <Link
              to={`/admin/t/${meta.children.table}?${meta.children.column}=${r[meta.pk]}`}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-navy-600 hover:bg-navy-50"
            >
              {meta.children.label}
              <Icon name="chevronRight" className="h-4 w-4" />
            </Link>
          )}
          {url && (
            <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-100">
              View <Icon name="external" className="h-3.5 w-3.5" />
            </a>
          )}
          <button type="button" onClick={() => setEditing({ row: r })} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100">
            <Icon name="edit" className="h-4 w-4" /> Edit
          </button>
          <span className="hidden w-20 text-right text-xs text-slate-400 lg:inline">{timeAgo(r.updated_at)}</span>
        </div>
      </>
    );
  };

  const groupNames = meta.orderGroup.map((g) => columnByName[g]?.label?.toLowerCase() || g);
  const sortHint =
    meta.sortable && !canSort && filtered.length > 1
      ? search.trim()
        ? 'Clear the search to change the order by dragging.'
        : groupNames.length
          ? `To change the order by dragging, show one ${groupNames.join(' and ')} at a time with the filter${groupNames.length > 1 ? 's' : ''} above.`
          : null
      : null;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <p className="text-sm font-semibold uppercase tracking-wider text-lime-700">{meta.group}</p>
          <h1 className="mt-1 font-display text-3xl font-bold text-navy-950">{meta.label}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-slate-600">{meta.help}</p>
        </div>
        <Button variant="accent" onClick={() => setEditing({ row: null })}>
          <Icon name="plus" className="h-4 w-4" strokeWidth={2.4} /> Add new
        </Button>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <label className="relative min-w-[14rem] flex-1">
          <span className="sr-only">Search</span>
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${meta.label.toLowerCase()}…`}
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm"
          />
        </label>
        {filters.map((f) => {
          const col = columnByName[f];
          const choices =
            col.kind === 'relation'
              ? (data?.options?.[f] || []).map((o) => [String(o.value), o.label])
              : (col.choices || distinct(f)).map((c) => [c, c]);
          return (
            <label key={f} className="flex w-full items-center gap-2 text-sm sm:w-auto">
              <span className="w-28 shrink-0 font-medium text-slate-600 sm:w-auto">{col.label}</span>
              <select
                value={active[f] ?? '__all'}
                onChange={(e) => setFilter(f, e.target.value === '__all' ? undefined : e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-8 text-sm sm:max-w-[18rem] sm:flex-none"
              >
                <option value="__all">All</option>
                {col.nullable && col.kind === 'relation' && <option value="">— none (top level) —</option>}
                {choices.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
        {Object.keys(active).length > 0 && (
          <button type="button" onClick={() => setParams({}, { replace: true })} className="text-sm font-semibold text-navy-600 hover:underline">
            Clear filters
          </button>
        )}
      </div>

      <div className="mt-5">
        {error && <ErrorBox error={error} onRetry={load} />}
        {!data && !error && <Loading />}
        {data && (
          <>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm text-slate-500">
              <p>
                {rows.length} of {data.rows.length} shown
              </p>
              {canSort && (
                <p className="inline-flex items-center gap-1.5">
                  <Icon name="grip" className="h-4 w-4" /> Drag rows by the handle to change their order on the site
                </p>
              )}
              {sortHint && <p>{sortHint}</p>}
            </div>
            {!rows.length ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white py-14 text-center text-slate-500">Nothing here yet.</div>
            ) : canSort ? (
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={saveOrder} accessibility={accessibility}>
                <SortableContext items={rows.map((r) => r.id)} strategy={verticalListSortingStrategy}>
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm" aria-label={`${meta.label} in order`}>
                    {rows.map((r) => (
                      <SortableRow key={r.id} id={r.id} title={truncate(rowTitle(meta, r), 60)} className={rowClass(r)}>
                        {rowContent(r)}
                      </SortableRow>
                    ))}
                  </ul>
                </SortableContext>
              </DndContext>
            ) : (
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {rows.map((r) => (
                  <li key={r[meta.pk]} className={rowClass(r)}>
                    {rowContent(r)}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {editing && (
        <RowEditor
          key={editing.row ? editing.row[meta.pk] : 'new'}
          meta={meta}
          row={editing.row}
          defaults={editing.row ? {} : newRowDefaults()}
          options={data?.options || {}}
          suggestions={{ menu: distinct('menu') }}
          onClose={() => setEditing(null)}
          onSaved={async (saved, { created }) => {
            setEditing(null);
            toast({ message: created ? `Created “${rowTitle(meta, saved)}”` : `Saved “${rowTitle(meta, saved)}”. It's live on the site now.` });
            await load();
          }}
          onDeleted={async ({ txid, title }) => {
            setEditing(null);
            await load();
            toast({
              message: `Deleted “${title}”`,
              duration: 12000,
              action: {
                label: 'Undo',
                onClick: async () => {
                  try {
                    await adminApi.post(`/history/transactions/${txid}/undo`);
                    toast({ message: `Restored “${title}”` });
                    await load();
                  } catch (err) {
                    toast({ message: err.message, tone: 'error' });
                  }
                },
              },
            });
          }}
        />
      )}
    </div>
  );
}
