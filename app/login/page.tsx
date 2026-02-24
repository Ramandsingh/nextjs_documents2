'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/app/context/auth-context';
import { ALLOWED_DOMAIN, ALLOWED_DOMAINS, isAllowedDomain } from '@/config/authConfig';

export default function LoginPage() {
  const { isAuthenticated, isLoading, login, error: authError, authMode } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [localError, setLocalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Redirect if already authenticated
  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.push('/');
    }
  }, [isAuthenticated, isLoading, router]);

  const handleAzureLogin = async () => {
    setLocalError('');
    setSubmitting(true);
    await login();
    setSubmitting(false);
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');

    if (!email.trim()) {
      setLocalError('Please enter your email address.');
      return;
    }

    if (!isAllowedDomain(email)) {
      setLocalError(`Only ${ALLOWED_DOMAIN} accounts are allowed.`);
      return;
    }

    setSubmitting(true);
    const success = await login(email.trim());
    setSubmitting(false);

    if (success) {
      router.push('/');
    }
  };

  const displayError = localError || authError;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 flex items-center justify-center">
        <div className="flex flex-col items-center space-y-3">
          <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-slate-500">Initializing...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 dark:from-slate-900 dark:via-slate-800 dark:to-indigo-900 flex items-center justify-center px-4 sm:px-6 py-6 sm:py-12">
      <div className="w-full max-w-md">
        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl rounded-3xl shadow-2xl border border-white/20 dark:border-slate-700/30 p-5 sm:p-8">
          <div className="text-center mb-8">
            <img
              src="/thakral-one-logo.png"
              alt="Thakral One"
              className="h-10 sm:h-14 mx-auto mb-3 sm:mb-4 object-contain"
            />
            <h1 className="text-3xl font-bold bg-gradient-to-r from-slate-800 to-slate-600 dark:from-slate-100 dark:to-slate-300 bg-clip-text text-transparent mb-2">
              SmartScan
            </h1>
            <p className="text-slate-600 dark:text-slate-400">
              Sign in to access your document intelligence platform
            </p>
          </div>

          {/* Error Display */}
          {displayError && (
            <div className="mb-6 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-xl p-4">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 bg-red-500 rounded-full flex items-center justify-center flex-shrink-0">
                  <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </div>
                <p className="text-red-700 dark:text-red-300 text-sm font-medium">{displayError}</p>
              </div>
            </div>
          )}

          {authMode === 'azure' ? (
            /* ── Azure AD Sign-In ── */
            <div className="space-y-6">
              <button
                onClick={handleAzureLogin}
                disabled={submitting}
                className="w-full py-4 bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-600 hover:border-blue-400 dark:hover:border-blue-500 text-slate-700 dark:text-slate-200 font-semibold rounded-xl transition-all duration-300 transform hover:scale-[1.02] shadow-md hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-3"
              >
                {submitting ? (
                  <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <svg className="w-5 h-5" viewBox="0 0 21 21" xmlns="http://www.w3.org/2000/svg">
                    <rect x="1" y="1" width="9" height="9" fill="#f25022" />
                    <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
                    <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
                    <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
                  </svg>
                )}
                <span>Sign in with Microsoft</span>
              </button>

              <div className="text-center">
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  Use your <span className="font-medium text-slate-500 dark:text-slate-400">{ALLOWED_DOMAIN}</span> account to sign in
                </p>
              </div>
            </div>
          ) : (
            /* ── Email Fallback (Development/Demo) ── */
            <form onSubmit={handleEmailLogin} className="space-y-6">
              <div>
                <label htmlFor="email" className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Email Address
                </label>
                <input
                  type="email"
                  id="email"
                  className="w-full px-4 py-3 bg-slate-50/50 dark:bg-slate-800/50 border border-slate-200/50 dark:border-slate-700/50 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200 text-base sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={`name${ALLOWED_DOMAINS[0]}`}
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold rounded-xl transition-all duration-300 transform hover:scale-105 shadow-xl hover:shadow-2xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-transparent disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <div className="flex items-center justify-center space-x-2">
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Signing in...</span>
                  </div>
                ) : (
                  'Sign In'
                )}
              </button>

              <div className="text-center">
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  Only <span className="font-medium text-slate-500 dark:text-slate-400">{ALLOWED_DOMAIN}</span> accounts are allowed
                </p>
              </div>
            </form>
          )}

          <div className="mt-8 pt-6 border-t border-slate-200/50 dark:border-slate-700/50">
            <p className="text-center text-sm text-slate-600 dark:text-slate-400">
              {authMode === 'azure'
                ? 'Secured with Microsoft Entra ID'
                : 'Development mode — Azure AD not configured'}
            </p>
          </div>
        </div>

        {/* Copyright Footer */}
        <div className="mt-8 text-center space-y-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            &copy; {new Date().getFullYear()} Thakral One. All rights reserved.
          </p>
          <p className="text-xs text-slate-400 dark:text-slate-500">
            Developed by{' '}
            <a
              href="https://www.thakralone.com/contact/?countries=australia"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-500 hover:text-blue-600 dark:text-blue-400 dark:hover:text-blue-300 font-medium transition-colors"
            >
              Hussein Srour
            </a>
            {' '}&mdash;{' '}
            <a
              href="https://www.thakralone.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-500 hover:text-blue-600 dark:text-blue-400 dark:hover:text-blue-300 font-medium transition-colors"
            >
              Thakral One
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
