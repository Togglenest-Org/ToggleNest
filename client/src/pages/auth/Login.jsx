import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, Mail } from 'lucide-react';
import { cn } from '../../lib/utils';
import Logo from '../../components/Logo';
import Button from '../../components/ui/Button';
import { buttonClassName } from '../../components/ui/buttonClassName';
import Input from '../../components/ui/Input';
import { useAuth } from '../../context/AuthContext';
import authService from '../../services/authService';

export default function Login() {
  const navigate = useNavigate();
  const { login, isAuthenticated } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/organization" replace />;
  }

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
    if (error) setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.email.trim() || !form.password) {
      setError('Please fill in both email and password.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const response = await authService.login(form);
      const { _id, name, email, role, avatar, token } = response;
      login({ _id, name, email, role: role || 'member', avatar: avatar || '' }, token);
      navigate('/organization');
    } catch (err) {
      setError(err.message || 'Sign in failed.');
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
          <h1 className="text-center text-2xl font-semibold tracking-tight text-neutral-900">Sign in to ToggleNest</h1>
          <p className="mt-2 text-center text-sm text-neutral-500">Welcome back! Please sign in to continue.</p>

          <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
            <Input
              label="Email"
              name="email"
              type="email"
              placeholder="you@company.com"
              value={form.email}
              onChange={handleChange}
              required
            />
            <div>
              <Input
                label="Password"
                name="password"
                type="password"
                placeholder="••••••••"
                value={form.password}
                onChange={handleChange}
                required
              />
              <div className="mt-1.5 flex justify-end">
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-neutral-600 transition hover:text-neutral-900 hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
            </div>

            {error ? (
              <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-600">{error}</p>
            ) : null}

            <div className="grid grid-cols-2 gap-3 pt-2">
              <Button variant="outline" type="submit" disabled={submitting}>
                {submitting ? 'Signing in...' : 'Sign in'}
              </Button>
              <Link to="/register" className={cn(buttonClassName(), 'gap-1')}>
                <Mail className="h-3.5 w-3.5" /> Sign up
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}