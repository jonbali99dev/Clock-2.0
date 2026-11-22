import { remote } from './remote';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { createAuthClient } from '@neon/auth';
import { BetterAuthReactAdapter } from '@neon/auth/react/adapters';

export const authClient = createAuthClient(window.location.origin + '/api/auth', {
  adapter: BetterAuthReactAdapter(),
});

type AuthMode = 'signIn' | 'signUp' | 'verify' | 'reset';

export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [mode, setMode] = useState<AuthMode>('signIn');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const select = (next: AuthMode) => {
    setMode(next);
    setSent(false);
    setOtp('');
    setPassword('');
    setNotice('');
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice('');
    try {
      if (mode === 'signIn') {
        const result = await authClient.signIn.email({ email, password });
        if (result.error?.code === 'EMAIL_NOT_VERIFIED') {
          select('verify');
          setNotice('Verify your email to finish signing in.');
          return;
        }
        if (result.error) throw new Error(result.error.message);
        onSignedIn();
      } else if (mode === 'signUp') {
        const result = await authClient.signUp.email({ email, password, name });
        if (result.error) throw new Error(result.error.message);
        if (!result.data?.token) {
          select('verify');
          setNotice('Verify your email to finish creating your account.');
        } else onSignedIn();
      } else if (mode === 'verify') {
        if (!sent) {
          await remote('/api/auth/email-otp/send-verification-otp', 'POST', { email, type: 'email-verification' });
          setSent(true);
        } else {
          await remote('/api/auth/email-otp/verify-email', 'POST', { email, otp });
          select('signIn');
          setNotice('Email verified. You can now sign in.');
        }
      } else if (!sent) {
        await remote('/api/auth/email-otp/request-password-reset', 'POST', { email });
        setSent(true);
      } else {
        await remote('/api/auth/email-otp/reset-password', 'POST', { email, otp, password });
        select('signIn');
        setNotice('Password updated. Sign in with your new password.');
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Sign-in is unavailable.');
    } finally {
      setBusy(false);
    }
  }

  const heading = { signIn: 'Sign in', signUp: 'Create an account', verify: 'Verify email', reset: 'Reset password' }[mode];
  return (
    <form className="settings auth-card" onSubmit={submit}>
      <h2>{heading}</h2>
      <fieldset className="fields" disabled={busy}>
        {mode === 'signUp' && <label className="name-field">Name<input autoComplete="name" value={name} onChange={e => setName(e.target.value)} required /></label>}
        <label className="name-field">Email<input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required /></label>
        {sent && <label className="name-field">Email code<input inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={e => setOtp(e.target.value)} required /></label>}
        {(mode === 'signIn' || mode === 'signUp' || (mode === 'reset' && sent)) &&
          <label className="name-field">Password<input type="password" minLength={mode === 'signIn' ? undefined : 8}
            autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'} value={password} onChange={e => setPassword(e.target.value)} required /></label>}
        <button type="submit" className="button">{busy ? 'Working…' : (mode === 'verify' || mode === 'reset') && !sent ? 'Send email code' : heading}</button>
      </fieldset>
      {notice && <p className="auth-notice" role="status">{notice}</p>}
      <div className="settings-footer">
        {mode !== 'signIn' && <button type="button" className="reset" onClick={() => select('signIn')}>Back to sign in</button>}
        {mode === 'signIn' && <><button type="button" className="reset" onClick={() => select('signUp')}>Create an account</button>
          <button type="button" className="reset" onClick={() => select('reset')}>Forgot password?</button></>}
      </div>
    </form>
  );
}
