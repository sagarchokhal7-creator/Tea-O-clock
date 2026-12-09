import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { useToast } from '../context/ToastContext';
import { SmartImage } from '../components/common/SmartImage';
import { getReadableFirestoreError } from '../lib/firebase';
import {
  getRemainingCooldownSeconds,
  isSafeRedirectPath,
  isValidEmail,
  markClientCooldown,
} from '../lib/urlSafety';
import {
  Mail,
  Lock,
  User as UserIcon,
  Phone,
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
} from 'lucide-react';

export const LoginPage: React.FC = () => {
  const {
    user,
    isAdmin,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendResetEmail,
  } = useAuth();
  const { settings } = useSiteSettings();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawRedirect = searchParams.get('redirect');
  const explicitRedirect = isSafeRedirectPath(rawRedirect) ? rawRedirect : null;

  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const submittingRef = useRef(false);

  // Auto-redirect if already signed in (wait until active submit finishes saving profile)
  useEffect(() => {
    if (user && !submittingRef.current) {
      const safeTarget =
        explicitRedirect && (explicitRedirect !== '/admin' || isAdmin)
          ? explicitRedirect
          : isAdmin
          ? '/admin'
          : '/';
      navigate(safeTarget, { replace: true });
    }
  }, [user, isAdmin, navigate, explicitRedirect]);

  const handleGoogleSignIn = async () => {
    try {
      submittingRef.current = true;
      setLoading(true);
      setErrorMsg('');
      const result = await signInWithGoogle();
      showToast({ type: 'success', title: 'Signed in with Google!' });
      const target =
        explicitRedirect && (explicitRedirect !== '/admin' || result.isAdmin)
          ? explicitRedirect
          : result.isAdmin
          ? '/admin'
          : '/';
      navigate(target, { replace: true });
    } catch (err: any) {
      const code = err?.code || '';
      if (import.meta.env.DEV) {
        console.warn('Google sign-in issue:', code);
      }
      let msg = getReadableFirestoreError(err);
      if (code === 'auth/popup-closed-by-user') {
        msg = 'Google sign-in popup was closed before completing.';
      } else if (code === 'auth/popup-blocked') {
        msg = 'Popup was blocked by your browser. Please allow popups and try again.';
      } else if (code === 'auth/unauthorized-domain') {
        msg = 'This domain is not authorized for Google sign-in. Please contact support or sign in with email.';
      } else if (code === 'auth/operation-not-allowed') {
        msg = 'Google sign-in is disabled in Firebase Console. Please enable it or use email sign-in.';
      } else if (code === 'auth/email-not-verified') {
        msg = 'Please verify your Google account email before signing in.';
      }
      setErrorMsg(msg);
      showToast({ type: 'error', title: 'Sign-in Failed', message: msg });
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanedEmail = email.trim();
    if (!isValidEmail(cleanedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (mode === 'signup') {
      if (
        password.length < 8 ||
        password.length > 128 ||
        !/[a-zA-Z]/.test(password) ||
        !/\d/.test(password)
      ) {
        setErrorMsg(
          'Password must be at least 8 characters and include at least one letter and one number.'
        );
        return;
      }
    }

    const waitSeconds = getRemainingCooldownSeconds('auth_email_submit', 2000);
    if (waitSeconds > 0) {
      setErrorMsg(`Please wait ${waitSeconds}s before trying again.`);
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    markClientCooldown('auth_email_submit');

    try {
      if (mode === 'signin') {
        const result = await signInWithEmail(cleanedEmail, password);
        showToast({ type: 'success', title: 'Welcome back!' });
        const target =
          explicitRedirect && (explicitRedirect !== '/admin' || result.isAdmin)
            ? explicitRedirect
            : result.isAdmin
            ? '/admin'
            : '/';
        navigate(target, { replace: true });
      } else if (mode === 'signup') {
        const result = await signUpWithEmail(
          cleanedEmail,
          password,
          name.trim().slice(0, 100),
          phone.trim().slice(0, 30)
        );
        const isAdminCandidate = result.email.toLowerCase() === 'teaoclockpokhara@gmail.com' ||
          result.email.toLowerCase() === 'teaoclockpkr@gmail.com';
        showToast({
          type: isAdminCandidate && !result.verified ? 'info' : 'success',
          title: 'Account Created!',
          message:
            isAdminCandidate && !result.verified
              ? 'Verification email sent. Click the link in your inbox (or sign in with Google) to activate Admin CMS access.'
              : "Your Tea O'Clock profile has been created and saved.",
        });
        const target =
          explicitRedirect && (explicitRedirect !== '/admin' || result.isAdmin)
            ? explicitRedirect
            : result.isAdmin
            ? '/admin'
            : '/';
        navigate(target, { replace: true });
      } else if (mode === 'forgot') {
        await sendResetEmail(cleanedEmail);
        showToast({
          type: 'info',
          title: 'Password Reset Sent',
          message: 'Check your email inbox for password reset instructions.',
        });
        setMode('signin');
      }
    } catch (err: any) {
      const code = err?.code || '';
      const rawMsg = String(err?.message || '');
      if (import.meta.env.DEV) {
        console.warn('Email authentication issue:', code, rawMsg);
      }
      let msg = getReadableFirestoreError(err);
      if (
        code === 'auth/user-not-found' ||
        code === 'auth/wrong-password' ||
        code === 'auth/invalid-credential' ||
        code === 'auth/invalid-login-credentials'
      ) {
        msg = 'Email or password is incorrect.';
      } else if (code === 'auth/email-already-in-use') {
        msg = 'An account with this email already exists. Please sign in instead.';
      } else if (code === 'auth/weak-password') {
        msg = 'Password should be at least 8 characters with letters and numbers.';
      } else if (code === 'auth/invalid-email') {
        msg = 'Please enter a valid email address.';
      } else if (code === 'auth/user-disabled') {
        msg = 'This account has been disabled. Please contact support.';
      } else if (code === 'auth/too-many-requests') {
        msg = 'Too many attempts. Please wait a moment and try again.';
      } else if (code === 'auth/network-request-failed') {
        msg = 'Network error. Please check your internet connection and try again.';
      } else if (code === 'auth/unauthorized-domain') {
        msg = 'This domain is not authorized for authentication in Firebase Console.';
      } else if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/configuration-not-found' ||
        code === 'auth/admin-restricted-operation' ||
        rawMsg.includes('PASSWORD_LOGIN_DISABLED')
      ) {
        msg =
          'Email & Password sign-in is disabled on this Firebase project. Enable Email/Password in Firebase Console (Authentication → Sign-in method) and click Save, or use Google Sign-In above.';
      } else if (code.startsWith('auth/')) {
        msg = 'Authentication could not be completed. Please try again or use Google Sign-In.';
      }
      setErrorMsg(msg);
      showToast({ type: 'error', title: 'Authentication Error', message: msg });
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full bg-white dark:bg-zinc-900 rounded-2xl p-6 sm:p-8 border border-zinc-200/80 dark:border-zinc-800 space-y-6">
        {/* Brand & Logo */}
        <div className="text-center space-y-2.5">
          <SmartImage
            src={settings.logoUrl}
            fallback="/assets/aistudio/IMG_6191.JPG_cea060d1.jpeg"
            alt={settings.brandName || "Tea O'Clock"}
            className="h-14 w-20 object-contain mx-auto rounded-xl bg-white p-1 border border-zinc-200/80"
          />
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-zinc-950 dark:text-zinc-100">
            {mode === 'signin'
              ? "Welcome to Tea O'Clock"
              : mode === 'signup'
              ? 'Create Your Account'
              : 'Reset Your Password'}
          </h1>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            {mode === 'signin'
              ? 'Sign in to track orders, save favorites, and manage your account.'
              : mode === 'signup'
              ? 'Join our tea community for exclusive harvest tasting perks.'
              : 'Enter your email to receive a secure password reset link.'}
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-500/30 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Google One-Click Sign In */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="w-full min-h-[48px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-200 font-semibold text-sm flex items-center justify-center gap-3 transition-colors active:scale-[0.99]"
        >
          {/* Google G icon */}
          <svg className="w-4 h-4" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          <span>Continue with Google</span>
        </button>

        <div className="flex items-center gap-3">
          <div className="h-px bg-zinc-200 dark:bg-zinc-800 flex-1" />
          <span className="text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400 font-semibold">
            Or with email
          </span>
          <div className="h-px bg-zinc-200 dark:bg-zinc-800 flex-1" />
        </div>

        {/* Email & Password Form */}
        <form onSubmit={handleEmailSubmit} className="space-y-4 text-sm">
          {mode === 'signup' && (
            <>
              <div>
                <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5 text-sm">
                  Full Name:
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Sagar Chokhal"
                    className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5 text-sm">
                  Mobile Number (Optional):
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    autoComplete="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9856004204"
                    className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="font-bold text-zinc-700 dark:text-zinc-300 block mb-1.5 text-sm">
              Email Address:
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                required
                className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
              />
            </div>
          </div>

          {mode !== 'forgot' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="login-password"
                  className="font-bold text-zinc-700 dark:text-zinc-300 text-sm"
                >
                  Password:
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg('');
                      setShowPassword(false);
                      setMode('forgot');
                    }}
                    className="text-red-600 dark:text-red-400 hover:underline text-xs py-1 font-medium"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={mode === 'signup' ? 8 : 6}
                  maxLength={128}
                  className="w-full min-h-[44px] pl-10 pr-12 py-2.5 text-base sm:text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-100 focus:outline-none focus:border-red-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {mode === 'signup' && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5">
                  Use at least 8 characters with letters and numbers.
                </p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-xl bg-zinc-950 hover:bg-zinc-800 dark:bg-red-600 dark:hover:bg-red-700 text-white font-bold text-sm transition-colors active:scale-[0.99] flex items-center justify-center gap-2"
          >
            <span>
              {loading
                ? 'Processing...'
                : mode === 'signin'
                ? 'Sign In to Account'
                : mode === 'signup'
                ? 'Create Account'
                : 'Send Reset Link'}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* Mode Toggle Footer */}
        <div className="text-center text-sm text-zinc-600 dark:text-zinc-400 pt-2 border-t border-zinc-100 dark:border-zinc-800">
          {mode === 'signin' ? (
            <p>
              Don&apos;t have an account yet?{' '}
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setShowPassword(false);
                  setMode('signup');
                }}
                className="font-bold text-red-600 dark:text-red-400 hover:underline py-2 px-1"
              >
                Sign Up
              </button>
            </p>
          ) : (
            <p>
              Already registered?{' '}
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setShowPassword(false);
                  setMode('signin');
                }}
                className="font-bold text-red-600 dark:text-red-400 hover:underline py-2 px-1"
              >
                Sign In
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
