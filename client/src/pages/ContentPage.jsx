import { Navigate, useLocation, useOutletContext, useParams } from 'react-router-dom';
import { useApi } from '../hooks/useApi.js';
import { useDocumentMeta } from '../hooks/useDocumentMeta.js';
import PageHero from '../components/layout/PageHero.jsx';
import SectionRenderer, { FULL_WIDTH_TYPES } from '../components/sections/SectionRenderer.jsx';
import { ErrorMessage, Loading } from '../components/StatusMessage.jsx';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Any database page: /:slug -> GET /api/pages/:slug */
export default function ContentPage({ notFound = false }) {
  const { slug: rawSlug = '' } = useParams();
  const { pathname } = useLocation();
  const { settings, navigation } = useOutletContext();

  // Old site URLs such as /facilities.html or /index.html keep working.
  const legacy = rawSlug.match(/^(.+)\.html?$/i);
  const slug = rawSlug.toLowerCase();
  const valid = !notFound && !legacy && SLUG.test(slug);
  const { data, error, loading } = useApi(valid ? `/pages/${slug}` : null);
  useDocumentMeta(data?.title || (valid ? '' : 'Page not found'), settings.site_name, data?.metaDescription || settings.default_meta_description);

  if (legacy) {
    const target = legacy[1].toLowerCase();
    return <Navigate to={target === 'index' || target === 'home' ? '/' : `/${target}`} replace />;
  }
  if (slug === 'home') return <Navigate to="/" replace />;
  if (!valid) return <ErrorMessage error={{ status: 404, message: `There is no page at ${pathname}.` }} />;
  if (loading) return <Loading />;
  if (error) return <ErrorMessage error={error} />;

  const columnSections = data.sections.filter((s) => !FULL_WIDTH_TYPES.has(s.type));
  const bandSections = data.sections.filter((s) => FULL_WIDTH_TYPES.has(s.type));
  const main = columnSections.filter((s) => s.column !== 'aside');
  const aside = columnSections.filter((s) => s.column === 'aside');
  const subnav = data.subnavMenu ? navigation[data.subnavMenu] : null;

  return (
    <article>
      <PageHero page={data} homeLabel={settings.breadcrumb_home_label} subnav={subnav} />

      {columnSections.length > 0 && (
        <div className="container-site py-16 sm:py-20">
          <div className={`grid gap-12 ${aside.length ? 'lg:grid-cols-[minmax(0,1fr)_360px] xl:gap-16' : ''}`}>
            <div className={`min-w-0 space-y-14 ${aside.length ? '' : 'mx-auto w-full max-w-4xl'}`}>
              {main.map((s) => (
                <SectionRenderer key={s.id} section={s} />
              ))}
            </div>
            {aside.length > 0 && (
              <aside className="space-y-6 lg:sticky lg:top-28 lg:self-start">
                {aside.map((s) => (
                  <SectionRenderer key={s.id} section={s} aside />
                ))}
              </aside>
            )}
          </div>
        </div>
      )}

      {bandSections.map((s) => (
        <SectionRenderer key={s.id} section={s} />
      ))}
    </article>
  );
}
