'use client';
import { useActionState } from 'react';
import { login } from './actions';

export function LoginForm() {
  const [error, action, busy] = useActionState(login, null);
  return (
    <form action={action} className="mt-6 flex flex-col gap-3">
      <label htmlFor="password">Password</label>
      <input id="password" name="password" type="password" autoComplete="current-password" autoFocus required className="field" aria-describedby={error ? 'error' : undefined} />
      {error && <p id="error" role="alert" className="text-bad">{error}</p>}
      <button disabled={busy} className="rounded-sm bg-ink px-4 py-2 font-semibold text-night disabled:opacity-60">{busy ? 'Opening' : 'Open WoW Coach'}</button>
    </form>
  );
}
