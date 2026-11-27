import { useCallback, useEffect, useRef, useState } from 'react';
import { resolveUrl } from '../../lib/api.js';
import Icon from '../Icon.jsx';
import Heading from './Heading.jsx';

const AUTOPLAY_MS = 4000; // same pace as the original slideshow

export default function GallerySection({ section }) {
  const photos = section.items;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [hover, setHover] = useState(false);
  const thumbsRef = useRef(null);
  const go = useCallback((i) => setIndex((i + photos.length) % photos.length), [photos.length]);

  useEffect(() => {
    if (!playing || hover || photos.length < 2) return undefined;
    const t = setTimeout(() => go(index + 1), AUTOPLAY_MS);
    return () => clearTimeout(t);
  }, [index, playing, hover, go, photos.length]);

  useEffect(() => {
    const strip = thumbsRef.current;
    const thumb = strip?.children[index];
    if (strip && thumb) strip.scrollTo({ left: thumb.offsetLeft - strip.clientWidth / 2 + thumb.clientWidth / 2, behavior: 'smooth' });
  }, [index]);

  if (!photos.length) return null;
  const current = photos[index];

  return (
    <section>
      <Heading heading={section.heading} subheading={section.subheading} />
      <div
        className="group relative overflow-hidden rounded-2xl bg-navy-950 shadow-lift"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') go(index - 1);
          if (e.key === 'ArrowRight') go(index + 1);
        }}
        tabIndex={0}
        role="region"
        aria-roledescription="carousel"
        aria-label={section.heading || 'Photo gallery'}
      >
        <img key={current.id} src={resolveUrl(current.imageUrl)} alt={current.imageAlt || ''} className="aspect-[3/2] w-full object-contain" />
        {current.text && (
          <p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy-950 px-6 pb-5 pt-12 text-white">{current.text}</p>
        )}
        {['prev', 'next'].map((dir) => (
          <button
            key={dir}
            type="button"
            onClick={() => go(index + (dir === 'prev' ? -1 : 1))}
            className={`absolute top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-navy-950 shadow-lg transition hover:bg-lime-500 ${
              dir === 'prev' ? 'left-4' : 'right-4'
            }`}
          >
            <Icon name={dir === 'prev' ? 'arrowLeft' : 'arrowRight'} className="h-5 w-5" strokeWidth={2.2} />
            <span className="sr-only">{dir === 'prev' ? 'Previous photo' : 'Next photo'}</span>
          </button>
        ))}
        <div className="absolute right-4 top-4 flex items-center gap-2">
          <span className="rounded-full bg-navy-950/70 px-3 py-1 text-sm font-medium text-white backdrop-blur" aria-live="polite">
            {index + 1} / {photos.length}
          </span>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="grid h-8 w-8 place-items-center rounded-full bg-navy-950/70 text-white backdrop-blur hover:bg-navy-950"
          >
            <Icon name={playing ? 'pause' : 'play'} className="h-4 w-4" strokeWidth={2.4} />
            <span className="sr-only">{playing ? 'Pause slideshow' : 'Play slideshow'}</span>
          </button>
        </div>
      </div>
      <div ref={thumbsRef} className="mt-3 flex gap-3 overflow-x-auto p-1 pb-3">
        {photos.map((p, i) => (
          <button
            key={p.id}
            type="button"
            onClick={() => go(i)}
            aria-label={`Show photo ${i + 1}`}
            aria-current={i === index || undefined}
            className={`shrink-0 overflow-hidden rounded-lg ring-2 transition ${
              i === index ? 'ring-lime-500' : 'opacity-60 ring-transparent hover:opacity-100'
            }`}
          >
            <img src={resolveUrl(p.imageUrl)} alt="" loading="lazy" className="h-16 w-24 object-cover" />
          </button>
        ))}
      </div>
    </section>
  );
}
