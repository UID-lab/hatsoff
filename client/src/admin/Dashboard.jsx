import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { adminApi } from './api.js';
import { useAuth } from './AuthContext.jsx';
import { ChangeLine } from './HistoryPage.jsx';
import { ErrorBox, Loading } from './ui.jsx';

const QUICK = [
  { to: '/admin/t/pages', icon: 'file', title: 'Edit a page', text: 'Titles, banners, search descriptions and every block of text.' },
  { to: '/admin/t/nav_links', icon: 'link', title: 'Change the menus', text: 'Header, footer and dropdown links.' },
  { to: '/admin/t/site_settings', icon: 'sliders', title: 'Site settings', text: 'Logo, site name, footer text, header button.' },
  { to: '/admin/media', icon: 'image', title: 'Upload images & PDFs', text: 'Add files, then pick them in any image or link field.' },
];

export default function Dashboard() {
  const { user, tables } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await adminApi.get('/summary'));
    } catch (err) {
      setError(err);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-10">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-lime-700">Dashboard</p>
        <h1 className="mt-1 font-display text-3xl font-bold text-navy-950">Hello, {user?.name?.split(' ')[0] || 'there'}</h1>
        <p className="mt-2 max-w-2xl text-[15px] text-slate-600">
          Everything on the website comes from here. Saved changes go live straight away, and every change can be undone from Change history.
        </p>
      </div>

      <section aria-labelledby="quick" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <h2 id="quick" className="sr-only">
          Quick links
        </h2>
        {QUICK.map((q) => (
          <Link
            key={q.to}
            to={q.to}
            className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-navy-200 hover:shadow-card"
          >
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-navy-50 text-navy-600 group-hover:bg-lime-100 group-hover:text-navy-900">
              <Icon name={q.icon} className="h-5 w-5" />
            </span>
            <p className="mt-4 font-display text-lg font-bold text-navy-950">{q.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{q.text}</p>
          </Link>
        ))}
      </section>

      {error && <ErrorBox error={error} onRetry={load} />}
      {!data && !error && <Loading />}
      {data?.chat && (
        <Link
          to="/admin/chat"
          className={`flex flex-wrap items-center gap-4 rounded-2xl border p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-card ${
            data.chat.new ? 'border-lime-300 bg-lime-50' : 'border-slate-200 bg-white'
          }`}
        >
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-navy-900 text-white">
            <Icon name="chat" className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-lg font-bold text-navy-950">
              {data.chat.new ? `${data.chat.new} new chat ${data.chat.new === 1 ? 'enquiry' : 'enquiries'}` : 'Chat enquiries'}
            </span>
            <span className="block text-sm text-slate-600">
              {data.chat.total
                ? `${data.chat.total} ${data.chat.total === 1 ? 'person has' : 'people have'} left their email and phone number in the chat assistant.`
                : 'Nobody has used the chat assistant yet.'}
            </span>
          </span>
          <Icon name="chevronRight" className="h-5 w-5 text-slate-400" />
        </Link>
      )}
      {data && (
        <div className="grid gap-6 lg:grid-cols-5">
          <section aria-labelledby="content" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <h2 id="content" className="font-display text-lg font-bold text-navy-950">
              Content
            </h2>
            <ul className="mt-3 divide-y divide-slate-100">
              {(tables || []).map((t) => (
                <li key={t.name}>
                  <Link to={`/admin/t/${t.name}`} className="flex items-center justify-between gap-3 py-2.5 text-[15px] hover:text-navy-600">
                    <span>{t.label}</span>
                    <span className="flex items-center gap-1 text-sm tabular-nums text-slate-500">
                      {data.counts[t.name] ?? '—'}
                      <Icon name="chevronRight" className="h-4 w-4" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="recent" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-3">
            <div className="flex items-center justify-between gap-3">
              <h2 id="recent" className="font-display text-lg font-bold text-navy-950">
                Recent changes
              </h2>
              <Link to="/admin/history" className="text-sm font-semibold text-navy-600 hover:underline">
                See all
              </Link>
            </div>
            {data.recentChanges.length ? (
              <ul className="mt-3 divide-y divide-slate-100">
                {data.recentChanges.map((c) => (
                  <li key={c.id} className="py-2.5">
                    <ChangeLine change={c} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-slate-500">No changes yet.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
