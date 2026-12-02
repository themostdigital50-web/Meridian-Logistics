import { useState } from 'react';
import type { FormEvent } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Lock, Mail, ShieldCheck } from 'lucide-react';
import type { User } from '../types';
import { inputClass, primaryButtonClass } from './ui';

interface LoginProps {
  onLogin: (user: User, token: string) => void;
}

const highlights = [
  'One central view of every warehouse and shipment',
  'Live stock levels, reorder alerts and movement history',
  'Role-based access for administrators, managers and employees',
];

export function Login({ onLogin }: LoginProps) {
  const [email, setEmail] = useState('admin@logistics.com');
  const [password, setPassword] = useState('password123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Authentication failed');

      localStorage.setItem('logistics_token', data.token);
      localStorage.setItem('logistics_user', JSON.stringify(data.user));
      onLogin(data.user, data.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-[1.05fr_1fr] bg-white">
      <section className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-navy-900 text-white p-12 brand-grid">
        <div className="absolute -right-32 -top-32 w-96 h-96 rounded-full bg-teal-500/10 blur-3xl" />
        <div className="absolute -left-24 bottom-0 w-80 h-80 rounded-full bg-navy-700/40 blur-3xl" />

        <div className="relative flex items-center gap-4">
          <img src="/meridian-logo-light.png" alt="Meridian Logistics Group" className="w-16 h-16 object-contain" />
          <div>
            <p className="text-xl font-bold tracking-[0.12em] uppercase leading-none">Meridian</p>
            <p className="text-[11px] tracking-[0.32em] uppercase text-teal-300 mt-1.5">Logistics Group</p>
          </div>
        </div>

        <div className="relative max-w-lg">
          <div className="w-10 h-1 rounded-full bg-teal-400 mb-6" />
          <h1 className="text-4xl font-bold leading-tight tracking-tight">
            Operations clarity, across every location.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-navy-100">
            The Meridian control platform connects shipments, inventory and people in one dependable
            workspace — built for teams that move goods every day.
          </p>

          <ul className="mt-10 space-y-4">
            {highlights.map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm text-navy-100">
                <CheckCircle2 className="w-4 h-4 text-teal-400 mt-0.5 shrink-0" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center gap-3 text-[11px] text-navy-300 border-t border-white/10 pt-6">
          <ShieldCheck className="w-4 h-4 text-teal-400" />
          Secure, role-based access · © {new Date().getFullYear()} Meridian Logistics Group
        </div>
      </section>

      <section className="flex items-center justify-center bg-slate-50 px-5 py-10 sm:px-10">
        <div className="w-full max-w-md animate-enter">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <img src="/meridian-logo.png" alt="Meridian Logistics Group" className="w-12 h-12 object-contain" />
            <div>
              <p className="text-lg font-bold tracking-wide text-navy-900 uppercase leading-none">Meridian</p>
              <p className="text-[10px] tracking-[0.25em] uppercase text-teal-700 mt-1">Logistics Group</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm px-7 py-8 sm:px-9">
            <div className="mb-7">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-teal-700">Meridian Operations Platform</p>
              <h2 className="text-2xl font-bold text-navy-900 mt-2">Sign in</h2>
              <p className="text-xs text-slate-500 mt-1">Use your company account to continue.</p>
            </div>

            {error && (
              <div className="mb-5 bg-red-50 border-l-4 border-red-500 p-3.5 rounded text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label htmlFor="login-email" className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={`${inputClass} pl-9 py-2.5`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className={`${inputClass} pl-9 py-2.5`}
                  />
                </div>
              </div>

              <button type="submit" disabled={loading} className={`${primaryButtonClass} w-full py-2.5`}>
                {loading ? 'Authenticating...' : 'Sign in'}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            <div className="mt-7 border-t border-slate-200 pt-6">
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-3 text-center">
                Quick demo accounts
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Admin', email: 'admin@logistics.com' },
                  { label: 'Manager', email: 'manager.jnb@logistics.com' },
                  { label: 'Employee', email: 'employee.jnb@logistics.com' },
                ].map((account) => (
                  <button
                    key={account.label}
                    type="button"
                    onClick={() => {
                      setEmail(account.email);
                      setPassword('password123');
                    }}
                    className="text-[11px] py-2 px-1 bg-slate-50 hover:bg-navy-50 border border-slate-200 hover:border-navy-200 rounded-lg text-slate-700 hover:text-navy-800 font-semibold transition-colors"
                  >
                    {account.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <p className="mt-5 text-center text-[10px] text-slate-400">
            Meridian Logistics Group · Internal operations system
          </p>
        </div>
      </section>
    </div>
  );
}
