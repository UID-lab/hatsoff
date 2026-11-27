import { safeEmbedUrl } from '../../lib/api.js';
import Heading from './Heading.jsx';

export default function MapSection({ section }) {
  const src = safeEmbedUrl(section.linkUrl);
  if (!src) return null;
  return (
    <section>
      <Heading heading={section.heading} subheading={section.subheading} />
      <div className="card aspect-[16/10] w-full overflow-hidden">
        <iframe
          src={src}
          title={section.linkLabel || section.heading || 'Map'}
          className="h-full w-full border-0"
          loading="lazy"
          allowFullScreen
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>
    </section>
  );
}
