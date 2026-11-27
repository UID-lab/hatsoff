import { useOutletContext } from 'react-router-dom';
import { LineBreaks } from '../RichText.jsx';
import Icon from '../Icon.jsx';
import Heading from './Heading.jsx';

const ICONS = { address: 'pin', phone: 'phone', fax: 'fax', email: 'mail', website: 'globe' };

function hrefFor(c) {
  if (c.kind === 'email') return `mailto:${c.value}`;
  if (c.kind === 'website') return /^https?:/i.test(c.value) ? c.value : `https://${c.value}`;
  if (c.kind === 'phone') {
    const first = c.value.split('/')[0].replace(/[^\d+]/g, '');
    return first ? `tel:${first}` : null;
  }
  return null;
}

/** Contact cards (address / email / fax / website) and a phone directory, from contact_details. */
export default function ContactSection({ section }) {
  const { contact = [], settings = {} } = useOutletContext();
  const phones = contact.filter((c) => c.kind === 'phone');
  const cards = contact.filter((c) => c.kind !== 'phone');

  return (
    <section>
      <Heading heading={section.heading} subheading={section.subheading} />
      <div className="grid gap-4 sm:grid-cols-2">
        {cards.map((c) => {
          const href = hrefFor(c);
          return (
            <div key={c.id} className={`card flex gap-4 p-6 ${c.kind === 'address' ? 'sm:row-span-2' : ''}`}>
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-navy-950 text-lime-400">
                <Icon name={ICONS[c.kind]} className="h-6 w-6" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold uppercase tracking-wider text-slate-500">{c.label}</p>
                <p className="mt-1 break-words text-[15px] leading-7 text-navy-950">
                  {href ? <a href={href} className="font-medium hover:text-navy-600">{c.value}</a> : <LineBreaks text={c.value} />}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {phones.length > 0 && (
        <div className="card mt-6 overflow-hidden">
          <div className="flex items-center gap-3 bg-navy-950 px-6 py-4 text-white">
            <Icon name="phone" className="h-5 w-5 text-lime-400" />
            <h3 className="font-display text-lg font-semibold text-white">{settings.contact_phone_title}</h3>
          </div>
          <dl className="divide-y divide-slate-100">
            {phones.map((c) => (
              <div key={c.id} className="flex flex-col gap-1 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <dt className="font-medium text-slate-700">{c.label}</dt>
                <dd>
                  <a href={hrefFor(c)} className="font-display text-lg font-semibold tabular-nums text-navy-600 hover:text-navy-900">
                    {c.value}
                  </a>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}
