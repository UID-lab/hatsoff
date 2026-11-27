import RichText from '../RichText.jsx';
import SmartLink from '../SmartLink.jsx';
import Icon from '../Icon.jsx';
import Heading from './Heading.jsx';

export default function ListSection({ section }) {
  const twoCols = section.items.length > 5;
  return (
    <section>
      <Heading heading={section.heading} subheading={section.subheading} />
      {section.body && (
        <div className="mb-8">
          <RichText text={section.body} className="text-[16px] leading-8" />
        </div>
      )}
      {section.items.length > 0 && (
        <ul className={`grid gap-3 ${twoCols ? 'sm:grid-cols-2' : ''}`}>
          {section.items.map((item) => (
            <li key={item.id} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-lime-100 text-lime-700">
                <Icon name="check" className="h-3.5 w-3.5" strokeWidth={3} />
              </span>
              <span className="text-[15px] leading-6 text-slate-700">
                {item.url ? <SmartLink href={item.url} className="text-navy-600 underline">{item.text}</SmartLink> : item.text}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
