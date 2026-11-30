import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { adminApi } from './api.js';
import { useAuth } from './AuthContext.jsx';
import { fullDate, pagePath, timeAgo, truncate } from './format.js';
import { Badge, Button, ErrorBox, Loading, Modal, useConfirm, useToast } from './ui.jsx';

// People who left their email and phone number in the chat assistant on the website,
// and what they asked it.

const STATUSES = [
  { value: 'new', label: 'New', tone: 'blue', help: 'Nobody has replied yet' },
  { value: 'contacted', label: 'Contacted', tone: 'green', help: 'Someone from the team got in touch' },
  { value: 'closed', label: 'Closed', tone: 'slate', help: 'Nothing more to do' },
];
const statusOf = (value) => STATUSES.find((s) => s.value === value) || STATUSES[0];

/** How the assistant answered a question, in words. */
function Outcome({ message }) {
  const title = message.answerTitle;
  switch (message.outcome) {
    case 'page':
      return (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <Badge tone="green">Answered</Badge>
          <span className="text-slate-500">from</span>
          {message.answerSlug ? (
            <a href={pagePath(message.answerSlug)} target="_blank" rel="noopener noreferrer" className="font-medium text-navy-600 hover:underline">
              {title || message.answerSlug}
            </a>
          ) : (
            <span>{title}</span>
          )}
        </span>
      );
    case 'list':
      return (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <Badge tone="green">Answered</Badge> <span className="text-slate-500">with links to: {title}</span>
        </span>
      );
    case 'contact':
      return (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <Badge tone="green">Answered</Badge> <span className="text-slate-500">{title || 'Contact details'}</span>
        </span>
      );
    case 'handoff':
      return (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <Badge tone="amber">For the team</Badge> <span className="text-slate-500">{title}</span>
        </span>
      );
    case 'smalltalk':
      return <Badge tone="slate">{title || 'Small talk'}</Badge>;
    default:
      return (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <Badge tone="amber">For the team</Badge> <span className="text-slate-500">nothing on the website matched</span>
        </span>
      );
  }
}

