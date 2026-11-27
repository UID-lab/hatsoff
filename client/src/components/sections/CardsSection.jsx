import { resolveUrl } from '../../lib/api.js';
import SmartLink from '../SmartLink.jsx';
import Icon from '../Icon.jsx';
import { SectionIntro } from './Heading.jsx';

/** Grid of image cards with title, description and link. */
export default function CardsSection({ section }) {
  return (
    <section className="py-24 sm:py-28">
      <div className="container-site">
        <SectionIntro eyebrow={section.subheading} title={section.heading} />
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {section.items.map((c) => (
            <SmartLink
              key={c.id}
              href={c.url}
              className="group relative isolate flex min-h-[380px] flex-col justify-end overflow-hidden rounded-2xl bg-navy-950 p-7 shadow-card"
            >
              {c.imageUrl && (
                <img
                  src={resolveUrl(c.imageUrl)}
                  alt={c.imageAlt || ''}
                  loading="lazy"
                  className="absolute inset-0 -z-10 h-full w-full object-cover opacity-80 transition duration-700 group-hover:scale-105"
                />
              )}
              <div className="absolute inset-0 -z-10 bg-gradient-to-t from-navy-950 via-navy-950/70 to-navy-950/0" />
              <h3 className="font-display text-2xl font-bold text-white">{c.text}</h3>
              {c.col2 && <p className="mt-3 text-[15px] leading-7 text-navy-100/85">{c.col2}</p>}
              {c.url && (
                <span className="mt-5 inline-flex h-11 w-11 items-center justify-center rounded-full bg-lime-500 text-navy-950 transition group-hover:translate-x-1">
                  <Icon name="arrowRight" className="h-5 w-5" strokeWidth={2.2} />
                </span>
              )}
            </SmartLink>
          ))}
        </div>
      </div>
    </section>
  );
}
