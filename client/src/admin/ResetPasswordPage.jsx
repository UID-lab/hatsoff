import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { adminApi } from './api.js';
import { useAuth } from './AuthContext.jsx';
import AuthScreen from './AuthScreen.jsx';
import { Button, ErrorBox, TextInput } from './ui.jsx';

/** /admin/reset-password#token=…: the page the reset email links to. */
export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const { refresh } = useAuth();
  // The token comes after "#", so browsers never send it to the server (or its logs).
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '');
  const [form, setForm] = useState({ password: '', repeat: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    document.title = 'Choose a new password · HATSOFF Admin';
    // Take the token out of the address bar and the browser history.
    if (window.location.hash) navigate('/admin/reset-password', { replace: true });
  }, [navigate]);

  async function submit(e) {
    e.preventDefault();
    setError(null);
    if (form.password !== form.repeat) {
      setError({ message: 'The two passwords are not the same' });
      return;
    }
    setBusy(true);
    try {
      await adminApi.post('/password/reset', { token, password: form.password });
      await refresh(); // any session in this browser has just been ended too
      navigate('/admin/login', { replace: true, state: { notice: 'Your password has been changed. Log in with the new one.' } });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  const askAgain = (
    <p className="text-center text-sm">
      <Link to="/admin/forgot-password" className="font-semibold text-navy-600 hover:underline">
        Ask for a new link
      </Link>
    </p>
  );

  if (!token) {
    return (
      <AuthScreen title="This link is incomplete">
        <p className="text-[15px] leading-relaxed text-slate-700">
          Open the link from the email again. If your email program split it over two lines, copy the whole address into the browser.
        </p>
        {askAgain}
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Choose a new password" intro="After saving, you'll be logged out on every device and can log in with the new password." onSubmit={submit}>
      <ErrorBox error={error} />
      <TextInput
        label="New password"
        type="password"
        autoComplete="new-password"
        required
        minLength={12}
        autoFocus
        value={form.password}
        onChange={set('password')}
        help="At least 12 characters. A short sentence is easy to remember and hard to guess."
      />
      <TextInput label="New password again" type="password" autoComplete="new-password" required value={form.repeat} onChange={set('repeat')} />
      <Button type="submit" variant="primary" busy={busy} className="w-full py-2.5">
        <Icon name="lock" className="h-4 w-4" /> Save the new password
      </Button>
      {askAgain}
    </AuthScreen>
  );
}
