import { Outlet } from 'react-router-dom';
import { useSite } from '../../hooks/useSite.jsx';
import Header from './Header.jsx';
import Footer from './Footer.jsx';
import ExtrasBand from './ExtrasBand.jsx';
import ScrollToTop from './ScrollToTop.jsx';
import ChatLauncher from '../chat/ChatLauncher.jsx';
import { inPreview } from '../../lib/preview.js';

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
      {/* The chat assistant (not in the admin portal's preview of a page). */}
      {settings.chat_enabled === 'true' && !inPreview && <ChatLauncher settings={settings} />}
      {data?.environment === 'staging' && (
        <div
          role="status"
          className="pointer-events-none fixed bottom-4 left-4 z-[70] rounded-full bg-amber-400 px-4 py-2 font-display text-sm font-bold uppercase tracking-wider text-navy-950 shadow-lg"
        >
          Staging site · not live
        </div>
      )}
    </div>
  );
}
