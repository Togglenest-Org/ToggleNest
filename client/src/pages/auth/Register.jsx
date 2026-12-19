import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, Briefcase, User } from 'lucide-react';
import { cn } from '../../lib/utils';
import Logo from '../../components/Logo';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { useAuth } from '../../context/AuthContext';
import authService from '../../services/authService';

const ROLE_OPTIONS = [
  {
    value: 'member',
    label: 'Team Member',
    description: 'Join projects, update and complete assigned tasks.',
    icon: User,
  },
  {
    value: 'manager',
    label: 'Project Manager',
    description: 'Create boards, manage teams, and assign tasks.',
    icon: Briefcase,
  },
];

export default function Register() {
  const navigate = useNavigate();
  const { login, isAuthenticated } = useAuth();
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'member',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/organization" replace />;
  }

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
    if (error) setError('');
  };

  const handleRoleSelect = (roleValue) => {
    setForm((prev) => ({ ...prev, role: roleValue }));
    if (error) setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.password) {
      setError('Please fill in all fields.');
      return;
    }
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const response = await authService.register(form);
      const { _id, name, email, role, avatar, token } = response;
      login({ _id, name, email, role: role || form.role, avatar: avatar || '' }, token);
      navigate('/organization');
    } catch (err) {
      setError(err.message || 'Registration failed.');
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
          <h1 className="text-center text-2xl font-semibold tracking-tight text-neutral-900">Create your account</h1>
          <p className="mt-2 text-center text-sm text-neutral-500">Start moving work forward in minutes.</p>

          <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
            <Input
              label="Full name"
              name="name"
              placeholder="Alex Morgan"
              value={form.name}
              onChange={handleChange}
              required
            />
            <Input
              label="Email"
              name="email"
              type="email"
              placeholder="you@company.com"
              value={form.email}
              onChange={handleChange}
              required
            />
            <Input
              label="Password"
              name="password"
              type="password"
              placeholder="At least 6 characters"
              value={form.password}
              onChange={handleChange}
              required
            />

            <div>
              <span className="mb-2 block text-sm font-medium text-neutral-700">Account role</span>
              <div className="grid grid-cols-2 gap-3">
                {ROLE_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  const selected = form.role === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => handleRoleSelect(option.value)}
                      aria-pressed={selected}
                      className={cn(
                        'flex flex-col items-start rounded-md border p-3 text-left transition',
                        selected
                          ? 'border-neutral-900 bg-neutral-50 ring-1 ring-neutral-900'
                          : 'border-neutral-200 bg-white hover:border-neutral-300',
                      )}
                    >
                      <Icon className={cn('h-4 w-4', selected ? 'text-neutral-900' : 'text-neutral-500')} />
                      <span className="mt-2 text-sm font-semibold text-neutral-900">{option.label}</span>
                      <span className="mt-0.5 text-xs leading-snug text-neutral-500">{option.description}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {error ? (
              <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-600">{error}</p>
            ) : null}

            <Button className="w-full" type="submit" disabled={submitting}>
              {submitting ? 'Creating account...' : 'Create account'}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-neutral-500">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-neutral-900 transition hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}