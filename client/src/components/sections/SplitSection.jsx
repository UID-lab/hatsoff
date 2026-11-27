import { resolveUrl } from '../../lib/api.js';
import RichText from '../RichText.jsx';
import SmartLink from '../SmartLink.jsx';
import Icon from '../Icon.jsx';
import { SectionIntro } from './Heading.jsx';

/** Text beside a large photo. */
export default function SplitSection({ section }) {
  return (
    <section className="bg-slate-50 py-24 sm:py-28">
      <div className="container-site grid items-center gap-14 lg:grid-cols-2">
        <div className="relative order-2 lg:order-1">
          <div className="absolute -left-4 -top-4 h-32 w-32 rounded-2xl bg-lime-500/90 sm:-left-6 sm:-top-6" aria-hidden="true" />
          {section.imageUrl && (
            <img
              src={resolveUrl(section.imageUrl)}
              alt={section.imageAlt || ''}
              loading="lazy"
              className="relative aspect-[4/3] w-full rounded-2xl object-cover shadow-lift"
            />
          )}
        </div>
        <div className="order-1 lg:order-2">
          <SectionIntro eyebrow={section.subheading} title={section.heading} />
          <div className="mt-6 text-[17px] leading-8 text-slate-600">
            <RichText text={section.body} />
          </div>
          {section.linkUrl && (
            <SmartLink href={section.linkUrl} className="btn-outline mt-8">
              {section.linkLabel}
              <Icon name="arrowRight" className="h-4 w-4" strokeWidth={2.2} />
            </SmartLink>
          )}
        </div>
      </div>
    </section>
  );
}
