import { useOutletContext } from 'react-router-dom';
import SmartLink from '../SmartLink.jsx';
import Icon from '../Icon.jsx';
import Heading from './Heading.jsx';

export default function SitemapSection({ section }) {
  const { navigation = {} } = useOutletContext();
  const items = navigation.sitemap || [];
  return (
    <section>
      <Heading heading={section.heading} subheading={section.subheading} />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <li key={item.id} className="card p-5">
            {item.url ? (
              <SmartLink href={item.url} newTab={item.openInNewTab} className="link-arrow">
                {item.label}
                <Icon name="arrowRight" className="h-4 w-4" />
              </SmartLink>
            ) : (
              <span className="font-display font-semibold text-navy-950">{item.label}</span>
            )}
            {item.children.length > 0 && (
              <ul className="mt-3 space-y-2 border-l-2 border-lime-500 pl-4">
                {item.children.map((c) => (
                  <li key={c.id}>
                    <SmartLink href={c.url} newTab={c.openInNewTab} className="text-[15px] text-slate-600 hover:text-navy-600">
                      {c.label}
                    </SmartLink>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
