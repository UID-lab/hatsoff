import { usePageData } from '../../hooks/usePageData.js';
import { resolveUrl } from '../../lib/api.js';
import { RichInline } from '../RichText.jsx';
import SmartLink from '../SmartLink.jsx';
import Icon from '../Icon.jsx';
import { SectionIntro } from './Heading.jsx';

/** Training course cards from the home_highlights table. */
export default function HighlightsSection({ section }) {
  const { highlights = [] } = usePageData();
  if (!highlights.length) return null;
  return (
    <section className="py-24 sm:py-28">
      <div className="container-site">
        <SectionIntro eyebrow={section.subheading} title={section.heading} />
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {highlights.map((h, i) => (
            <SmartLink
              key={h.id}
              href={h.linkUrl}
              className="card group relative flex flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-lift"
            >
              <div className="relative aspect-[2/1] overflow-hidden bg-navy-900">
                {h.imageUrl && (
                  <img
                    src={resolveUrl(h.imageUrl)}
                    alt={h.imageAlt || ''}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                )}
                <span className="absolute left-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-white/95 font-display text-sm font-bold text-navy-950 shadow">
                  {String(i + 1).padStart(2, '0')}
                </span>
              </div>
              <div className="h-1 w-full" style={{ backgroundColor: h.accentColor }} />
              <div className="flex flex-1 flex-col p-6">
                <h3 className="font-display text-xl font-bold leading-snug text-navy-950">{h.title}</h3>
                <p className="mt-3 flex-1 text-[15px] leading-7 text-slate-600">
                  <RichInline text={h.summary} />
                </p>
                <span className="link-arrow mt-6 text-sm">
                  {h.linkLabel}
                  <Icon name="arrowRight" className="h-4 w-4 transition group-hover:translate-x-1" strokeWidth={2.2} />
                </span>
              </div>
            </SmartLink>
          ))}
        </div>
      </div>
    </section>
  );
}
