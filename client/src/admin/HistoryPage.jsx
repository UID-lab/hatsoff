import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { adminApi } from './api.js';
import { useAuth } from './AuthContext.jsx';
import { fullDate, timeAgo, truncate } from './format.js';
import { Badge, Button, ErrorBox, Loading, useConfirm, useToast } from './ui.jsx';

const ACTION = {
  INSERT: { label: 'Added', tone: 'green' },
  UPDATE: { label: 'Changed', tone: 'blue' },
  DELETE: { label: 'Deleted', tone: 'red' },
};
const PAGE = 50;

/** Consecutive changes made in the same save (database transaction) are shown together. */
function groupBySave(rows) {
  const groups = [];
  for (const c of rows) {
    const last = groups[groups.length - 1];
    if (last && last.txid === c.txid) last.items.push(c);
    else groups.push({ txid: c.txid, items: [c] });
  }
  return groups;
}

/** One line describing a change: who, what, when. Used here and on the dashboard. */
export function ChangeLine({ change }) {
  const { tableMap } = useAuth();
  const a = ACTION[change.action] || { label: change.action, tone: 'slate' };
  return (
    <div className="flex items-start gap-3">
      <Badge tone={a.tone}>{a.label}</Badge>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] leading-snug text-slate-800">
          <span className="font-medium">{tableMap[change.table_name]?.label || change.table_name}</span>{' '}
          <span className="text-slate-500">#{change.row_key}</span>
          {change.summary && <span className="text-slate-600"> · {truncate(change.summary, 110)}</span>}
        </p>
        <p className="mt-0.5 text-xs text-slate-500" title={fullDate(change.changed_at)}>
          {timeAgo(change.changed_at)} by {change.who || 'unknown'}
          {change.note && <> · “{truncate(change.note, 80)}”</>}
        </p>
      </div>
    </div>
  );
}

export default function HistoryPage() {
  const { tables, tableMap } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [params, setParams] = useSearchParams();
  const table = params.get('table') || '';
  const rowKey = params.get('rowKey') || '';
  const [rows, setRows] = useState(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);

  const query = useCallback(
    (before) => {
      const q = new URLSearchParams({ limit: String(PAGE) });
      if (table) q.set('table', table);
      if (rowKey) q.set('rowKey', rowKey);
      if (before) q.set('before', String(before));
      return adminApi.get(`/history?${q}`);
    },
    [table, rowKey]
  );

  const load = useCallback(async () => {
    setError(null);
    setRows(null);
    try {
      const list = await query();
      setRows(list);
      setMore(list.length === PAGE);
    } catch (err) {
      setError(err);
    }
  }, [query]);
  useEffect(() => {
    load();
  }, [load]);

  async function loadMore() {
    setBusy('more');
    try {
      const list = await query(rows[rows.length - 1].id);
      setRows((r) => [...r, ...list]);
      setMore(list.length === PAGE);
    } catch (err) {
      toast({ message: err.message, tone: 'error' });
    } finally {
      setBusy(null);
    }
  }

  async function undo(change, whole) {
    const ok = await confirm({
      title: whole ? `Undo the whole save (${change.changes_in_save} changes)?` : 'Undo this change?',
      message: whole
        ? 'Everything that was changed together in that save is put back the way it was before. The undo itself is recorded here too, so you can redo it by undoing the undo.'
        : 'This row is put back the way it was before this change. The undo itself is recorded here too.',
      confirmLabel: 'Undo',
    });
    if (!ok) return;
    setBusy(whole ? `tx${change.txid}` : change.id);
    try {
      const res = await adminApi.post(whole ? `/history/transactions/${change.txid}/undo` : `/history/${change.id}/undo`);
      toast({ message: res.message || 'Undone' });
      await load();
    } catch (err) {
      // e.g. "the row has been changed since" — the server explains why it refused.
      toast({ message: err.message, tone: 'error', duration: 12000 });
    } finally {
      setBusy(null);
    }
  }

  const setFilter = (name, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    if (name === 'table') next.delete('rowKey');
    setParams(next, { replace: true });
  };

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-wider text-lime-700">Tools</p>
      <h1 className="mt-1 font-display text-3xl font-bold text-navy-950">Change history</h1>
      <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-slate-600">
        Every change to the website's content, whether made here or directly in the database, with who made it and when. Undo puts a row back the way it was;
        it refuses if someone has changed that row again since, so nothing newer is lost.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <span className="font-medium text-slate-600">Table</span>
          <select value={table} onChange={(e) => setFilter('table', e.target.value)} className="rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-8 text-sm">
            <option value="">All tables</option>
            {(tables || []).map((t) => (
              <option key={t.name} value={t.name}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        {rowKey && (
          <span className="inline-flex items-center gap-2 rounded-full bg-navy-50 py-1 pl-3 pr-1 text-sm text-navy-800">
            Only {tableMap[table]?.label || table} #{rowKey}
            <button type="button" onClick={() => setFilter('rowKey', '')} className="grid h-6 w-6 place-items-center rounded-full hover:bg-navy-100">
              <Icon name="close" className="h-3.5 w-3.5" strokeWidth={2.2} />
              <span className="sr-only">Show all rows</span>
            </button>
          </span>
        )}
      </div>

      <div className="mt-5">
        {error && <ErrorBox error={error} onRetry={load} />}
        {!rows && !error && <Loading />}
        {rows && !rows.length && <div className="rounded-xl border border-dashed border-slate-300 bg-white py-14 text-center text-slate-500">No changes recorded.</div>}
        {rows && rows.length > 0 && (
          <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {groupBySave(rows).map((g) => {
              const total = g.items[0].changes_in_save;
              return (
                <li key={g.items[0].id}>
                  {total > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-4 py-2">
                      <p className="text-sm text-slate-600">
                        <span className="font-semibold text-slate-800">{total} changes saved together</span>
                        {g.items.length < total && <> ({g.items.length} shown)</>}
                      </p>
                      <Button size="sm" variant="secondary" busy={busy === `tx${g.txid}`} disabled={Boolean(busy)} onClick={() => undo(g.items[0], true)}>
                        <Icon name="undo" className="h-4 w-4" /> Undo all {total}
                      </Button>
                    </div>
                  )}
                  <ul className={total > 1 ? 'divide-y divide-slate-100 border-l-4 border-slate-100' : ''}>
                    {g.items.map((c) => (
                      <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                        <div className="min-w-[16rem] flex-1">
                          <ChangeLine change={c} />
                        </div>
                        <Button size="sm" variant="ghost" busy={busy === c.id} disabled={Boolean(busy)} onClick={() => undo(c, false)} title="Undo only this change">
                          <Icon name="undo" className="h-4 w-4" /> Undo
                        </Button>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        )}
        {more && (
          <div className="mt-4 text-center">
            <Button variant="secondary" onClick={loadMore} busy={busy === 'more'}>
              Load older changes
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
