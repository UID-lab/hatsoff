import { Route, Routes } from 'react-router-dom';
import { SiteProvider } from './hooks/useSite.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import Layout from './components/layout/Layout.jsx';
import HomePage from './pages/HomePage.jsx';
import ContentPage from './pages/ContentPage.jsx';

export default function App() {
  return (
    <ErrorBoundary>
    <SiteProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path=":slug" element={<ContentPage />} />
          <Route path="*" element={<ContentPage notFound />} />
        </Route>
      </Routes>
    </SiteProvider>
    </ErrorBoundary>
  );
}
