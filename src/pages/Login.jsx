import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { SprigMark } from '../components/SprigMark';

export function Login() {
  const { session, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (session) return <Navigate to="/" replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    const { error } = await login(email, password);
    setSubmitting(false);
    // Supabase returns "Invalid login credentials" for both a wrong password and an
    // address with no account, which is the right amount to say out loud.
    if (error) toast.error(error.message);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-6 text-text sm:p-12">
      <div className="flex w-full max-w-[340px] flex-col gap-7">
        <div className="flex flex-col items-center gap-2">
          <SprigMark size={22} className="text-gold" />
          <span className="text-[15px] font-semibold tracking-tight">Funeral Services</span>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] text-muted">Email</span>
            <Input
              type="email"
              autoComplete="email"
              className="h-[38px]"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] text-muted">Password</span>
            <Input
              type="password"
              autoComplete="current-password"
              className="h-[38px]"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>

          <Button type="submit" disabled={submitting} className="h-[38px] w-full">
            {submitting ? 'Signing in…' : 'Continue'}
          </Button>
        </form>

        <p className="border-t border-border pt-4 text-[12px] text-dim">
          Staff accounts only. There is no self-registration — accounts and password resets
          are handled in the Supabase dashboard.
        </p>
      </div>
    </div>
  );
}
