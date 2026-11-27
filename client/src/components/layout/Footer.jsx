import { Link } from 'react-router-dom';
import SmartLink from '../SmartLink.jsx';
import Icon from '../Icon.jsx';
import { LineBreaks } from '../RichText.jsx';
import { resolveUrl } from '../../lib/api.js';

const ICONS = { address: 'pin', phone: 'phone', fax: 'fax', email: 'mail', website: 'globe' };

function LinkColumn({ title, items = [] }) {
  const links = items.flatMap((i) => (i.children?.length && !i.url ? i.children : [i]));
  if (!links.length) return null;
  return (
    <div>
      {title && <h2 className="font-display text-sm font-semibold uppercase tracking-[0.16em] text-white">{title}</h2>}
      <ul className="mt-5 space-y-3">
        {links.map((l) => (
          <li key={l.id}>
            <SmartLink href={l.url} newTab={l.openInNewTab} className="text-[15px] text-navy-100/70 hover:text-lime-400">
              {l.label}
            </SmartLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Footer({ settings = {}, navigation = {}, contact = [] }) {
  const shownContact = contact.filter((c) => ['address', 'email'].includes(c.kind) || c.label === 'Board No');
  const policies = (navigation.top || []).filter((i) => i.children?.length).flatMap((i) => i.children);

  return (
    <footer className="bg-navy-950 text-navy-100/70">
      <div className="container-site grid gap-12 py-16 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.4fr] lg:py-20">
        <div>
          <Link to="/" aria-label="Home" className="inline-block rounded-xl bg-white p-3">
            {settings.logo_url && <img src={resolveUrl(settings.logo_url)} alt={settings.logo_alt || ''} className="h-14 w-auto" />}
          </Link>
          {settings.footer_about && <p className="mt-6 max-w-sm text-[15px] leading-relaxed">{settings.footer_about}</p>}
        </div>
        <LinkColumn title={settings.footer_training_title} items={navigation.subnav_training} />
        <LinkColumn title={settings.footer_resources_title} items={navigation.sidebar} />
        <div>
          {settings.footer_contact_title && (
            <h2 className="font-display text-sm font-semibold uppercase tracking-[0.16em] text-white">{settings.footer_contact_title}</h2>
          )}
          <ul className="mt-5 space-y-4 text-[15px]">
            {shownContact.map((c) => (
              <li key={c.id} className="flex gap-3">
                <Icon name={ICONS[c.kind]} className="mt-0.5 h-5 w-5 shrink-0 text-lime-500" />
                <span>
                  {c.kind === 'email' ? (
                    <a href={`mailto:${c.value}`} className="hover:text-lime-400">{c.value}</a>
                  ) : c.kind === 'phone' ? (
                    <a href={`tel:${c.value.replace(/[^\d+]/g, '')}`} className="hover:text-lime-400">{c.value}</a>
                  ) : (
                    <LineBreaks text={c.value} />
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="container-site flex flex-col gap-4 py-6 text-[13px] text-navy-100/70 md:flex-row md:items-center md:justify-between">
          <p>
            {settings.footer_copyright}
            {settings.footer_credit_text && (
              <>
                {' '}{settings.footer_credit_text}{' '}
                <SmartLink href={settings.footer_credit_url} newTab className="text-navy-100/90 underline underline-offset-2 hover:text-lime-400">
                  {settings.footer_credit_label}
                </SmartLink>
              </>
            )}
          </p>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {[...policies, ...(navigation.footer || [])].map((l) => (
              <li key={l.id}>
                <SmartLink href={l.url} newTab={l.openInNewTab} className="first-letter:uppercase hover:text-white">
                  {l.label}
                </SmartLink>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
