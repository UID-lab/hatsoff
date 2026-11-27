import { Link, useLocation } from 'react-router-dom';
import { resolveUrl } from '../../lib/api.js';
import SmartLink from '../SmartLink.jsx';
import Icon from '../Icon.jsx';

/** Inner-page header: banner photo under a navy gradient, breadcrumb, title, subtitle and optional tabs. */
export default function PageHero({ page, homeLabel, subnav }) {
  const { pathname } = useLocation();
  return (
    <section className="relative isolate overflow-hidden bg-navy-950">
      {page.bannerImageUrl && (
        <img
          src={resolveUrl(page.bannerImageUrl)}
          alt={page.bannerImageAlt || ''}
          className="absolute inset-0 -z-10 h-full w-full object-cover opacity-80"
        />
      )}
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-navy-950 via-navy-950/80 to-navy-900/20" />
      <div className="absolute inset-x-0 bottom-0 -z-10 h-1 bg-lime-500" />

      <div className="container-site pb-14 pt-14 sm:pb-16 sm:pt-20">
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-2 text-sm text-navy-100/70">
            <li>
              <Link to="/" className="hover:text-white">{homeLabel || 'Home'}</Link>
            </li>
            <li aria-hidden="true"><Icon name="chevronRight" className="h-3.5 w-3.5" /></li>
            <li aria-current="page" className="text-white">{page.title}</li>
          </ol>
        </nav>
        <h1 className="mt-5 max-w-3xl font-display text-4xl font-bold tracking-tight text-white sm:text-5xl">{page.title}</h1>
        {page.subtitle && <p className="mt-4 max-w-2xl text-lg text-navy-100/80">{page.subtitle}</p>}

        {subnav?.length > 0 && (
          <nav aria-label="In this section" className="mt-10">
            <ul className="flex flex-wrap gap-2">
              {subnav.map((item) => {
                const active = item.url === pathname;
                return (
                  <li key={item.id}>
                    <SmartLink
                      href={item.url}
                      newTab={item.openInNewTab}
                      aria-current={active ? 'page' : undefined}
                      className={`inline-block rounded-full px-5 py-2 text-sm font-semibold transition ${
                        active ? 'bg-lime-500 text-navy-950' : 'bg-white/10 text-white backdrop-blur hover:bg-white/20'
                      }`}
                    >
                      {item.label}
                    </SmartLink>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </div>
    </section>
  );
}
