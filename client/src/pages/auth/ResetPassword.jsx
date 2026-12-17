import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { cn } from '../../lib/utils';
import Logo from '../../components/Logo';
import Button from '../../components/ui/Button';
import { buttonClassName } from '../../components/ui/buttonClassName';
import Input from '../../components/ui/Input';
import authService from '../../services/authService';

export default function ResetPassword() {
  const { token } = useParams();
  const [form, setForm] = useState({ password: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
    if (error) setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (form.password.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await authService.resetPassword(token, form.password);
      setSuccess(true);
    } catch (err) {
      setError(err.message || 'Reset link is invalid or has expired.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-100 to-slate-200 px-4 py-10">
      <div className="animate-fade-in-up w-full max-w-md">
        <div className="mb-6 flex flex-col items-center gap-y-4">
          <Logo />
          <p className="text-sm text-neutral-500">
            <Link to="/" className="inline-flex items-center gap-1 font-medium text-neutral-700 transition hover:text-neutral-900">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to home
            </Link>
          </p>
        </div>

        <div className="rounded-lg border border-neutral-200 bg-white p-8 shadow-xl shadow-neutral-900/5">
          <h1 className="text-center text-2xl font-semibold tracking-tight text-neutral-900">Set a new password</h1>
          <p className="mt-2 text-center text-sm text-neutral-500">
            Choose a strong password for your ToggleNest account.
          </p>

          {success ? (
            <div className="animate-fade-in-up mt-8 flex flex-col items-center rounded-lg bg-emerald-50 px-6 py-8 text-center">
              <CheckCircle2 className="h-10 w-10 text-emerald-500" />
              <p className="mt-3 text-sm font-medium text-emerald-700">Password updated</p>
              <p className="mt-1 text-xs text-emerald-600">
                Your password has been reset. You can now sign in with your new password.
              </p>
              <Link to="/login" className={cn(buttonClassName(), 'mt-5 w-full')}>
                Go to sign in
              </Link>
            </div>
          ) : (
            <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
              <Input
                label="New password"
                name="password"
                type="password"
                placeholder="At least 6 characters"
                value={form.password}
                onChange={handleChange}
                required
              />
              <Input
                label="Confirm new password"
                name="confirmPassword"
                type="password"
                placeholder="Re-enter your new password"
                value={form.confirmPassword}
                onChange={handleChange}
                required
              />

              {error ? (
                <div className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-600">
                  <p>{error}</p>
                  <Link to="/forgot-password" className="mt-1 inline-block text-xs font-semibold underline">
                    Request a new reset link
                  </Link>
                </div>
              ) : null}

              <Button className="w-full" type="submit" disabled={submitting}>
                {submitting ? 'Updating password...' : 'Update password'}
              </Button>
            </form>
          )}

          <p className="mt-6 text-center text-sm text-neutral-500">
            <Link to="/login" className="font-semibold text-neutral-900 transition hover:underline">
              Back to sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}