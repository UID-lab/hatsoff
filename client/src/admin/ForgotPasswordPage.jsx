import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { adminApi } from './api.js';
import AuthScreen from './AuthScreen.jsx';
import { Button, ErrorBox, TextInput } from './ui.jsx';

/** /admin/forgot-password: asks for an email address and sends a reset link to it. */
export default function ForgotPasswordPage() {
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email || '');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = 'Forgot your password? · HATSOFF Admin';
  }, []);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await adminApi.post('/password/forgot', { email: email.trim() });
      setSent(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const back = (
    <p className="text-center text-sm">
      <Link to="/admin/login" className="font-semibold text-navy-600 hover:underline">
        Back to log in
      </Link>
    </p>
  );

  if (sent) {
    return (
      <AuthScreen title="Check your email">
        <div role="status" className="space-y-3 text-[15px] leading-relaxed text-slate-700">
          <p>
            If <strong>{email.trim()}</strong> belongs to an admin-portal account, a link to choose a new password is on its way. The link works once, for 60
            minutes.
          </p>
          <p className="text-sm text-slate-500">
            Nothing after a few minutes? Check your spam folder and that the address is right, or ask an admin to set a new password for you.
          </p>
        </div>
        {back}
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Forgot your password?" intro="Enter your email address and we'll send you a link to choose a new password." onSubmit={submit}>
      <ErrorBox error={error} />
      <TextInput label="Email" type="email" autoComplete="username" required autoFocus inputClassName="py-2.5" value={email} onChange={(e) => setEmail(e.target.value)} />
      <Button type="submit" variant="primary" busy={busy} className="w-full py-2.5">
        <Icon name="mail" className="h-4 w-4" /> Send the link
      </Button>
      {back}
    </AuthScreen>
  );
}
