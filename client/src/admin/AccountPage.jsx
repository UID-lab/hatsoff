import { useState } from 'react';
import { adminApi } from './api.js';
import { useAuth } from './AuthContext.jsx';
import { fullDate } from './format.js';
import { Badge, Button, ErrorBox, TextInput, useToast } from './ui.jsx';

export default function AccountPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', repeat: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError(null);
    if (form.newPassword !== form.repeat) {
      setError({ message: 'The two new passwords are not the same' });
      return;
    }
    setBusy(true);
    try {
      await adminApi.post('/me/password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
      setForm({ currentPassword: '', newPassword: '', repeat: '' });
      toast({ message: 'Password changed. Other devices have been logged out.' });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl">
      <p className="text-sm font-semibold uppercase tracking-wider text-lime-700">Your account</p>
      <h1 className="mt-1 font-display text-3xl font-bold text-navy-950">{user?.name}</h1>
      <dl className="mt-4 grid grid-cols-[8rem_1fr] gap-y-2 text-[15px]">
        <dt className="text-slate-500">Email</dt>
        <dd>{user?.email}</dd>
        <dt className="text-slate-500">Role</dt>
        <dd>
          <Badge tone={user?.role === 'admin' ? 'blue' : 'slate'}>{user?.role}</Badge>
        </dd>
        <dt className="text-slate-500">Last login</dt>
        <dd>{fullDate(user?.lastLoginAt) || '—'}</dd>
      </dl>

      <form onSubmit={submit} className="mt-10 space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="font-display text-xl font-bold text-navy-950">Change password</h2>
        <ErrorBox error={error} />
        <TextInput label="Current password" type="password" autoComplete="current-password" required value={form.currentPassword} onChange={set('currentPassword')} />
        <TextInput
          label="New password"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          value={form.newPassword}
          onChange={set('newPassword')}
          help="At least 12 characters. A short sentence is easy to remember and hard to guess."
        />
        <TextInput label="New password again" type="password" autoComplete="new-password" required value={form.repeat} onChange={set('repeat')} />
        <Button type="submit" variant="accent" busy={busy}>
          Change password
        </Button>
      </form>
    </div>
  );
}
