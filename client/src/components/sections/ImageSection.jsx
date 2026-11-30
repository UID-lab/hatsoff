import { resolveUrl } from '../../lib/api.js';
import SmartLink from '../SmartLink.jsx';
import Heading from './Heading.jsx';
import { RichInline } from '../RichText.jsx';

export default function ImageSection({ section, aside = false }) {
  const img = (
    <img
      src={resolveUrl(section.imageUrl)}
      alt={section.imageAlt || ''}
      loading="lazy"
      className={`h-auto w-full ${aside ? 'aspect-[4/3] object-cover' : ''}`}
    />
  );
  return (
    <section>
      <Heading heading={section.heading} subheading={section.subheading} />
      <figure className="overflow-hidden rounded-2xl bg-slate-100 shadow-card">
        {section.linkUrl ? <SmartLink href={section.linkUrl}>{img}</SmartLink> : img}
        {section.body && (
          <figcaption className="bg-white px-4 py-3 text-sm text-slate-500">
            <RichInline text={section.body} />
          </figcaption>
        )}
      </figure>
    </section>
  );
}
