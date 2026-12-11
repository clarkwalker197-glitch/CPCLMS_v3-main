'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import api from '@/lib/api';
import { isValidName, nameValidationMessage, sanitizeNameInput } from '@/lib/name-validation';
import PasswordStrengthIndicator from '@/components/PasswordStrengthIndicator';
import { analyzePassword } from '@/lib/password-strength';
import { useToast } from '@/components/ToastProvider';

export default function RegisterPage() {
  const { register, isAuthenticated, loading } = useAuth();
  const { notify } = useToast();
  const router = useRouter();
const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    libraryId: '',
    email: '',
    phone: '',
    department: '',
    year: '',
    section: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [registrationSubmitted, setRegistrationSubmitted] = useState(false);
  const [departments, setDepartments] = useState<Array<{ code: string; name: string }>>([]);
  const passwordStatus = analyzePassword(formData.password);

  useEffect(() => {
    if (!loading && isAuthenticated) {
      router.replace('/student/dashboard');
    }
  }, [loading, isAuthenticated, router]);

  useEffect(() => {
    api.getDepartments().then((response) => {
      if (response.success && response.data) setDepartments(response.data);
    });
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const value = e.target.name === 'firstName' || e.target.name === 'lastName'
      ? sanitizeNameInput(e.target.value)
      : e.target.value;
    setFormData((prev) => ({ ...prev, [e.target.name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!isValidName(formData.firstName.trim())) {
      setError(nameValidationMessage('First name'));
      return;
    }
    if (!isValidName(formData.lastName.trim())) {
      setError(nameValidationMessage('Last name'));
      return;
    }
    if (!/^\d{8}$/.test(formData.libraryId)) {
      setError('ID Number must contain exactly 8 digits');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (!passwordStatus.meetsRequirements) {
      setError('Password must be at least 8 characters and include at least two of letters, numbers, or symbols');
      return;
    }

    if (!formData.year || !formData.section) {
      setError('Year & Section is required for Student accounts');
      return;
    }

    setSubmitting(true);

    try {
const result = await register({
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        libraryId: formData.libraryId.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        department: formData.department,
        yearSection: `${formData.year}-${formData.section}`,
        password: formData.password,
      });

      if (result.success) {
        setRegistrationSubmitted(true);
        notify('Registration request submitted successfully.', 'success');
      } else {
        const message = result.error?.toLowerCase().includes('too many requests')
          ? 'Too many requests, try again in a moment.'
          : result.error || 'Registration failed';
        setError(message);
        notify(message, 'error');
      }
    } catch {
      const message = 'An unexpected error occurred. Please try again.';
      setError(message);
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

  const inputClass =
    'w-full pl-10 pr-3 py-3 bg-zinc-950 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition';

  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col">
      <div className="flex-1 flex items-start justify-center p-4 sm:p-8 md:items-center">
        <div className="w-full max-w-6xl grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
{/* ── Left Card: Dark branding (identical to Login) ─────── */}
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
                className="flex items-center gap-3"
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
                <h1 className="auth-brand-title text-4xl sm:text-5xl font-extrabold leading-tight tracking-tight text-white mb-4">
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

          {/* ── Right Card: Registration Form ───────────────────── */}
          <div className="rounded-3xl bg-zinc-900 border border-zinc-800 p-5 sm:p-8 md:p-12 flex flex-col justify-center shadow-2xl shadow-black/40 md:min-h-[560px]">
            <div className="w-full max-w-md mx-auto">
{/* Logo */}
              <div className="flex flex-col items-center mb-5 sm:mb-8">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <Link href="/" aria-label="Cordova Public College Library Management System home">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/CPClogo.png" alt="Cordova Public College Logo" className="w-16 h-16 sm:w-20 sm:h-20 object-contain mb-2 sm:mb-4" />
                </Link>
                <h2 className="text-2xl sm:text-3xl font-bold text-white">
                  {registrationSubmitted ? 'Request Submitted' : 'Create Account'}
                </h2>
                <p className="text-zinc-400 mt-2">
                  {registrationSubmitted ? 'Your student account is awaiting librarian verification.' : 'Join the Library System to get started.'}
                </p>
              </div>

              {registrationSubmitted ? (
                <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-5 text-center">
                  <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300">
                    <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <p className="text-sm leading-6 text-zinc-200">
                    Your registration request has been sent to the librarian. You can log in after your account is approved.
                  </p>
                  <Link href="/login" className="mt-5 inline-flex w-full justify-center rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white transition hover:bg-blue-700">
                    Go to Login
                  </Link>
                </div>
              ) : (
              <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
                {error && (
                  <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-sm text-red-400">
                    {error}
                  </div>
                )}

                {/* Full Name */}
                <div>
                  <label htmlFor="firstName" className="block text-sm font-medium text-zinc-300 mb-1.5">
                    Full Name
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="relative">
                                          <input
                        id="firstName"
                        name="firstName"
                        type="text"
                        required
                        value={formData.firstName}
                        onChange={handleChange}
                        onBlur={(e) => setFormData((prev) => ({ ...prev, firstName: e.target.value.trim() }))}
                        aria-invalid={!!error && !isValidName(formData.firstName)}
                        className="w-full px-3 py-3 bg-zinc-950 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                        placeholder="First"
                      />
                    </div>
                    <div className="relative">
                      <input
                        id="lastName"
                        name="lastName"
                        type="text"
                        required
                        value={formData.lastName}
                        onChange={handleChange}
                        onBlur={(e) => setFormData((prev) => ({ ...prev, lastName: e.target.value.trim() }))}
                        aria-invalid={!!error && !isValidName(formData.lastName)}
                        className="w-full px-3 py-3 bg-zinc-950 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                        placeholder="Last"
                      />
                    </div>
                  </div>
                </div>

                {/* ID Number */}
                <div>
                  <label htmlFor="libraryId" className="block text-sm font-medium text-zinc-300 mb-1.5">
                    ID Number
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <svg className="w-5 h-5 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                      </svg>
                    </div>
<input
                      id="libraryId"
                      name="libraryId"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={8}
                      required
                      value={formData.libraryId}
                      onChange={(e) => {
                        const digitsOnly = e.target.value.replace(/[^0-9]/g, '').slice(0, 8);
                        setFormData((prev) => ({ ...prev, libraryId: digitsOnly }));
                      }}
                      className={inputClass}
                      placeholder="Enter your 8-digit ID Number"
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-zinc-500">8 digits</p>
                </div>

{/* Email + Phone Number */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">
                    Contact Information
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                          <svg className="w-5 h-5 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                          </svg>
                        </div>
                        <input
                          id="email"
                          name="email"
                          type="email"
                          maxLength={50}
                          required
                          value={formData.email}
                          onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value.slice(0, 50) }))}
                          className={inputClass}
                          placeholder="Email"
                        />
                      </div>
                      <p className="mt-1.5 text-xs text-zinc-500">max 50 characters</p>
                    </div>
                    <div>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                          <svg className="w-5 h-5 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 5a2 2 0 012-2h.5a2 2 0 011.856 1.257l.994 2.486a2 2 0 01-.288 2.13l-.9 1.125a.5.5 0 01-.12.144A12.05 12.05 0 0014.88 16.96a.5.5 0 00.144-.12l1.125-.9a2 2 0 012.13-.288l2.486.994A2 2 0 0122 18.5v.5a2 2 0 01-2 2H19a16 16 0 01-16-16V5z" />
                          </svg>
                        </div>
                        <input
                          id="phone"
                          name="phone"
                          type="text"
                          inputMode="tel"
                          pattern="[0-9]*"
                          maxLength={11}
                          value={formData.phone}
                          onChange={(e) => {
                            const digitsOnly = e.target.value.replace(/[^0-9]/g, '').slice(0, 11);
                            setFormData((prev) => ({ ...prev, phone: digitsOnly }));
                          }}
                          className={inputClass}
                          placeholder="Phone"
                        />
                      </div>
                      <p className="mt-1.5 text-xs text-zinc-500">11 digits</p>
                    </div>
                  </div>
                </div>

                {/* Department */}
                <div>
                  <label htmlFor="department" className="block text-sm font-medium text-zinc-300 mb-1.5">
                    Department
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <svg className="w-5 h-5 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                      </svg>
                    </div>
                    <select
                      id="department"
                      name="department"
                      value={formData.department}
                      onChange={handleChange}
                      className="w-full pl-10 pr-3 py-3 bg-zinc-950 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition appearance-none"
                    >
                      <option value="" className="bg-zinc-900 text-white">Select Department</option>
                      {departments.map((department) => (
                        <option key={department.code} value={department.code} className="bg-zinc-900 text-white">
                          {department.name} ({department.code})
                        </option>
                      ))}
                    </select>
                    <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                      <svg className="w-4 h-4 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Academic Details */}
                <div>
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">
                    Academic Details
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="year" className="mb-1.5 block text-xs font-medium text-zinc-400">Year</label>
                      <select
                        id="year"
                        name="year"
                        required
                        value={formData.year}
                        onChange={handleChange}
                        className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-3 text-white transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">Select Year</option>
                        <option value="1">1st Year</option>
                        <option value="2">2nd Year</option>
                        <option value="3">3rd Year</option>
                        <option value="4">4th Year</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="section" className="mb-1.5 block text-xs font-medium text-zinc-400">Section</label>
                      <select
                        id="section"
                        name="section"
                        required
                        value={formData.section}
                        onChange={handleChange}
                        className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-3 text-white transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">Select Section</option>
                        {Array.from({ length: 26 }, (_, index) => String.fromCharCode(65 + index)).map((section) => (
                          <option key={section} value={section}>{section}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-zinc-500">Faculty accounts are created by a librarian. Please contact the library.</p>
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
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={formData.password}
                      onChange={handleChange}
                      className="w-full pl-10 pr-14 py-3 bg-zinc-950 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                      placeholder="8+ characters, mixed types"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-4 flex items-center text-sm font-medium text-zinc-400 hover:text-zinc-200 transition"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                  <PasswordStrengthIndicator password={formData.password} />
                </div>

                {/* Confirm Password */}
                <div>
                  <label htmlFor="confirmPassword" className="block text-sm font-medium text-zinc-300 mb-1.5">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <svg className="w-5 h-5 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                      </svg>
                    </div>
                    <input
                      id="confirmPassword"
                      name="confirmPassword"
                      type={showConfirm ? 'text' : 'password'}
                      required
                      value={formData.confirmPassword}
                      onChange={handleChange}
                      className="w-full pl-10 pr-14 py-3 bg-zinc-950 border border-zinc-700 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                      placeholder="Repeat password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm(!showConfirm)}
                      className="absolute inset-y-0 right-0 pr-4 flex items-center text-sm font-medium text-zinc-400 hover:text-zinc-200 transition"
                      aria-label={showConfirm ? 'Hide password' : 'Show password'}
                    >
                      {showConfirm ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>

                {/* Register button */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-lg shadow-blue-600/20"
                >
                  {submitting ? 'Creating account...' : 'Create Account'}
                </button>
              </form>
              )}

              {/* Back to login */}
              <div className="mt-6 text-center">
                <p className="text-sm text-zinc-400">
                  Already have an account?{' '}
                  <Link href="/login" className="text-blue-400 hover:text-blue-300 font-medium transition">
                    Back to Login
                  </Link>
                </p>
              </div>

              {/* Terms footer */}
              <p className="text-center text-xs text-zinc-500 mt-6">
                By creating an account, you agree to the Library System terms.
              </p>
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}
