import { useOutletContext } from 'react-router-dom';
import { useApi } from '../hooks/useApi.js';
import { useDocumentMeta } from '../hooks/useDocumentMeta.js';
import { PageDataContext } from '../hooks/usePageData.js';
import SectionRenderer from '../components/sections/SectionRenderer.jsx';
import { ErrorMessage, Loading } from '../components/StatusMessage.jsx';

/** Home page: renders the 'home' page's sections (hero, stats, training cards, …) in order. */
export default function HomePage() {
  const { settings } = useOutletContext();
  const { data, error, loading } = useApi('/home');
  useDocumentMeta(data?.title, settings.site_name, data?.metaDescription || settings.default_meta_description);

  if (loading) return <Loading />;
  if (error) return <ErrorMessage error={error} />;

  return (
    <PageDataContext.Provider value={{ highlights: data.highlights }}>
      {data.sections.map((s) => (
        <SectionRenderer key={s.id} section={s} />
      ))}
    </PageDataContext.Provider>
  );
}
