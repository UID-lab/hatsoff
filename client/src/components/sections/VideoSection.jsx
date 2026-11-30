import { resolveUrl, safeHref } from '../../lib/api.js';
import Heading from './Heading.jsx';
import { RichInline } from '../RichText.jsx';

/** Native video player with a cover picture. */
export default function VideoSection({ section }) {
  const src = safeHref(section.linkUrl);
  if (!src) return null;
  return (
    <section>
      <Heading heading={section.heading} subheading={section.subheading} />
      <figure className="mx-auto max-w-2xl overflow-hidden rounded-2xl bg-navy-950 shadow-lift">
        <video
          controls
          playsInline
          preload="metadata"
          poster={section.imageUrl ? resolveUrl(section.imageUrl) : undefined}
          aria-label={section.linkLabel || section.heading || 'Video'}
          className="aspect-[4/3] w-full bg-black object-contain"
        >
          <source src={resolveUrl(src)} type="video/mp4" />
        </video>
        {section.body && (
          <figcaption className="bg-white px-5 py-4 text-sm text-slate-600">
            <RichInline text={section.body} />
          </figcaption>
        )}
      </figure>
    </section>
  );
}
