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
      <button disabled={busy} className="button mt-1">{busy ? 'Opening' : 'Open'}</button>
    </form>
  );
}
