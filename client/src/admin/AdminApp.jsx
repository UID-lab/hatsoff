// The admin portal at /admin. Loaded only when someone opens /admin, so the public
// website doesn't download any of it.
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import AccountPage from './AccountPage.jsx';
import AdminLayout from './AdminLayout.jsx';
import ChatLeadsPage from './ChatLeadsPage.jsx';
import { AuthProvider, useAuth } from './AuthContext.jsx';
import Dashboard from './Dashboard.jsx';
import ForgotPasswordPage from './ForgotPasswordPage.jsx';
import HistoryPage from './HistoryPage.jsx';
import LoginPage from './LoginPage.jsx';
import MediaPage from './MediaPage.jsx';
import ResetPasswordPage from './ResetPasswordPage.jsx';
import TablePage from './TablePage.jsx';
import { ConfirmProvider, Loading, ToastProvider } from './ui.jsx';
import UsersPage from './UsersPage.jsx';

function RequireLogin({ children }) {
  const { loading, user } = useAuth();
  const location = useLocation();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/admin/login" replace state={{ from: location.pathname + location.search }} />;
  return children;
}

function AdminsOnly({ children }) {
  const { user } = useAuth();
  return user?.role === 'admin' ? children : <Navigate to="/admin" replace />;
}

export default function AdminApp() {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <AuthProvider>
          <Routes>
            <Route path="login" element={<LoginPage />} />
            <Route path="forgot-password" element={<ForgotPasswordPage />} />
            <Route path="reset-password" element={<ResetPasswordPage />} />
            <Route
              element={
                <RequireLogin>
                  <AdminLayout />
                </RequireLogin>
              }
            >
              <Route index element={<Dashboard />} />
              <Route path="t/:table" element={<TablePage />} />
              <Route path="history" element={<HistoryPage />} />
              <Route path="media" element={<MediaPage />} />
              <Route path="chat" element={<ChatLeadsPage />} />
              <Route
                path="users"
                element={
                  <AdminsOnly>
                    <UsersPage />
                  </AdminsOnly>
                }
              />
              <Route path="account" element={<AccountPage />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Route>
          </Routes>
        </AuthProvider>
      </ConfirmProvider>
    </ToastProvider>
  );
}
