import SmartLink from '../SmartLink.jsx';
import Icon from '../Icon.jsx';
import { resolveUrl } from '../../lib/api.js';

/** Optional press list + job advert, each switched on from site_settings. */
export default function ExtrasBand({ settings = {}, news = [] }) {
  const showNews = settings.news_ticker_enabled === 'true' && news.length > 0;
  const showJob = settings.job_ad_enabled === 'true' && settings.job_ad_image_url;
  if (!showNews && !showJob) return null;

  return (
    <section className="border-t border-slate-200 bg-slate-50 py-16">
      <div className={`container-site grid gap-10 ${showNews && showJob ? 'lg:grid-cols-[2fr_1fr]' : ''}`}>
        {showNews && (
          <div>
            <h2 className="section-title !text-3xl">{settings.news_ticker_title}</h2>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2">
              {news.map((n) => (
                <li key={n.id} className="card p-5">
                  {n.source && <p className="text-xs font-semibold uppercase tracking-wider text-navy-500">{n.source}</p>}
                  {n.url ? (
                    <SmartLink href={n.url} newTab className="mt-1 flex items-start justify-between gap-3 font-medium text-navy-950 hover:text-navy-600">
                      {n.title}
                      <Icon name="external" className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
                    </SmartLink>
                  ) : (
                    <p className="mt-1 font-medium text-navy-950">{n.title}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {showJob && (
          <SmartLink href={settings.job_ad_link_url} newTab className="card block overflow-hidden">
            <img src={resolveUrl(settings.job_ad_image_url)} alt={settings.job_ad_image_alt || ''} className="w-full" />
          </SmartLink>
        )}
      </div>
    </section>
  );
}