function LeadPanel({ id, onClose, onChanged, onDeleted }) {
  const { user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(null); // 'status' | 'notes' | 'delete'

  const load = useCallback(async () => {
    setError(null);
    try {
      const d = await adminApi.get(`/chat/leads/${id}`);
      setData(d);
      setNotes(d.lead.notes || '');
    } catch (err) {
      setError(err);
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  async function save(changes, what) {
    setSaving(what);
    try {
      const lead = await adminApi.put(`/chat/leads/${id}`, changes);
      setData((d) => ({ ...d, lead }));
      onChanged(lead);
      toast({ message: what === 'notes' ? 'Notes saved' : `Marked as ${statusOf(lead.status).label.toLowerCase()}` });
    } catch (err) {
      toast({ message: err.message, tone: 'error' });
    } finally {
      setSaving(null);
    }
  }

  async function remove() {
    const ok = await confirm({
      title: `Delete the enquiry from ${data.lead.email}?`,
      message: 'Their email address, phone number and questions are removed for good. This can\'t be undone. Do this when someone asks you to delete their details.',
      confirmLabel: 'Delete for good',
      danger: true,
    });
    if (!ok) return;
    setSaving('delete');
    try {
      await adminApi.del(`/chat/leads/${id}`);
      toast({ message: `Deleted the enquiry from ${data.lead.email}` });
      onDeleted(id);
    } catch (err) {
      toast({ message: err.message, tone: 'error' });
      setSaving(null);
    }
  }

  const lead = data?.lead;
  return (
    <Modal open side onClose={onClose} title={lead ? lead.email : 'Chat enquiry'}>
      {error && <ErrorBox error={error} onRetry={load} />}
      {!data && !error && <Loading />}
      {lead && (
        <div className="space-y-7">
          <section aria-label="Contact details" className="grid gap-3 sm:grid-cols-2">
            <a href={`mailto:${lead.email}`} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-navy-300">
              <Icon name="mail" className="h-5 w-5 text-navy-500" />
              <span className="min-w-0">
                <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">Email</span>
                <span className="block truncate font-medium text-navy-700">{lead.email}</span>
              </span>
            </a>
            <a href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-navy-300">
              <Icon name="phone" className="h-5 w-5 text-navy-500" />
              <span className="min-w-0">
                <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500">Phone</span>
                <span className="block truncate font-medium text-navy-700">{lead.phone}</span>
              </span>
            </a>
            <p className="text-sm text-slate-600 sm:col-span-2">
              First chat {fullDate(lead.createdAt)}
              {lead.sourcePage && (
                <>
                  {' '}
                  on <span className="font-medium text-slate-800">{lead.sourcePage}</span>
                </>
              )}
              . Last active {timeAgo(lead.lastSeenAt)}.
            </p>
          </section>

          <section>
            <h3 id="lead-status" className="text-sm font-semibold text-slate-900">
              Status
            </h3>
            <div role="radiogroup" aria-labelledby="lead-status" className="mt-2 flex flex-wrap gap-2">
              {STATUSES.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  role="radio"
                  aria-checked={lead.status === s.value}
                  disabled={saving !== null}
                  onClick={() => lead.status !== s.value && save({ status: s.value }, 'status')}
                  title={s.help}
                  className={`rounded-lg border px-3 py-1.5 text-sm font-semibold transition ${
                    lead.status === s.value ? 'border-navy-700 bg-navy-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </section>

          <section>
            <label htmlFor="lead-notes-text" className="text-sm font-semibold text-slate-900">
              Notes for the team
            </label>
            <textarea
              id="lead-notes-text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              maxLength={4000}
              placeholder="e.g. Called on Monday, sending the brochure"
              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-[15px] focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-200"
            />
            <Button size="sm" variant="secondary" className="mt-2" busy={saving === 'notes'} disabled={notes === (lead.notes || '')} onClick={() => save({ notes }, 'notes')}>
              Save notes
            </Button>
          </section>

          <section aria-labelledby="lead-questions">
            <h3 id="lead-questions" className="text-sm font-semibold text-slate-900">
              Questions asked ({data.messages.length})
            </h3>
            {data.messages.length ? (
              <ol className="mt-3 space-y-3">
                {data.messages.map((m) => (
                  <li key={m.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[15px] font-medium text-slate-900">“{m.question}”</p>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <Outcome message={m} />
                      <time dateTime={m.createdAt} title={fullDate(m.createdAt)} className="text-xs text-slate-500">
                        {timeAgo(m.createdAt)}
                      </time>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-sm text-slate-500">They left their details but haven't asked anything yet.</p>
            )}
          </section>

          {user?.role === 'admin' && (
            <section className="border-t border-slate-200 pt-5">
              <Button variant="danger" size="sm" busy={saving === 'delete'} onClick={remove}>
                <Icon name="trash" className="h-4 w-4" /> Delete this enquiry
              </Button>
              <p className="mt-2 text-xs text-slate-500">Removes their email address, phone number and questions for good.</p>
            </section>
          )}
        </div>
      )}
    </Modal>
  );
}

export default function ChatLeadsPage() {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [openId, setOpenId] = useState(null);

  // Search a moment after typing stops.
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const params = useCallback(
    (p = 1) => {
      const q = new URLSearchParams();
      if (status) q.set('status', status);
      if (query) q.set('q', query);
      if (p > 1) q.set('page', String(p));
      return q.toString();
    },
    [status, query]
  );

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await adminApi.get(`/chat/leads?${params()}`));
      setPage(1);
    } catch (err) {
      setError(err);
    }
  }, [params]);
  useEffect(() => {
    load();
  }, [load]);

  async function more() {
    setLoadingMore(true);
    try {
      const next = await adminApi.get(`/chat/leads?${params(page + 1)}`);
      setData((d) => ({ ...next, leads: [...d.leads, ...next.leads] }));
      setPage(page + 1);
    } catch (err) {
      setError(err);
    } finally {
      setLoadingMore(false);
    }
  }

  const counts = data?.counts || {};
  const total = (counts.new || 0) + (counts.contacted || 0) + (counts.closed || 0);
  const tabs = [{ value: '', label: 'All', count: total }, ...STATUSES.map((s) => ({ ...s, count: counts[s.value] || 0 }))];

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-lime-700">Chat</p>
          <h1 className="mt-1 font-display text-3xl font-bold text-navy-950">Chat enquiries</h1>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-600">
            People who left their email address and phone number in the chat assistant on the website, and what they asked. Questions it couldn't answer, and
            questions about prices or bookings, are marked <strong className="font-semibold text-amber-800">For the team</strong>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/admin/chat/export?${params()}`}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Icon name="download" className="h-4 w-4" /> Export (Excel)
          </a>
        </div>
      </div>

      <p className="mt-4 text-sm text-slate-600">
        The chat's texts are under{' '}
        <Link to="/admin/t/site_settings?q=chat_" className="font-semibold text-navy-600 hover:underline">
          Site settings
        </Link>{' '}
        (keys starting with chat_), its buttons under{' '}
        <Link to="/admin/t/chat_suggestions" className="font-semibold text-navy-600 hover:underline">
          Chat suggestions
        </Link>
        .
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Status" className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          {tabs.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={status === t.value}
              onClick={() => setStatus(t.value)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${status === t.value ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600 hover:text-navy-900'}`}
            >
              {t.label} <span className="tabular-nums text-slate-400">{t.count}</span>
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search email, phone or notes"
            aria-label="Search chat enquiries"
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-200"
          />
        </div>
      </div>

      <div className="mt-4">
        {error && <ErrorBox error={error} onRetry={load} />}
        {!data && !error && <Loading />}
        {data && !data.leads.length && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-slate-500">
            {total === 0 ? 'No chat enquiries yet. They appear here as soon as a visitor leaves their details in the chat.' : 'No enquiries match.'}
          </div>
        )}
        {data && data.leads.length > 0 && (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
            {data.leads.map((l) => {
              const s = statusOf(l.status);
              return (
                <li key={l.id}>
                  <button type="button" onClick={() => setOpenId(l.id)} className="flex w-full flex-wrap items-start gap-x-4 gap-y-1.5 px-4 py-3 text-left transition hover:bg-slate-50">
                    <div className="min-w-[14rem] flex-1">
                      <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                        {l.email}
                        <Badge tone={s.tone}>{s.label}</Badge>
                        {l.forTeam > 0 && <Badge tone="amber">For the team: {l.forTeam}</Badge>}
                      </p>
                      <p className="text-sm text-slate-500">
                        {l.phone} · {l.questions} {l.questions === 1 ? 'question' : 'questions'}
                        {l.sourcePage ? ` · started on ${l.sourcePage}` : ''}
                      </p>
                      {l.lastQuestion && <p className="mt-1 text-sm italic text-slate-600">“{truncate(l.lastQuestion, 110)}”</p>}
                    </div>
                    <time dateTime={l.lastSeenAt} title={fullDate(l.lastSeenAt)} className="shrink-0 text-sm text-slate-500">
                      {timeAgo(l.lastSeenAt)}
                    </time>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {data?.hasMore && (
          <div className="mt-4 text-center">
            <Button variant="secondary" busy={loadingMore} onClick={more}>
              Show more
            </Button>
          </div>
        )}
      </div>

      {openId && (
        <LeadPanel
          id={openId}
          onClose={() => setOpenId(null)}
          onChanged={(lead) => {
            setData((d) => d && { ...d, leads: d.leads.map((x) => (x.id === lead.id ? lead : x)) });
            load();
          }}
          onDeleted={(id) => {
            setOpenId(null);
            setData((d) => d && { ...d, leads: d.leads.filter((x) => x.id !== id) });
            load();
          }}
        />
      )}
    </div>
  );
}
