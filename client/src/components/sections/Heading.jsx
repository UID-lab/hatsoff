/** Heading block used by content sections (eyebrow-style subheading under a bold title). */
export default function Heading({ heading, subheading, as: Tag = 'h2' }) {
  if (!heading && !subheading) return null;
  return (
    <header className="mb-6">
      {heading && <Tag className="content-heading">{heading}</Tag>}
      {subheading && <p className="mt-2 font-medium text-navy-600">{subheading}</p>}
      <span aria-hidden="true" className="mt-4 block h-1 w-12 rounded-full bg-lime-500" />
    </header>
  );
}

/** Centered/left title block for full-width home sections. */
export function SectionIntro({ eyebrow, title, align = 'left', light = false }) {
  if (!eyebrow && !title) return null;
  return (
    <div className={align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'}>
      {eyebrow && <p className={`eyebrow ${light ? '!text-lime-400' : ''}`}>{eyebrow}</p>}
      {title && <h2 className={`section-title mt-3 ${light ? '!text-white' : ''}`}>{title}</h2>}
    </div>
  );
}
