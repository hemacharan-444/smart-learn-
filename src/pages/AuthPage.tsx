import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, AlertCircle, Loader2, Copy, Check, ExternalLink } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import firebaseConfig from '../../firebase-applet-config.json';

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const {
    firebaseUser,
    authReady,
    authLoading,
    authError,
    authErrorCode,
    signInWithGoogle,
    signInWithGoogleRedirect,
    clearAuthError,
  } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    clearAuthError();
  }, [mode, clearAuthError]);

  useEffect(() => {
    if (authReady && firebaseUser) {
      navigate('/dashboard', { replace: true });
    }
  }, [authReady, firebaseUser, navigate]);

  const isRegister = mode === 'register';

  const handleGoogleAuth = async () => {
    try {
      await signInWithGoogle();
      navigate('/dashboard', { replace: true });
    } catch {
      // Error surfaced via authError in context
    }
  };

  const handleRedirectAuth = async () => {
    try {
      await signInWithGoogleRedirect();
    } catch {
      // Error surfaced via authError in context
    }
  };

  const showRedirectFallback =
    authErrorCode === 'auth/popup-blocked' ||
    authErrorCode === 'auth/internal-error' ||
    authErrorCode === 'auth/popup-closed-by-user';

  const [copiedHost, setCopiedHost] = useState(false);
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const authSettingsUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;

  const handleCopyHost = async () => {
    try {
      await navigator.clipboard.writeText(currentHost);
      setCopiedHost(true);
      window.setTimeout(() => setCopiedHost(false), 2000);
    } catch {
      setCopiedHost(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between">
        <Link to="/" className="text-lg font-bold tracking-tight text-slate-900">
          Smart Learn
        </Link>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to home
        </Link>
      </header>

      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-[960px] bg-white border border-slate-200 rounded-xl overflow-hidden grid md:grid-cols-12">
          {/* Left visual panel */}
          <div className="hidden md:flex md:col-span-6 relative bg-slate-900 flex-col justify-end overflow-hidden">
            <img
              src="/src/assets/images/feature_retention_curve_1798003221829.jpg"
              alt="Knowledge retention curve sculpture"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-80"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/45 to-transparent" />
            <div className="relative p-8 text-white">
              <p className="text-xs font-medium text-blue-200 mb-2">
                Spaced Repetition · Adaptive Assessment
              </p>
              <h2 className="text-2xl font-semibold leading-snug mb-2">
                Turn scattered notes into a predictable revision schedule.
              </h2>
              <p className="text-sm text-slate-200 leading-relaxed">
                Track every subject privately, predict forgetting risk before exams, and verify recall with AI-generated quizzes.
              </p>
            </div>
          </div>

          {/* Right auth form panel */}
          <div className="md:col-span-6 p-8 sm:p-10 flex flex-col justify-center">
            <h1 className="text-2xl font-bold text-slate-900 mb-2">
              {isRegister ? 'Create your student account' : 'Sign in to Smart Learn'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed mb-7">
              {isRegister
                ? 'Continue with Google to initialize your private study tracker, retention dashboard, and revision planner.'
                : 'Welcome back. Sign in with your verified Google account to resume your study plan.'}
            </p>

            {authError && (
              <div className="mb-5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-sm text-rose-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <div className="space-y-2 min-w-0">
                  <p className="leading-snug">{authError}</p>
                  {authErrorCode === 'auth/unauthorized-domain' && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <code className="text-xs font-mono bg-white border border-rose-200 rounded px-2 py-1 text-rose-900">
                          {currentHost}
                        </code>
                        <button
                          type="button"
                          onClick={handleCopyHost}
                          className="inline-flex items-center gap-1 text-xs font-medium text-rose-800 hover:text-rose-950 underline underline-offset-2"
                        >
                          {copiedHost ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedHost ? 'Copied' : 'Copy domain'}
                        </button>
                      </div>
                      <a
                        href={authSettingsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 underline underline-offset-2"
                      >
                        Open Firebase Authorized Domains
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleAuth}
              disabled={authLoading || !authReady}
              className="w-full flex items-center justify-center gap-3 px-5 py-3 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
            >
              {authLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="currentColor"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
              )}
              <span>{isRegister ? 'Register with Google' : 'Continue with Google'}</span>
            </button>

            <button
              type="button"
              onClick={handleRedirectAuth}
              disabled={authLoading || !authReady}
              className={`mt-3 w-full text-xs font-medium py-2 rounded-lg transition-colors ${
                showRedirectFallback
                  ? 'bg-slate-100 text-slate-800 hover:bg-slate-200 border border-slate-200'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Having trouble with popups? Sign in with redirect
            </button>

            <div className="mt-6 pt-6 border-t border-slate-100 flex items-start gap-2.5 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Each student account is isolated. Your subjects, notes, quiz history, and retention estimates are accessible only to you.
              </p>
            </div>

            <p className="mt-6 text-sm text-slate-600 text-center">
              {isRegister ? (
                <>
                  Already have an account?{' '}
                  <Link to="/login" className="text-blue-700 font-medium hover:underline">
                    Sign in
                  </Link>
                </>
              ) : (
                <>
                  New to Smart Learn?{' '}
                  <Link to="/register" className="text-blue-700 font-medium hover:underline">
                    Create an account
                  </Link>
                </>
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
