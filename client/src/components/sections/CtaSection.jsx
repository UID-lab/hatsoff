import { useOutletContext } from 'react-router-dom';
import { resolveUrl } from '../../lib/api.js';
import SmartLink from '../SmartLink.jsx';
import Icon from '../Icon.jsx';
import { RichInline } from '../RichText.jsx';

/** Call-to-action band, with the main phone number from contact_details. */
export default function CtaSection({ section }) {
  const { contact = [] } = useOutletContext();
  const phone = contact.find((c) => c.kind === 'phone');
  return (
    <section className="pb-24 sm:pb-28">
      <div className="container-site">
        <div className="relative isolate overflow-hidden rounded-3xl bg-navy-900 px-8 py-16 sm:px-14 sm:py-20">
          {section.imageUrl && (
            <img src={resolveUrl(section.imageUrl)} alt={section.imageAlt || ''} loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-25" />
          )}
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-navy-950 via-navy-900/90 to-navy-600/70" />
          <div className="absolute -right-20 -top-20 -z-10 h-72 w-72 rounded-full bg-lime-500/20 blur-3xl" aria-hidden="true" />
          <div className="flex flex-col gap-10 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              {section.heading && <h2 className="font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">{section.heading}</h2>}
              {section.body && (
                <p className="mt-5 text-lg leading-8 text-navy-100/85">
                  <RichInline text={section.body} dark />
                </p>
              )}
            </div>
            <div className="flex shrink-0 flex-col gap-4 sm:flex-row lg:flex-col xl:flex-row">
              {section.linkUrl && (
                <SmartLink href={section.linkUrl} className="btn-primary !px-8 !py-4 !text-base">
                  {section.linkLabel}
                  <Icon name="arrowRight" className="h-5 w-5" strokeWidth={2.2} />
                </SmartLink>
              )}
              {phone && (
                <a href={`tel:${phone.value.replace(/[^\d+]/g, '')}`} className="btn-ghost-light !px-8 !py-4 !text-base">
                  <Icon name="phone" className="h-5 w-5" />
                  {phone.value}
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
