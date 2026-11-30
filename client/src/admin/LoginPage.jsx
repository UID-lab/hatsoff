import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import AuthScreen from './AuthScreen.jsx';
import { useAuth } from './AuthContext.jsx';
import { Button, ErrorBox, TextInput } from './ui.jsx';

export default function LoginPage() {
  const { user, login, disabledMessage } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = 'Log in · HATSOFF Admin';
  }, []);

  if (user) return <Navigate to={location.state?.from || '/admin'} replace />;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <AuthScreen title="Log in" intro="Manage the content of the HATSOFF website." onSubmit={submit}>
      {disabledMessage ? (
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {disabledMessage}
        </div>
      ) : (
        <>
          {location.state?.notice && (
            <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
              {location.state.notice}
            </p>
          )}
          <ErrorBox error={error} />
          <TextInput label="Email" type="email" autoComplete="username" required autoFocus inputClassName="py-2.5" value={email} onChange={(e) => setEmail(e.target.value)} />
          <div>
            <TextInput label="Password" type="password" autoComplete="current-password" required inputClassName="py-2.5" value={password} onChange={(e) => setPassword(e.target.value)} />
            <p className="mt-2 text-right text-sm">
              <Link to="/admin/forgot-password" state={{ email: email.trim() }} className="font-semibold text-navy-600 hover:underline">
                Forgot your password?
              </Link>
            </p>
          </div>
          <Button type="submit" variant="primary" busy={busy} className="w-full py-2.5">
            <Icon name="lock" className="h-4 w-4" /> Log in
          </Button>
          <p className="text-xs leading-relaxed text-slate-500">No account? Ask an admin to add you.</p>
        </>
      )}
    </AuthScreen>
  );
}
