import { Outlet } from 'react-router-dom';
import { useSite } from '../../hooks/useSite.jsx';
import Header from './Header.jsx';
import Footer from './Footer.jsx';
import ExtrasBand from './ExtrasBand.jsx';
import ScrollToTop from './ScrollToTop.jsx';

export default function Layout() {
  const { data, error } = useSite();
  const settings = data?.settings || {};
  const navigation = data?.navigation || {};
  const contact = data?.contact || [];

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <ScrollToTop />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded focus:bg-white focus:p-3">
        Skip to content
      </a>
      <Header settings={settings} navigation={navigation} contact={contact} />
      {error && (
        <div role="alert" className="bg-red-50 px-5 py-3 text-center text-sm text-red-800">
          {error.message}
        </div>
      )}
      <main id="main" className="flex-1">
        <Outlet context={{ settings, navigation, contact }} />
      </main>
      <ExtrasBand settings={settings} news={data?.news} />
      <Footer settings={settings} navigation={navigation} contact={contact} />
    </div>
  );
}
