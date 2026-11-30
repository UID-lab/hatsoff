import { useCallback, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { adminApi, fieldErrors } from './api.js';
import { useAuth } from './AuthContext.jsx';
import { timeAgo } from './format.js';
import { Badge, Button, ErrorBox, Loading, Modal, TextInput, useConfirm, useToast } from './ui.jsx';

const ROLES = [
  ['editor', 'Editor — can change all website content, media and history'],
  ['admin', 'Admin — everything an editor can, plus managing users'],
];

function UserForm({ user, onClose, onSaved }) {
  const isNew = !user;
  const [values, setValues] = useState({ name: user?.name || '', email: user?.email || '', role: user?.role || 'editor', password: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));

  async function save(e) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      const saved = isNew
        ? await adminApi.post('/users', values)
        : await adminApi.put(`/users/${user.id}`, { name: values.name, role: values.role });
      onSaved(saved, isNew);
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={isNew ? 'Add a user' : `Edit ${user.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="accent" onClick={save} busy={busy}>
            {isNew ? 'Add user' : 'Save'}
          </Button>
        </>
      }
    >
      <form onSubmit={save} className="space-y-4">
        {error && !Object.keys(errors).length && <ErrorBox error={error} />}
        <TextInput label="Name" value={values.name} onChange={set('name')} error={errors.name} autoFocus required />
        <TextInput
          label="Email (used to log in)"
          type="email"
          value={values.email}
          onChange={set('email')}
          error={errors.email}
          disabled={!isNew}
          help={isNew ? undefined : 'The login email cannot be changed. Add a new user instead.'}
          required
        />
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-slate-800">Role</legend>
          <div className="space-y-2">
            {ROLES.map(([value, label]) => (
              <label key={value} className="flex items-start gap-2 text-sm text-slate-700">
                <input type="radio" name="role" value={value} checked={values.role === value} onChange={set('role')} className="mt-0.5" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        {isNew && (
          <TextInput
            label="Starting password"
            type="password"
            autoComplete="new-password"
            value={values.password}
            onChange={set('password')}
            error={errors.password}
            help="At least 12 characters. Give it to them privately; they can change it under Your account."
            required
          />
        )}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}

function PasswordForm({ user, onClose, onSaved }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  async function save(e) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await adminApi.post(`/users/${user.id}/password`, { password });
      onSaved();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={`New password for ${user.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="accent" onClick={save} busy={busy}>
            Set password
          </Button>
        </>
      }
    >
      <form onSubmit={save} className="space-y-4">
        <ErrorBox error={error} />
        <TextInput
          label="New password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          help="At least 12 characters. They are logged out everywhere and must use the new password."
          autoFocus
        />
      </form>
    </Modal>
  );
}

export default function UsersPage() {
  const { user: me } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null); // {user} | {user:null}
  const [resetting, setResetting] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setUsers(await adminApi.get('/users'));
    } catch (err) {
      setError(err);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function toggleActive(u) {
    if (u.isActive) {
      const ok = await confirm({
        title: `Deactivate ${u.name}?`,
        message: 'They are logged out straight away and can no longer log in. Their past changes stay in the history. You can reactivate them later.',
        confirmLabel: 'Deactivate',
        danger: true,
      });
      if (!ok) return;
    }
    try {
      await adminApi.put(`/users/${u.id}`, { isActive: !u.isActive });
      toast({ message: u.isActive ? `${u.name} can no longer log in` : `${u.name} can log in again` });
      await load();
    } catch (err) {
      toast({ message: err.message, tone: 'error' });
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-lime-700">Tools</p>
          <h1 className="mt-1 font-display text-3xl font-bold text-navy-950">Users</h1>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-600">
            People who can log in to this admin portal. Users are never deleted, only deactivated, so the history always shows who made each change.
          </p>
        </div>
        <Button variant="accent" onClick={() => setEditing({ user: null })}>
          <Icon name="plus" className="h-4 w-4" strokeWidth={2.4} /> Add user
        </Button>
      </div>

      <div className="mt-6">
        {error && <ErrorBox error={error} onRetry={load} />}
        {!users && !error && <Loading />}
        {users && (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
            {users.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold uppercase ${u.isActive ? 'bg-navy-600 text-white' : 'bg-slate-200 text-slate-500'}`}>
                  {u.name.slice(0, 1)}
                </span>
                <div className="min-w-[12rem] flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                    {u.name}
                    {u.id === me?.id && <Badge tone="navy">You</Badge>}
                    <Badge tone={u.role === 'admin' ? 'blue' : 'slate'}>{u.role}</Badge>
                    {!u.isActive && <Badge tone="amber">Deactivated</Badge>}
                  </p>
                  <p className="text-sm text-slate-500">
                    {u.email} · last login {u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'never'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setEditing({ user: u })}>
                    <Icon name="edit" className="h-4 w-4" /> Edit
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setResetting(u)}>
                    <Icon name="lock" className="h-4 w-4" /> Password
                  </Button>
                  {u.id !== me?.id && (
                    <Button size="sm" variant={u.isActive ? 'danger' : 'secondary'} onClick={() => toggleActive(u)}>
                      {u.isActive ? 'Deactivate' : 'Reactivate'}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {editing && (
        <UserForm
          user={editing.user}
          onClose={() => setEditing(null)}
          onSaved={async (saved, created) => {
            setEditing(null);
            toast({ message: created ? `Added ${saved.name}. Give them their password privately.` : `Saved ${saved.name}` });
            await load();
          }}
        />
      )}
      {resetting && (
        <PasswordForm
          user={resetting}
          onClose={() => setResetting(null)}
          onSaved={() => {
            toast({ message: `New password set for ${resetting.name}` });
            setResetting(null);
          }}
        />
      )}
    </div>
  );
}
