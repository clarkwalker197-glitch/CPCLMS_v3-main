'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { getSafeReturnPath } from '@/lib/auth';
import { Eye, EyeOff, Loader2, X } from 'lucide-react';
import { useToast } from '@/components/ToastProvider';

function getPostLoginPath(role?: string, returnTo?: string | null) {
  const safeReturnPath = getSafeReturnPath(returnTo);
  if (safeReturnPath) return safeReturnPath;
  return role === 'LIBRARIAN' ? '/dashboard' : '/student/dashboard';
}

export default function LoginPage() {
  const { login, user, isAuthenticated, loading } = useAuth();
  const { notify } = useToast();
  const router = useRouter();
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [submitting, setSubmitting] = useState(false);
  const [searchParams] = useState(() => new URLSearchParams(typeof window !== 'undefined' ? window.location.search : ''));
  const returnTo = searchParams.get('returnTo');
  const resetMessage = searchParams.get('reset') === 'success' ? 'Password reset successfully. You can now sign in.' : '';
  const sessionExpiredMessage = ['session-expired', 'inactivity'].includes(searchParams.get('reason') || '')
    ? 'Your session expired. Please sign in again.'
    : '';

  useEffect(() => {
    if (!loading && isAuthenticated) {
      const target = getPostLoginPath(user?.role, returnTo);
      router.replace(target);
    }
  }, [loading, isAuthenticated, router, user, returnTo]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    const nextFieldErrors: typeof fieldErrors = {};
    if (!identifier.trim()) nextFieldErrors.identifier = 'Enter your ID Number or email.';
    if (!password) nextFieldErrors.password = 'Enter your password.';
    setFieldErrors(nextFieldErrors);
    if (Object.keys(nextFieldErrors).length > 0) return;
    setSubmitting(true);

    try {
      const result = await login(identifier.trim(), password, rememberMe);
      if (result.success) {
        notify('Signed in successfully.', 'success');
        const target = getPostLoginPath(result.user?.role, returnTo);
        router.push(target);
      } else {
        const message = result.error?.toLowerCase().includes('too many requests')
          ? 'Too many requests, try again in a moment.'
          : result.error || 'Invalid ID Number or password';
        setError(message);
        setFieldErrors({ password: message });
        passwordInputRef.current?.focus();
        notify(message, 'error');
      }
    } catch {
      const message = 'An unexpected error occurred. Please try again.';
      setError(message);
      setFieldErrors({ password: message });
      passwordInputRef.current?.focus();
      notify(message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-950">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col">
        <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
          <div className="w-full max-w-6xl grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            {/* ── Left Card: Dark branding ─────────────────────────── */}
            <div className="auth-brand-panel relative hidden overflow-hidden rounded-3xl bg-gradient-to-b from-[#0f172a] via-blue-950 to-blue-900 p-10 text-white shadow-[0_20px_60px_-15px_rgba(37,99,235,0.5)] ring-1 ring-white/10 md:flex md:min-h-[560px] md:flex-col md:justify-between md:p-12">
              {/* Decorative glow */}
              <div className="absolute -top-32 -right-32 w-96 h-96 bg-blue-500/30 rounded-full blur-3xl" />
              <div className="absolute -bottom-40 -left-20 w-80 h-80 bg-sky-400/20 rounded-full blur-3xl" />
              <div className="absolute top-1/3 right-8 w-48 h-48 bg-indigo-400/20 rounded-full blur-2xl" />
              {/* Subtle grid pattern */}
              <div className="absolute inset-0 opacity-[0.06]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '28px 28px' }} />

              {/* Logo + Institution + Heading */}
              <div className="relative z-10 flex flex-col gap-8">
                <Link
                  href="/"
                  aria-label="Cordova Public College Library Management System home"
                  className="flex items-center gap-3 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-300"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/CPClogo.png" alt="Cordova Public College Logo" className="w-12 h-12 object-contain shrink-0" />
                  <div>
                    <p className="auth-brand-school font-bold text-lg leading-tight text-white">Cordova Public College</p>
                    <p className="auth-brand-subtitle text-blue-200 text-sm">Library Management System</p>
                  </div>
                </Link>

                {/* Heading + Subtitle */}
                <div className="max-w-md">
                  <h1 className="auth-brand-title text-3xl sm:text-4xl lg:text-5xl font-extrabold leading-tight tracking-tight text-white mb-4">
                    Welcome to the <span className="auth-brand-title-accent text-blue-300">Gateway of Learning</span>
                  </h1>
                  <p className="auth-brand-description text-base sm:text-lg text-zinc-300 leading-relaxed">
                    Sign in to manage books, track borrows, and keep your academic resources organized.
                  </p>
                </div>
              </div>

              {/* Feature pills */}
              <div className="relative z-10 flex flex-col gap-3 max-w-md">
                <div className="auth-brand-feature flex items-center gap-3 bg-white/10 backdrop-blur-md ring-1 ring-white/15 rounded-full px-5 py-3 shadow-lg shadow-black/10">
                  <div className="auth-brand-feature-icon w-8 h-8 bg-blue-400/30 rounded-full flex items-center justify-center shrink-0">
                    <svg className="auth-brand-feature-icon-glyph w-4 h-4 text-blue-100" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    </svg>
                  </div>
                  <span className="auth-brand-feature-text text-sm text-blue-50">Secure access with modern authentication UI</span>
                </div>
                <div className="auth-brand-feature flex items-center gap-3 bg-white/10 backdrop-blur-md ring-1 ring-white/15 rounded-full px-5 py-3 shadow-lg shadow-black/10">
                  <div className="auth-brand-feature-icon w-8 h-8 bg-blue-400/30 rounded-full flex items-center justify-center shrink-0">
                    <svg className="auth-brand-feature-icon-glyph w-4 h-4 text-blue-100" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                    </svg>
                  </div>
                  <span className="auth-brand-feature-text text-sm text-blue-50">Minimal, professional design consistent with dashboards</span>
                </div>
              </div>
            </div>

            {/* ── Right Card: Login Form ──────────────────────────── */}
            <div className="rounded-3xl bg-zinc-900 border border-zinc-800 p-5 sm:p-8 md:p-12 flex flex-col justify-center shadow-2xl shadow-black/40 md:min-h-[560px]">
              <div className="w-full max-w-md mx-auto">
                {/* Logo */}
                <div className="mb-5 sm:mb-8">
                  <div className="relative flex items-center justify-center">
                    <Link
                      href="/"
                      aria-label="Back to landing page"
                      className="rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-300"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/CPClogo.png" alt="Cordova Public College Logo" className="w-16 h-16 sm:w-20 sm:h-20 max-[380px]:w-14 max-[380px]:h-14 object-contain" />
                    </Link>
                    <Link
                      href="/"
                      aria-label="Close and return to landing page"
                      className="absolute right-0 flex h-11 w-11 items-center justify-center rounded-full text-zinc-400 transition hover:bg-zinc-800 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-300 md:hidden"
                    >
                      <X className="h-6 w-6" aria-hidden="true" />
                    </Link>
                  </div>
                  <div className="mt-2 flex flex-col items-center">
                    <h2 className="text-2xl sm:text-3xl font-bold text-white">Welcome Back</h2>
                    <p className="text-zinc-400 mt-2">Sign in to the Library System to continue.</p>
                  </div>
                </div>

                <form onSubmit={handleSubmit} className="auth-form space-y-4 sm:space-y-5">
                  {error && (
                    <div role="alert" className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-sm text-red-400">
                      {error}
                    </div>
                  )}
                  {resetMessage && (
                    <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-sm text-emerald-400">
                      {resetMessage}
                    </div>
                  )}
                  {sessionExpiredMessage && (
                    <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-sm text-amber-300">
                      {sessionExpiredMessage}
                    </div>
                  )}

                  {/* ID Number */}
                  <div>
                    <label htmlFor="identifier" className="block text-sm font-medium text-zinc-300 mb-1.5">
                      ID Number or Email
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <svg className="w-5 h-5 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                      </div>
                      <input
                        id="identifier"
                        type="text"
                        value={identifier}
                        autoComplete="username"
                        aria-invalid={Boolean(fieldErrors.identifier)}
                        aria-describedby={fieldErrors.identifier ? 'identifier-error' : undefined}
                        onChange={(e) => {
                          setIdentifier(e.target.value);
                          setFieldErrors((current) => ({ ...current, identifier: undefined }));
                          setError('');
                        }}
                        className="w-full pl-10 pr-3 py-3 bg-zinc-950 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                        placeholder="ID Number or email"
                      />
                    </div>
                    {fieldErrors.identifier && <p id="identifier-error" role="alert" className="mt-1.5 text-sm text-red-300">{fieldErrors.identifier}</p>}
                  </div>

                  {/* Password */}
                  <div>
                    <label htmlFor="password" className="block text-sm font-medium text-zinc-300 mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <svg className="w-5 h-5 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                        </svg>
                      </div>
                      <input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        ref={passwordInputRef}
                        value={password}
                        autoComplete="current-password"
                        aria-invalid={Boolean(fieldErrors.password)}
                        aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setFieldErrors((current) => ({ ...current, password: undefined }));
                          setError('');
                        }}
                        className="w-full pl-10 pr-14 py-3 bg-zinc-950 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                        placeholder="Password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-zinc-400 transition hover:text-zinc-200 md:w-auto md:pr-4 md:text-sm md:font-medium"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        <span className="hidden md:inline">{showPassword ? 'Hide' : 'Show'}</span>
                        <span className="md:hidden">
                          {showPassword ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
                        </span>
                      </button>
                    </div>
                    {fieldErrors.password && <p id="password-error" role="alert" className="mt-1.5 text-sm text-red-300">{fieldErrors.password}</p>}
                  </div>

                  {/* Remember me + Forgot password */}
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-4 w-4 rounded border-zinc-600 bg-zinc-950 accent-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900"
                      />
                      <span className="text-sm text-zinc-400">Remember me</span>
                    </label>
                    <Link
                      href="/forgot-password"
                      className="text-sm text-blue-400 hover:text-blue-300 transition"
                    >
                      Forgot Password?
                    </Link>
                  </div>

                  {/* Login button */}
                  <button
                    type="submit"
                    disabled={submitting}
                    aria-busy={submitting}
                    className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-wait disabled:bg-blue-700 shadow-lg shadow-blue-600/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
                        <span>Signing in...</span>
                      </>
                    ) : (
                      "Login"
                    )}
                  </button>

                </form>

                {/* Register link */}
                <div className="mt-5">
                  <Link
                    href="/register"
                    className="auth-register-link w-full py-3 bg-blue-600/10 text-blue-400 font-medium rounded-xl hover:bg-blue-600/20 transition-colors border border-blue-600/30 flex items-center justify-center gap-2"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                    Create Account
                  </Link>
                </div>

                {/* Terms footer */}
                <p className="text-center text-xs text-zinc-500 mt-6">
                  By continuing, you agree to the Library System terms.
                </p>
              </div>
            </div>
          </div>
        </div>

    </div>
  );
}