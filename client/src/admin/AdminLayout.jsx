import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { useAuth } from './AuthContext.jsx';
import { Badge, Loading } from './ui.jsx';

const ENV_TONE = { production: 'red', staging: 'amber', development: 'blue' };
const TABLE_ICON = {
  pages: 'file',
  page_sections: 'grid',
  section_items: 'list',
  home_highlights: 'home',
  nav_links: 'link',
  site_settings: 'sliders',
  contact_details: 'phone',
  news_items: 'mail',
  chat_suggestions: 'sparkles',
};

function NavItem({ to, icon, children, end, external }) {
  const base = 'flex items-center gap-3 rounded-lg px-3 py-2 text-[14px] font-medium transition-colors';
  if (external) {
    return (
      <a href={to} target="_blank" rel="noopener noreferrer" className={`${base} text-navy-100/80 hover:bg-white/5 hover:text-white`}>
        <Icon name={icon} className="h-[18px] w-[18px] shrink-0 opacity-80" />
        <span className="flex-1">{children}</span>
        <Icon name="external" className="h-3.5 w-3.5 opacity-50" />
      </a>
    );
  }
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `${base} ${isActive ? 'bg-white/10 text-white shadow-[inset_3px_0_0] shadow-lime-400' : 'text-navy-100/80 hover:bg-white/5 hover:text-white'}`
      }
    >
      <Icon name={icon} className="h-[18px] w-[18px] shrink-0 opacity-80" />
      <span>{children}</span>
    </NavLink>
  );
}

function Sidebar() {
  const { tables, user } = useAuth();
  const groups = [];
  for (const t of tables || []) {
    let g = groups.find((x) => x.name === t.group);
    if (!g) groups.push((g = { name: t.group, items: [] }));
    g.items.push(t);
  }
  return (
    <nav aria-label="Admin" className="flex h-full flex-col gap-6 overflow-y-auto px-3 py-5">
      <Link to="/admin" className="flex items-center gap-2 px-3">
        <span className="font-display text-xl font-bold tracking-wide text-white">HATSOFF</span>
        <span className="rounded bg-lime-500 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-navy-950">Admin</span>
      </Link>
      <div className="space-y-1">
        <NavItem to="/admin" icon="home" end>
          Dashboard
        </NavItem>
      </div>
      {groups.map((g) => (
        <div key={g.name}>
          <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-navy-300/70">{g.name}</p>
          <div className="space-y-1">
            {g.name === 'Chat' && (
              <NavItem to="/admin/chat" icon="chat">
                Chat enquiries
              </NavItem>
            )}
            {g.items.map((t) => (
              <NavItem key={t.name} to={`/admin/t/${t.name}`} icon={TABLE_ICON[t.name] || 'list'}>
                {t.label}
              </NavItem>
            ))}
          </div>
        </div>
      ))}
      <div>
        <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-navy-300/70">Tools</p>
        <div className="space-y-1">
          <NavItem to="/admin/media" icon="image">
            Media library
          </NavItem>
          <NavItem to="/admin/history" icon="clock">
            Change history
          </NavItem>
          {user?.role === 'admin' && (
            <NavItem to="/admin/users" icon="users">
              Users
            </NavItem>
          )}
          <NavItem to="/api/docs" icon="code" external>
            API docs (Swagger)
          </NavItem>
        </div>
      </div>
    </nav>
  );
}

/** The frame around every logged-in admin screen: sidebar, top bar, content. */
export default function AdminLayout() {
  const { user, environment, logout, tables } = useAuth();
  const [drawer, setDrawer] = useState(false);
  const location = useLocation();

  useEffect(() => setDrawer(false), [location.pathname, location.search]);
  useEffect(() => {
    if (!drawer) return undefined;
    const onKey = (e) => e.key === 'Escape' && setDrawer(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawer]);
  useEffect(() => {
    document.title = 'Admin · HATSOFF';
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 bg-navy-950 lg:block">
        <Sidebar />
      </aside>

      {drawer &&
        createPortal(
          <div className="fixed inset-0 z-[70] lg:hidden">
            <div className="absolute inset-0 bg-navy-950/50" onClick={() => setDrawer(false)} />
            <aside role="dialog" aria-modal="true" aria-label="Admin menu" className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-navy-950 shadow-2xl">
              <button
                type="button"
                onClick={() => setDrawer(false)}
                className="absolute right-3 top-4 grid h-9 w-9 place-items-center rounded-full text-white/70 hover:bg-white/10"
              >
                <Icon name="close" className="h-5 w-5" strokeWidth={2} />
                <span className="sr-only">Close menu</span>
              </button>
              <Sidebar />
            </aside>
          </div>,
          document.body
        )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
          <button
            type="button"
            onClick={() => setDrawer(true)}
            className="grid h-10 w-10 place-items-center rounded-lg text-slate-700 hover:bg-slate-100 lg:hidden"
          >
            <Icon name="menu" className="h-6 w-6" />
            <span className="sr-only">Open menu</span>
          </button>
          {environment && (
            <Badge tone={ENV_TONE[environment] || 'slate'}>
              {environment === 'production' ? 'Live site' : environment === 'staging' ? 'Staging' : 'Development'}
            </Badge>
          )}
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 sm:inline-flex"
            >
              <Icon name="eye" className="h-4 w-4" /> View site
            </a>
            <NavLink
              to="/admin/account"
              className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-100"
              title="Your account"
            >
              <span className="grid h-8 w-8 place-items-center rounded-full bg-navy-600 text-sm font-bold uppercase text-white">
                {(user?.name || user?.email || '?').slice(0, 1)}
              </span>
              <span className="hidden text-left leading-tight md:block">
                <span className="block font-semibold text-slate-800">{user?.name}</span>
                <span className="block text-xs capitalize text-slate-500">{user?.role}</span>
              </span>
            </NavLink>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Icon name="logout" className="h-4 w-4" />
              <span className="hidden sm:inline">Log out</span>
            </button>
          </div>
        </header>

        {environment === 'production' && (
          <div className="border-b border-red-100 bg-red-50 px-4 py-2 text-center text-sm text-red-800 sm:px-6">
            You are editing the <strong>live website</strong>. Changes appear to visitors as soon as you save.
          </div>
        )}

        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">{tables ? <Outlet /> : <Loading />}</main>
      </div>
    </div>
  );
}
