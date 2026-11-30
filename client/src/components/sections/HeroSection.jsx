import { resolveUrl } from '../../lib/api.js';
import SmartLink from '../SmartLink.jsx';
import Icon from '../Icon.jsx';
import { RichInline } from '../RichText.jsx';

/** Full-width home hero: photo, gradient, eyebrow, headline, intro and buttons. */
export default function HeroSection({ section }) {
  return (
    <section className="relative isolate overflow-hidden bg-navy-950">
      {section.imageUrl && (
        <img
          src={resolveUrl(section.imageUrl)}
          alt={section.imageAlt || ''}
          className="absolute inset-0 -z-10 h-full w-full object-cover"
          fetchpriority="high"
        />
      )}
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-navy-950/95 via-navy-950/70 to-navy-950/0" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-navy-950/60 via-transparent to-transparent" />

      <div className="container-site flex min-h-[560px] flex-col justify-center py-24 sm:min-h-[640px] lg:min-h-[700px]">
        <div className="max-w-2xl">
          {section.subheading && (
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 font-display text-sm font-semibold uppercase tracking-[0.18em] text-lime-400 backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-lime-400" aria-hidden="true" />
              {section.subheading}
            </p>
          )}
          {section.heading && (
            <h1 className="mt-6 font-display text-[2.6rem] font-bold leading-[1.05] tracking-tight text-white sm:text-6xl lg:text-7xl">
              {section.heading}
            </h1>
          )}
          {section.body && (
            <p className="mt-6 max-w-xl text-lg leading-8 text-navy-100/85 sm:text-xl">
              <RichInline text={section.body} dark />
            </p>
          )}
          <div className="mt-10 flex flex-wrap gap-4">
            {section.linkUrl && (
              <SmartLink href={section.linkUrl} className="btn-primary !px-7 !py-3.5 !text-base">
                {section.linkLabel}
                <Icon name="arrowRight" className="h-5 w-5" strokeWidth={2.2} />
              </SmartLink>
            )}
            {section.items.map((b) => (
              <SmartLink key={b.id} href={b.url} newTab={/\.pdf$/i.test(b.url || '')} className="btn-ghost-light !px-7 !py-3.5 !text-base">
                {/\.pdf$/i.test(b.url || '') && <Icon name="download" className="h-5 w-5" />}
                {b.text}
              </SmartLink>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
