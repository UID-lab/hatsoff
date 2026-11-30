import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { SiteProvider } from './hooks/useSite.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import Layout from './components/layout/Layout.jsx';
import HomePage from './pages/HomePage.jsx';
import ContentPage from './pages/ContentPage.jsx';

// The admin portal is a separate bundle, downloaded only when someone opens /admin.
const AdminApp = lazy(() => import('./admin/AdminApp.jsx'));

function AdminLoading() {
  return (
    <div role="status" className="grid min-h-screen place-items-center bg-slate-50 text-slate-500">
      Loading admin…
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <Routes>
        <Route
          path="/admin/*"
          element={
            <Suspense fallback={<AdminLoading />}>
              <AdminApp />
            </Suspense>
          }
        />
        <Route
          element={
            <SiteProvider>
              <Layout />
            </SiteProvider>
          }
        >
          <Route index element={<HomePage />} />
          <Route path=":slug" element={<ContentPage />} />
          <Route path="*" element={<ContentPage notFound />} />
        </Route>
      </Routes>
    </ErrorBoundary>
  );
}
