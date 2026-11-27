import SmartLink from '../SmartLink.jsx';
import Icon from '../Icon.jsx';
import RichText from '../RichText.jsx';
import Heading from './Heading.jsx';

/** Download/link card, typically a certificate PDF. */
export default function LinkSection({ section }) {
  const isPdf = /\.pdf$/i.test(section.linkUrl || '');
  return (
    <section>
      <Heading heading={section.heading} subheading={section.subheading} />
      {section.body && <div className="mb-4"><RichText text={section.body} /></div>}
      <SmartLink
        href={section.linkUrl}
        newTab={isPdf}
        className="card group flex items-center gap-5 p-5 transition hover:-translate-y-0.5 hover:shadow-lift sm:p-6"
      >
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-navy-950 text-lime-400">
          <Icon name="file" className="h-7 w-7" />
        </span>
        <span className="flex-1">
          <span className="block font-display text-lg font-semibold text-navy-950">{section.linkLabel || section.linkUrl}</span>
          {isPdf && <span className="text-sm text-slate-500">PDF document</span>}
        </span>
        <span className="grid h-10 w-10 place-items-center rounded-full bg-lime-500 text-navy-950 transition group-hover:bg-lime-400">
          <Icon name={isPdf ? 'download' : 'arrowRight'} className="h-5 w-5" strokeWidth={2.2} />
        </span>
        {isPdf && <span className="sr-only">(opens in a new tab)</span>}
      </SmartLink>
    </section>
  );
}
